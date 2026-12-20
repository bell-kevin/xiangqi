/**
 * The AI: a negamax alpha-beta search with the usual refinements.
 *
 * - Iterative deepening under a time budget, so the AI always has a move ready.
 * - Principal variation search with late-move reductions and null-move pruning.
 * - A transposition table keyed on the position's Zobrist hash.
 * - Move ordering: the table's move, captures by most valuable victim / least
 *   valuable attacker, two killer moves per ply, then the history heuristic.
 * - Quiescence search on captures (and every evasion when in check), so it
 *   never stops counting in the middle of an exchange.
 * - Check extension, so forcing lines are seen through.
 * - Repetition: a position that repeats inside the search, or repeats one from
 *   the game, scores as a draw, except that the side giving perpetual check
 *   loses, as the rules say. The game-level judge (see game.ts) also rules out
 *   root moves that would lose to perpetual check or chase.
 * - Stalemate scores as a loss, like checkmate.
 */
import { ADVISOR, BLACK, CANNON, Color, ELEPHANT, HORSE, KING, RED, ROOK, makePiece, moveFrom, moveTo, typeOf } from './board';
import { MATERIAL } from './evaluation';
import { Position } from './position';

export const MATE = 30000;
export const MATE_BOUND = MATE - 200;
const REP_WIN = 20000;
const INF = 32000;
const MAX_PLY = 96;

const TT_BITS = 20;
const TT_SIZE = 1 << TT_BITS;
const TT_MASK = TT_SIZE - 1;
const EXACT = 1;
const LOWER = 2;
const UPPER = 3;

export interface HistoryEntry {
  hashLo: number;
  hashHi: number;
  /** Whether the side to move in that position was in check. */
  inCheck: boolean;
}

export interface SearchOptions {
  /** Deepest iteration to run. */
  maxDepth: number;
  /** Time budget in milliseconds; the search stops starting new iterations past half of it. */
  timeMs: number;
  /** Random noise in hundredths of a soldier added to each root move (makes weak levels human). */
  noise?: number;
  /** Positions from the game before the current one, since the last capture, oldest first. */
  history?: readonly HistoryEntry[];
  /** Only consider these root moves (all legal moves when omitted). */
  rootMoves?: readonly number[];
  now?: () => number;
  random?: () => number;
}

export interface SearchResult {
  move: number;
  /** From the side to move's point of view, in hundredths of a soldier. */
  score: number;
  depth: number;
  nodes: number;
  pv: number[];
}

const pieceValue = (piece: number): number => (typeOf(piece) === KING ? 5000 : MATERIAL[typeOf(piece)]);

export class Searcher {
  private ttKey = new Int32Array(TT_SIZE);
  private ttMove = new Int32Array(TT_SIZE);
  private ttScore = new Int16Array(TT_SIZE);
  private ttDepth = new Int8Array(TT_SIZE);
  private ttFlag = new Int8Array(TT_SIZE);

  private killers = new Int32Array(MAX_PLY * 2);
  private historyScore = new Int32Array(90 * 90);

  private stackLo = new Int32Array(2048);
  private stackHi = new Int32Array(2048);
  private stackCheck = new Uint8Array(2048);
  private stackQuietStart = new Int32Array(2048);
  private base = 0;

  private pos!: Position;
  private nodes = 0;
  private deadline = 0;
  private aborted = false;
  private now: () => number = () => Date.now();

  clear(): void {
    this.ttKey.fill(0);
    this.ttFlag.fill(0);
    this.historyScore.fill(0);
  }

