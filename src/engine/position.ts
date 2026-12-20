/**
 * A xiangqi position with fast make/unmake, move generation and check
 * detection. This is the core of the rules: everything else (game records,
 * repetition rulings, the AI) is built on it.
 */
import {
  ADVISOR,
  BLACK,
  CANNON,
  Color,
  ELEPHANT,
  HORSE,
  KING,
  PAWN,
  RED,
  ROOK,
  SQUARES,
  colorOf,
  encodeMove,
  makePiece,
  moveFrom,
  moveTo,
  typeOf,
} from './board';
import { PIECE_SQUARE } from './evaluation';
import {
  ADVISOR_MOVES,
  ELEPHANT_MOVES,
  HORSE_ATTACKERS,
  HORSE_MOVES,
  KING_MOVES,
  PAWN_ATTACKERS,
  PAWN_MOVES,
  RAYS,
} from './tables';

export const START_FEN = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - 0 1';

// Zobrist keys: two independent 32-bit halves, from a fixed seed so the main
// thread and the AI worker hash positions identically.
let seed = 0x9e3779b9;
const random32 = (): number => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return seed | 0;
};
const ZOBRIST_LO: Int32Array[] = [];
const ZOBRIST_HI: Int32Array[] = [];
for (let piece = 0; piece < 16; piece++) {
  ZOBRIST_LO[piece] = new Int32Array(SQUARES);
  ZOBRIST_HI[piece] = new Int32Array(SQUARES);
  for (let sq = 0; sq < SQUARES; sq++) {
    ZOBRIST_LO[piece][sq] = random32();
    ZOBRIST_HI[piece][sq] = random32();
  }
}
const SIDE_LO = random32();
const SIDE_HI = random32();

const FEN_LETTERS: Record<string, number> = {
  k: KING,
  a: ADVISOR,
  b: ELEPHANT,
  e: ELEPHANT,
  n: HORSE,
  h: HORSE,
  r: ROOK,
  c: CANNON,
  p: PAWN,
};
const FEN_OUT = ['', 'k', 'a', 'b', 'n', 'r', 'c', 'p'];

export class Position {
  board = new Int8Array(SQUARES);
  side: Color = RED;
  kingSq: [number, number] = [-1, -1];
  hashLo = 0;
  hashHi = 0;
  /** Sum of PIECE_SQUARE over the board, from Red's point of view. */
  score = 0;
  /** How many of each piece code are on the board. */
  counts = new Int8Array(16);
  /** Plies since the last capture (for the move-limit draw) and the FEN move number. */
  quietPlies = 0;
  moveNumber = 1;

  static fromFen(fen: string): Position {
    const pos = new Position();
    const [placement, side = 'w', , , quiet = '0', move = '1'] = fen.trim().split(/\s+/);
    const rows = placement.split('/');
    if (rows.length !== 10) throw new Error(`FEN needs 10 ranks, got ${rows.length}`);
    rows.forEach((rowText, row) => {
      let col = 0;
      for (const ch of rowText) {
        if (/\d/.test(ch)) {
          col += Number(ch);
          continue;
        }
        const type = FEN_LETTERS[ch.toLowerCase()];
        if (!type) throw new Error(`Unknown piece letter "${ch}" in FEN`);
        if (col > 8) throw new Error(`FEN rank ${row + 1} is too long`);
        pos.put(row * 9 + col, makePiece(ch === ch.toUpperCase() ? RED : BLACK, type));
        col++;
      }
      if (col !== 9) throw new Error(`FEN rank ${row + 1} has ${col} points, not 9`);
    });
    if (pos.kingSq[RED] < 0 || pos.kingSq[BLACK] < 0) throw new Error('Both sides need a general');
    pos.side = side === 'b' ? BLACK : RED;
    if (pos.side === BLACK) {
      pos.hashLo ^= SIDE_LO;
      pos.hashHi ^= SIDE_HI;
    }
    pos.quietPlies = Number(quiet) || 0;
    pos.moveNumber = Number(move) || 1;
    return pos;
  }