  search(position: Position, options: SearchOptions): SearchResult {
    const pos = position.clone();
    this.pos = pos;
    this.now = options.now ?? (() => Date.now());
    const random = options.random ?? Math.random;
    const start = this.now();
    this.deadline = start + options.timeMs;
    this.aborted = false;
    this.nodes = 0;
    this.killers.fill(0);
    for (let i = 0; i < this.historyScore.length; i++) this.historyScore[i] >>= 2;

    // The repetition stack: the game's history, then the root.
    const history = (options.history ?? []).slice(-1500);
    history.forEach((entry, i) => {
      this.stackLo[i] = entry.hashLo;
      this.stackHi[i] = entry.hashHi;
      this.stackCheck[i] = entry.inCheck ? 1 : 0;
      this.stackQuietStart[i] = 0;
    });
    this.base = history.length;
    this.stackLo[this.base] = pos.hashLo;
    this.stackHi[this.base] = pos.hashHi;
    this.stackCheck[this.base] = pos.inCheck(pos.side) ? 1 : 0;
    this.stackQuietStart[this.base] = 0;

    let rootMoves = options.rootMoves ? [...options.rootMoves] : pos.legalMoves();
    if (rootMoves.length === 0) return { move: 0, score: -MATE, depth: 0, nodes: 0, pv: [] };
    if (rootMoves.length === 1) {
      return { move: rootMoves[0], score: this.evaluate(), depth: 0, nodes: 0, pv: [rootMoves[0]] };
    }

    // Weak levels: score every root move with a full window, add noise, pick the best.
    if (options.noise && options.noise > 0) {
      const depth = Math.max(1, options.maxDepth);
      let best = rootMoves[0];
      let bestNoisy = -INF;
      let bestScore = -INF;
      for (const move of rootMoves) {
        const captured = pos.makeMove(move);
        const inCheck = pos.inCheck(pos.side);
        this.push(1, inCheck, captured !== 0);
        const score = -this.negamax(depth - 1, -INF, INF, 1, inCheck, true);
        pos.unmakeMove(move, captured);
        const noisy = score + (random() * 2 - 1) * options.noise;
        if (noisy > bestNoisy) {
          bestNoisy = noisy;
          best = move;
          bestScore = score;
        }
      }
      return { move: best, score: bestScore, depth, nodes: this.nodes, pv: [best] };
    }

    let bestMove = rootMoves[0];
    let bestScore = -INF;
    let completedDepth = 0;
    let lastScore = 0;
    for (let depth = 1; depth <= options.maxDepth; depth++) {
      let alpha = -INF;
      let beta = INF;
      if (depth >= 4) {
        alpha = lastScore - 60;
        beta = lastScore + 60;
      }
      let result: { move: number; score: number };
      for (;;) {
        result = this.searchRoot(rootMoves, depth, alpha, beta);
        if (this.aborted) break;
        if (result.score <= alpha) alpha = -INF;
        else if (result.score >= beta) beta = INF;
        else break;
      }
      if (this.aborted) {
        // A move found mid-iteration that beat the previous best is still trustworthy.
        if (result.move && result.score > bestScore && completedDepth > 0 && result.move !== bestMove) {
          bestMove = result.move;
          bestScore = result.score;
        }
        break;
      }
      bestMove = result.move;
      bestScore = result.score;
      lastScore = result.score;
      completedDepth = depth;
      rootMoves = [bestMove, ...rootMoves.filter((move) => move !== bestMove)];
      if (Math.abs(bestScore) >= MATE_BOUND && depth >= 2) break;
      if (this.now() - start > options.timeMs * 0.45) break;
    }

    return {
      move: bestMove,
      score: bestScore,
      depth: completedDepth,
      nodes: this.nodes,
      pv: this.principalVariation(pos, bestMove),
    };
  }

  /** Static evaluation from the side to move's point of view. */
  evaluate(): number {
    const pos = this.pos;
    const c = pos.counts;
    let score = pos.score;
    // King safety: a palace missing its advisors and elephants is dangerous in
    // proportion to the attackers the other side still has.
    for (const color of [RED, BLACK] as Color[]) {
      const enemy = (color ^ 1) as Color;
      const defenders = c[makePiece(color, ADVISOR)] + c[makePiece(color, ELEPHANT)];
      const attackers =
        2 * c[makePiece(enemy, ROOK)] + c[makePiece(enemy, HORSE)] + c[makePiece(enemy, CANNON)];
      const penalty = (4 - defenders) * attackers * 6;
      score += color === RED ? -penalty : penalty;
    }
    const relative = pos.side === RED ? score : -score;
    return relative + 10; // a small bonus for having the move
  }

  private push(ply: number, inCheck: boolean, irreversible: boolean): void {
    const index = this.base + ply;
    this.stackLo[index] = this.pos.hashLo;
    this.stackHi[index] = this.pos.hashHi;
    this.stackCheck[index] = inCheck ? 1 : 0;
    this.stackQuietStart[index] = irreversible ? index : this.stackQuietStart[index - 1];
  }

  /**
   * If the position at `ply` repeats an earlier one (in the search or the game),
   * its score for the side to move: a loss for whoever gave check with every
   * move of the cycle, a draw otherwise. Null when it does not repeat.
   */
  private repetition(ply: number): number | null {
    const index = this.base + ply;
    const lo = this.stackLo[index];
    const hi = this.stackHi[index];
    const stop = this.stackQuietStart[index];
    for (let i = index - 2; i >= stop; i -= 2) {
      if (this.stackLo[i] !== lo || this.stackHi[i] !== hi) continue;
      // Positions where the side to move now is to move again (index, index-2, ...)
      // are in check because of the opponent's moves; the others because of ours.
      let opponentChecks = true;
      let ourChecks = true;
      for (let k = index; k > i; k--) {
        if ((index - k) % 2 === 0) {
          if (!this.stackCheck[k]) opponentChecks = false;
        } else if (!this.stackCheck[k]) ourChecks = false;
      }
      if (opponentChecks && !ourChecks) return REP_WIN - ply;
      if (ourChecks && !opponentChecks) return -REP_WIN + ply;
      return 0;
    }
    return null;
  }

  private checkTime(): void {
    if ((this.nodes & 1023) === 0 && this.now() > this.deadline) this.aborted = true;
  }

  private searchRoot(moves: number[], depth: number, alpha: number, beta: number): { move: number; score: number } {
    const pos = this.pos;
    let bestMove = 0;
    let bestScore = -INF;
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const captured = pos.makeMove(move);
      const inCheck = pos.inCheck(pos.side);
      this.push(1, inCheck, captured !== 0);
      let score: number;
      if (i === 0) {
        score = -this.negamax(depth - 1, -beta, -alpha, 1, inCheck, true);
      } else {
        score = -this.negamax(depth - 1, -alpha - 1, -alpha, 1, inCheck, true);
        if (!this.aborted && score > alpha && score < beta) {
          score = -this.negamax(depth - 1, -beta, -alpha, 1, inCheck, true);
        }
      }
      pos.unmakeMove(move, captured);
      if (this.aborted) break;
      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    if (bestMove) this.store(depth, bestScore, EXACT, bestMove, 0);
    return { move: bestMove, score: bestScore };
  }