  toFen(): string {
    const rows: string[] = [];
    for (let row = 0; row < 10; row++) {
      let text = '';
      let empty = 0;
      for (let col = 0; col < 9; col++) {
        const piece = this.board[row * 9 + col];
        if (!piece) {
          empty++;
          continue;
        }
        if (empty) text += empty;
        empty = 0;
        const letter = FEN_OUT[typeOf(piece)];
        text += colorOf(piece) === RED ? letter.toUpperCase() : letter;
      }
      if (empty) text += empty;
      rows.push(text);
    }
    return `${rows.join('/')} ${this.side === RED ? 'w' : 'b'} - - ${this.quietPlies} ${this.moveNumber}`;
  }

  clone(): Position {
    const copy = new Position();
    copy.board.set(this.board);
    copy.side = this.side;
    copy.kingSq = [this.kingSq[0], this.kingSq[1]];
    copy.hashLo = this.hashLo;
    copy.hashHi = this.hashHi;
    copy.score = this.score;
    copy.counts.set(this.counts);
    copy.quietPlies = this.quietPlies;
    copy.moveNumber = this.moveNumber;
    return copy;
  }

  private put(sq: number, piece: number): void {
    this.board[sq] = piece;
    this.hashLo ^= ZOBRIST_LO[piece][sq];
    this.hashHi ^= ZOBRIST_HI[piece][sq];
    this.score += PIECE_SQUARE[piece][sq];
    this.counts[piece]++;
    if (typeOf(piece) === KING) this.kingSq[colorOf(piece)] = sq;
  }

  private remove(sq: number): void {
    const piece = this.board[sq];
    this.board[sq] = 0;
    this.hashLo ^= ZOBRIST_LO[piece][sq];
    this.hashHi ^= ZOBRIST_HI[piece][sq];
    this.score -= PIECE_SQUARE[piece][sq];
    this.counts[piece]--;
  }

  /** Plays a move (assumed pseudo-legal) and returns the captured piece, or 0. */
  makeMove(move: number): number {
    const from = moveFrom(move);
    const to = moveTo(move);
    const piece = this.board[from];
    const captured = this.board[to];
    if (captured) this.remove(to);
    this.remove(from);
    this.put(to, piece);
    this.switchSide();
    return captured;
  }

  unmakeMove(move: number, captured: number): void {
    const from = moveFrom(move);
    const to = moveTo(move);
    const piece = this.board[to];
    this.switchSide();
    this.remove(to);
    this.put(from, piece);
    if (captured) this.put(to, captured);
  }

  /** Passes the turn without moving: only used by the AI's null-move search. */
  switchSide(): void {
    this.side = (this.side ^ 1) as Color;
    this.hashLo ^= SIDE_LO;
    this.hashHi ^= SIDE_HI;
  }