  private negamax(depth: number, alpha: number, beta: number, ply: number, inCheck: boolean, allowNull: boolean): number {
    this.nodes++;
    this.checkTime();
    if (this.aborted) return 0;

    const repeated = this.repetition(ply);
    if (repeated !== null) return repeated;
    if (ply >= MAX_PLY - 1) return this.evaluate();

    // Mate distance pruning.
    alpha = Math.max(alpha, -MATE + ply);
    beta = Math.min(beta, MATE - ply - 1);
    if (alpha >= beta) return alpha;

    if (inCheck) depth++;
    if (depth <= 0) return this.quiesce(alpha, beta, ply, inCheck);

    const pos = this.pos;
    const index = pos.hashLo & TT_MASK;
    let ttMove = 0;
    if (this.ttKey[index] === pos.hashHi && this.ttFlag[index]) {
      ttMove = this.ttMove[index];
      if (this.ttDepth[index] >= depth) {
        const score = this.fromTT(this.ttScore[index], ply);
        const flag = this.ttFlag[index];
        if (flag === EXACT) return score;
        if (flag === LOWER && score >= beta) return score;
        if (flag === UPPER && score <= alpha) return score;
      }
    }

    const pvNode = beta - alpha > 1;

    // Null move: if passing still leaves us above beta, this node is not worth searching fully.
    if (allowNull && !inCheck && !pvNode && depth >= 3 && this.hasBigPieces(pos.side) && this.evaluate() >= beta) {
      pos.switchSide();
      this.push(ply + 1, false, true);
      const reduction = depth >= 6 ? 3 : 2;
      const score = -this.negamax(depth - 1 - reduction, -beta, -beta + 1, ply + 1, false, false);
      pos.switchSide();
      if (this.aborted) return 0;
      if (score >= beta && score < MATE_BOUND) return beta;
    }

    const moves = pos.generateMoves([]);
    const scores = this.scoreMoves(moves, ttMove, ply);
    const side = pos.side;
    let legal = 0;
    let bestScore = -INF;
    let bestMove = 0;
    const startAlpha = alpha;

    for (let i = 0; i < moves.length; i++) {
      // Selection sort: pick the best remaining move.
      let pick = i;
      for (let j = i + 1; j < moves.length; j++) if (scores[j] > scores[pick]) pick = j;
      if (pick !== i) {
        [moves[i], moves[pick]] = [moves[pick], moves[i]];
        [scores[i], scores[pick]] = [scores[pick], scores[i]];
      }
      const move = moves[i];
      const captured = pos.makeMove(move);
      if (pos.inCheck(side)) {
        pos.unmakeMove(move, captured);
        continue;
      }
      legal++;
      const givesCheck = pos.inCheck(pos.side);
      this.push(ply + 1, givesCheck, captured !== 0);

      let score: number;
      if (legal === 1) {
        score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, givesCheck, true);
      } else {
        const quiet = captured === 0 && !givesCheck && !inCheck;
        const killer = move === this.killers[ply * 2] || move === this.killers[ply * 2 + 1];
        const reduction = quiet && !killer && depth >= 3 && legal > 3 ? (legal > 10 && depth >= 5 ? 2 : 1) : 0;
        score = -this.negamax(depth - 1 - reduction, -alpha - 1, -alpha, ply + 1, givesCheck, true);
        if (!this.aborted && score > alpha && reduction) {
          score = -this.negamax(depth - 1, -alpha - 1, -alpha, ply + 1, givesCheck, true);
        }
        if (!this.aborted && score > alpha && score < beta) {
          score = -this.negamax(depth - 1, -beta, -alpha, ply + 1, givesCheck, true);
        }
      }
      pos.unmakeMove(move, captured);
      if (this.aborted) return 0;

      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
      if (score > alpha) {
        alpha = score;
        if (alpha >= beta) {
          if (!captured) {
            if (this.killers[ply * 2] !== move) {
              this.killers[ply * 2 + 1] = this.killers[ply * 2];
              this.killers[ply * 2] = move;
            }
            const h = moveFrom(move) * 90 + moveTo(move);
            this.historyScore[h] = Math.min(this.historyScore[h] + depth * depth, 1 << 20);
          }
          break;
        }
      }
    }

    // No legal move: checkmate or stalemate, a loss either way.
    if (legal === 0) return -MATE + ply;