  /**
   * Appends every pseudo-legal move for the side to move: moves that obey how
   * each piece moves but may leave the mover's own general in check (or facing
   * the other general). With `capturesOnly`, just the captures.
   */
  generateMoves(out: number[], capturesOnly = false, color: Color = this.side): number[] {
    const board = this.board;
    const own = color << 3;
    // A target is fine if it is empty (unless only captures are wanted) or holds an enemy piece.
    const ok = (target: number): boolean => {
      const p = board[target];
      return p === 0 ? !capturesOnly : (p & 8) !== own;
    };
    for (let from = 0; from < SQUARES; from++) {
      const piece = board[from];
      if (!piece || (piece & 8) !== own) continue;
      switch (piece & 7) {
        case KING:
          for (const to of KING_MOVES[color][from]) if (ok(to)) out.push(encodeMove(from, to));
          break;
        case ADVISOR:
          for (const to of ADVISOR_MOVES[color][from]) if (ok(to)) out.push(encodeMove(from, to));
          break;
        case ELEPHANT:
          for (const [to, eye] of ELEPHANT_MOVES[color][from]) {
            if (board[eye] === 0 && ok(to)) out.push(encodeMove(from, to));
          }
          break;
        case HORSE:
          for (const [to, leg] of HORSE_MOVES[from]) {
            if (board[leg] === 0 && ok(to)) out.push(encodeMove(from, to));
          }
          break;
        case ROOK:
          for (const ray of RAYS[from]) {
            for (const to of ray) {
              const p = board[to];
              if (p === 0) {
                if (!capturesOnly) out.push(encodeMove(from, to));
                continue;
              }
              if ((p & 8) !== own) out.push(encodeMove(from, to));
              break;
            }
          }
          break;
        case CANNON:
          for (const ray of RAYS[from]) {
            let screened = false;
            for (const to of ray) {
              const p = board[to];
              if (!screened) {
                if (p === 0) {
                  if (!capturesOnly) out.push(encodeMove(from, to));
                } else {
                  screened = true;
                }
              } else if (p !== 0) {
                if ((p & 8) !== own) out.push(encodeMove(from, to));
                break;
              }
            }
          }
          break;
        case PAWN:
          for (const to of PAWN_MOVES[color][from]) if (ok(to)) out.push(encodeMove(from, to));
          break;
      }
    }
    return out;
  }

  /**
   * Whether `color`'s general is in check: attacked by any enemy piece, or
   * facing the enemy general on an open file (the "flying general" rule makes
   * that position illegal for whoever just moved into it).
   */
  inCheck(color: Color): boolean {
    const king = this.kingSq[color];
    const enemy = (color ^ 1) as Color;
    const board = this.board;
    const enemyRook = makePiece(enemy, ROOK);
    const enemyCannon = makePiece(enemy, CANNON);
    const enemyKing = makePiece(enemy, KING);

    const rays = RAYS[king];
    for (let dir = 0; dir < 4; dir++) {
      let screened = false;
      for (const sq of rays[dir]) {
        const p = board[sq];
        if (p === 0) continue;
        if (!screened) {
          if (p === enemyRook) return true;
          if (dir < 2 && p === enemyKing) return true;
          screened = true;
        } else {
          if (p === enemyCannon) return true;
          break;
        }
      }
    }

    const enemyHorse = makePiece(enemy, HORSE);
    for (const [horse, leg] of HORSE_ATTACKERS[king]) {
      if (board[horse] === enemyHorse && board[leg] === 0) return true;
    }

    const enemyPawn = makePiece(enemy, PAWN);
    for (const sq of PAWN_ATTACKERS[enemy][king]) if (board[sq] === enemyPawn) return true;

    return false;
  }

  /** Whether a pseudo-legal move leaves the mover's own general safe. */
  isLegal(move: number): boolean {
    const mover = this.side;
    const captured = this.makeMove(move);
    const legal = !this.inCheck(mover);
    this.unmakeMove(move, captured);
    return legal;
  }

  /** Every legal move for `color` (the side to move by default). */
  legalMoves(color: Color = this.side): number[] {
    const saved = this.side;
    if (color !== saved) this.switchSide();
    const moves = this.generateMoves([], false).filter((move) => this.isLegal(move));
    if (color !== saved) this.switchSide();
    return moves;
  }

  /** Legal captures for `color`, even when it is not that side's turn. */
  legalCaptures(color: Color): number[] {
    const saved = this.side;
    if (color !== saved) this.switchSide();
    const moves = this.generateMoves([], true).filter((move) => this.isLegal(move));
    if (color !== saved) this.switchSide();
    return moves;
  }

  /** Whether either side still has a piece that can cross the river and give check. */
  hasAttackers(color: Color): boolean {
    const c = this.counts;
    return (
      c[makePiece(color, ROOK)] + c[makePiece(color, HORSE)] + c[makePiece(color, CANNON)] + c[makePiece(color, PAWN)] >
      0
    );
  }
}