    const flag = bestScore >= beta ? LOWER : bestScore > startAlpha ? EXACT : UPPER;
    this.store(depth, bestScore, flag, bestMove, ply);
    return bestScore;
  }

  private quiesce(alpha: number, beta: number, ply: number, inCheck: boolean): number {
    this.nodes++;
    this.checkTime();
    if (this.aborted) return 0;
    if (ply >= MAX_PLY - 1) return this.evaluate();
    const pos = this.pos;
    const side = pos.side;

    let bestScore = -INF;
    if (!inCheck) {
      const stand = this.evaluate();
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      bestScore = stand;
    }

    const moves = pos.generateMoves([], !inCheck);
    const scores = this.scoreMoves(moves, 0, ply);
    let legal = 0;
    for (let i = 0; i < moves.length; i++) {
      let pick = i;
      for (let j = i + 1; j < moves.length; j++) if (scores[j] > scores[pick]) pick = j;
      if (pick !== i) {
        [moves[i], moves[pick]] = [moves[pick], moves[i]];
        [scores[i], scores[pick]] = [scores[pick], scores[i]];
      }
      const move = moves[i];
      const victim = pos.board[moveTo(move)];
      // Delta pruning: even winning this piece cannot lift us to alpha.
      if (!inCheck && victim && bestScore + pieceValue(victim) + 200 < alpha) continue;
      const captured = pos.makeMove(move);
      if (pos.inCheck(side)) {
        pos.unmakeMove(move, captured);
        continue;
      }
      legal++;
      const givesCheck = pos.inCheck(pos.side);
      const score = -this.quiesce(-beta, -alpha, ply + 1, givesCheck);
      pos.unmakeMove(move, captured);
      if (this.aborted) return 0;
      if (score > bestScore) bestScore = score;
      if (score > alpha) {
        alpha = score;
        if (alpha >= beta) break;
      }
    }
    if (inCheck && legal === 0) return -MATE + ply;
    return bestScore;
  }

  private scoreMoves(moves: number[], ttMove: number, ply: number): Int32Array {
    const board = this.pos.board;
    const scores = new Int32Array(moves.length);
    const k1 = this.killers[ply * 2];
    const k2 = this.killers[ply * 2 + 1];
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      if (move === ttMove) {
        scores[i] = 1 << 30;
        continue;
      }
      const from = moveFrom(move);
      const to = moveTo(move);
      const victim = board[to];
      if (victim) {
        scores[i] = (1 << 28) + pieceValue(victim) * 16 - (pieceValue(board[from]) >> 4);
      } else if (move === k1) {
        scores[i] = (1 << 27) + 1;
      } else if (move === k2) {
        scores[i] = 1 << 27;
      } else {
        scores[i] = this.historyScore[from * 90 + to];
      }
    }
    return scores;
  }

  private hasBigPieces(color: Color): boolean {
    const c = this.pos.counts;
    return c[makePiece(color, ROOK)] + c[makePiece(color, HORSE)] + c[makePiece(color, CANNON)] > 0;
  }

  private store(depth: number, score: number, flag: number, move: number, ply: number): void {
    const index = this.pos.hashLo & TT_MASK;
    if (this.ttKey[index] === this.pos.hashHi && this.ttDepth[index] > depth && this.ttFlag[index] === EXACT) return;
    this.ttKey[index] = this.pos.hashHi;
    this.ttMove[index] = move;
    this.ttScore[index] = this.toTT(score, ply);
    this.ttDepth[index] = Math.min(depth, 127);
    this.ttFlag[index] = flag;
  }

  private toTT(score: number, ply: number): number {
    if (score >= MATE_BOUND) return score + ply;
    if (score <= -MATE_BOUND) return score - ply;
    return score;
  }

  private fromTT(score: number, ply: number): number {
    if (score >= MATE_BOUND) return score - ply;
    if (score <= -MATE_BOUND) return score + ply;
    return score;
  }

  /** The expected line, read back from the transposition table. */
  private principalVariation(root: Position, first: number): number[] {
    const pos = root.clone();
    const line: number[] = [];
    let move = first;
    const seen = new Set<string>();
    while (move && line.length < 12) {
      if (!pos.legalMoves().includes(move)) break;
      line.push(move);
      pos.makeMove(move);
      const key = `${pos.hashLo}:${pos.hashHi}`;
      if (seen.has(key)) break;
      seen.add(key);
      const index = pos.hashLo & TT_MASK;
      move = this.ttKey[index] === pos.hashHi && this.ttFlag[index] ? this.ttMove[index] : 0;
    }
    return line;
  }
}
