/**
 * A game in progress: the position, the moves played, and the rulings that
 * end a game.
 *
 * How a game ends:
 * - The side to move has no legal move. Whether or not its general is in
 *   check, that side loses: in xiangqi stalemate is a loss, not a draw.
 * - A position occurs for the third time. The repetition rules decide:
 *   perpetual check loses, perpetual chase (attacking the same unprotected
 *   piece with every move) loses, anything else is a draw. When both sides
 *   break the same rule the game is drawn, and perpetual check outranks
 *   perpetual chase.
 * - 60 moves by each side (120 plies) without a capture: a draw.
 * - Neither side has a piece left that can cross the river (chariot, horse,
 *   cannon or soldier): a draw, because no one can ever give mate.
 * - Resignation or a draw agreed between the players.
 */
import {
  CANNON,
  Color,
  HORSE,
  KING,
  PAWN,
  PieceType,
  RED,
  ROOK,
  SQUARES,
  colorOf,
  moveFrom,
  moveTo,
  onOwnSide,
  rowOf,
  typeOf,
} from './board';
import { MoveText, describeMove, fromIccs, toIccs } from './notation';
import { Position, START_FEN } from './position';

export type ResultReason =
  | 'checkmate'
  | 'stalemate'
  | 'perpetual-check'
  | 'perpetual-chase'
  | 'repetition'
  | 'move-limit'
  | 'material'
  | 'resignation'
  | 'agreement';

export interface GameResult {
  /** The winning side, or null for a draw. */
  winner: Color | null;
  reason: ResultReason;
}

export interface MoveRecord {
  move: number;
  color: Color;
  piece: number;
  captured: number;
  pieceId: number;
  capturedId: number;
  text: MoveText;
  /** Whether this move put the other general in check. */
  givesCheck: boolean;
  /** Ids of enemy pieces this move began chasing, in the sense of the repetition rules. */
  chased: number[];
  /** Position hash and quiet-ply count after the move. */
  hashLo: number;
  hashHi: number;
  quietPlies: number;
}

/** 60 moves each without a capture. */
export const MOVE_LIMIT_PLIES = 120;

export class Game {
  readonly startFen: string;
  readonly pos: Position;
  /** A stable id for each piece, following it around the board; -1 for an empty point. */
  readonly ids = new Int16Array(SQUARES).fill(-1);
  readonly records: MoveRecord[] = [];
  result: GameResult | null = null;
  private readonly startHash: [number, number];
  private legalCache: number[] | null = null;

  constructor(fen: string = START_FEN) {
    this.pos = Position.fromFen(fen);
    this.startFen = this.pos.toFen();
    this.startHash = [this.pos.hashLo, this.pos.hashHi];
    let next = 0;
    for (let sq = 0; sq < SQUARES; sq++) if (this.pos.board[sq]) this.ids[sq] = next++;
    this.result = this.noMoveResult();
  }

  /** Rebuilds a game from its starting position and ICCS moves. */
  static fromMoves(fen: string, moves: readonly string[]): Game {
    const game = new Game(fen);
    for (const text of moves) game.play(fromIccs(text));
    return game;
  }

  get side(): Color {
    return this.pos.side;
  }

  get ply(): number {
    return this.records.length;
  }

  get lastRecord(): MoveRecord | undefined {
    return this.records[this.records.length - 1];
  }

  inCheck(): boolean {
    return this.pos.inCheck(this.pos.side);
  }

  legalMoves(): number[] {
    if (this.result) return [];
    if (!this.legalCache) this.legalCache = this.pos.legalMoves();
    return this.legalCache;
  }

  isLegal(move: number): boolean {
    return this.legalMoves().includes(move);
  }

  /** The legal moves of the piece on `from`. */
  movesFrom(from: number): number[] {
    return this.legalMoves().filter((move) => moveFrom(move) === from);
  }

  iccsMoves(): string[] {
    return this.records.map((record) => record.text.iccs);
  }

  play(move: number): MoveRecord {
    if (this.result) throw new Error('The game is over');
    if (!this.isLegal(move)) throw new Error(`Illegal move ${toIccs(move)}`);
    const pos = this.pos;
    const from = moveFrom(move);
    const to = moveTo(move);
    const color = pos.side;
    const enemy = (color ^ 1) as Color;
    const text = describeMove(pos, move);
    const attacksBefore = this.attackPairs(color);

    const pieceId = this.ids[from];
    const capturedId = this.ids[to];
    const piece = pos.board[from];
    const captured = pos.makeMove(move);
    this.ids[to] = pieceId;
    this.ids[from] = -1;
    pos.quietPlies = captured ? 0 : pos.quietPlies + 1;
    if (color !== RED) pos.moveNumber++;

    const record: MoveRecord = {
      move,
      color,
      piece,
      captured,
      pieceId,
      capturedId,
      text,
      givesCheck: pos.inCheck(enemy),
      chased: this.newChases(color, attacksBefore),
      hashLo: pos.hashLo,
      hashHi: pos.hashHi,
      quietPlies: pos.quietPlies,
    };
    this.records.push(record);
    this.legalCache = null;
    this.result = this.judge();
    return record;
  }

  /** Takes back the last move. */
  undo(): MoveRecord | undefined {
    const record = this.records.pop();
    if (!record) return undefined;
    const pos = this.pos;
    pos.unmakeMove(record.move, record.captured);
    this.ids[moveFrom(record.move)] = record.pieceId;
    this.ids[moveTo(record.move)] = record.capturedId;
    const previous = this.records[this.records.length - 1];
    pos.quietPlies = previous ? previous.quietPlies : Position.fromFen(this.startFen).quietPlies;
    if (record.color !== RED) pos.moveNumber--;
    this.legalCache = null;
    this.result = null;
    return record;
  }

  /** What the result would be if `move` were played now (null if the game would go on). */
  resultAfter(move: number): GameResult | null {
    this.play(move);
    const result = this.result;
    this.undo();
    return result;
  }

  /** Ends the game by resignation or agreement. */
  finish(result: GameResult): void {
    this.result = result;
    this.legalCache = null;
  }

  /** Clears a resignation or agreed draw, e.g. when a move is taken back. */
  reopen(): void {
    if (this.result && (this.result.reason === 'resignation' || this.result.reason === 'agreement')) {
      this.result = this.noMoveResult();
    }
  }

  /** Pieces each side has lost, in the order they were captured. */
  capturedPieces(): Record<Color, number[]> {
    const lost: Record<Color, number[]> = { 0: [], 1: [] };
    for (const record of this.records) if (record.captured) lost[colorOf(record.captured)].push(record.captured);
    return lost;
  }

  /** Position hash after `ply` moves (0 = the start). */
  hashAt(ply: number): [number, number] {
    if (ply === 0) return this.startHash;
    const record = this.records[ply - 1];
    return [record.hashLo, record.hashHi];
  }

  private noMoveResult(): GameResult | null {
    if (this.pos.legalMoves().length > 0) return null;
    const loser = this.pos.side;
    return {
      winner: (loser ^ 1) as Color,
      reason: this.pos.inCheck(loser) ? 'checkmate' : 'stalemate',
    };
  }

  private judge(): GameResult | null {
    const noMoves = this.noMoveResult();
    if (noMoves) return noMoves;
    const repetition = this.repetitionResult();
    if (repetition) return repetition;
    if (this.pos.quietPlies >= MOVE_LIMIT_PLIES) return { winner: null, reason: 'move-limit' };
    if (!this.pos.hasAttackers(0) && !this.pos.hasAttackers(1)) return { winner: null, reason: 'material' };
    return null;
  }

  /**
   * Applies the repetition rules once the current position has occurred three
   * times. The cycle examined is the stretch of moves since its previous
   * occurrence.
   */
  private repetitionResult(): GameResult | null {
    const n = this.records.length;
    const [lo, hi] = this.hashAt(n);
    let occurrences = 1;
    let previous = -1;
    // Positions before the last capture can never recur, so stop there.
    for (let ply = n - 2; ply >= 0 && ply >= n - this.pos.quietPlies; ply -= 2) {
      const [l, h] = this.hashAt(ply);
      if (l === lo && h === hi) {
        occurrences++;
        if (previous < 0) previous = ply;
      }
    }
    if (occurrences < 3) return null;
    return judgeCycle(this.records.slice(previous));
  }

  /** "attackerId>targetId" for every legal capture `color` has (whether or not it is its turn). */
  private attackPairs(color: Color): Set<string> {
    const pairs = new Set<string>();
    for (const move of this.pos.legalCaptures(color)) {
      pairs.add(`${this.ids[moveFrom(move)]}>${this.ids[moveTo(move)]}`);
    }
    return pairs;
  }

  /**
   * Ids of the enemy pieces that the move just made by `color` started to
   * chase. A chase is a new attack (a capture `color` could legally make next
   * that it could not make before) on a piece that is not protected, with the
   * usual exceptions: the general and soldiers may attack freely, a soldier
   * still on its own side of the river may be attacked freely, and a chariot
   * counts as unprotected when a horse or cannon attacks it.
   *
   * A piece is protected if, after the capture, its side could legally
   * capture back on that point, or if its side can already capture the
   * attacker (which pre-empts the threat).
   */
  private newChases(color: Color, before: Set<string>): number[] {
    const pos = this.pos;
    const enemy = (color ^ 1) as Color;
    const chased = new Set<number>();
    const enemyCaptureTargets = new Set(pos.legalCaptures(enemy).map(moveTo));

    for (const capture of pos.legalCaptures(color)) {
      const from = moveFrom(capture);
      const to = moveTo(capture);
      const attackerId = this.ids[from];
      const targetId = this.ids[to];
      if (before.has(`${attackerId}>${targetId}`)) continue;
      const attacker = typeOf(pos.board[from]) as PieceType;
      const target = typeOf(pos.board[to]) as PieceType;
      if (attacker === KING || attacker === PAWN || target === KING) continue;
      if (target === PAWN && onOwnSide(enemy, rowOf(to))) continue;
      // Two pieces of the same kind attacking each other is an offer to trade, not a chase.
      if (attacker === target && enemyCaptureTargets.has(from)) continue;

      const rookByMinor = target === ROOK && (attacker === HORSE || attacker === CANNON);
      if (!rookByMinor) {
        if (enemyCaptureTargets.has(from)) continue;
        if (this.canRecapture(color, capture)) continue;
      }
      chased.add(targetId);
    }
    return [...chased];
  }

  /** Whether, if `color` made `capture`, the other side could legally take back on that point. */
  private canRecapture(color: Color, capture: number): boolean {
    const pos = this.pos;
    const saved = pos.side;
    if (saved !== color) pos.switchSide();
    const captured = pos.makeMove(capture);
    const to = moveTo(capture);
    const recapture = pos.legalCaptures(pos.side).some((move) => moveTo(move) === to);
    pos.unmakeMove(capture, captured);
    if (saved !== color) pos.switchSide();
    return recapture;
  }
}

/**
 * Rules a repetition cycle. Each side "perpetually checks" if every one of
 * its moves in the cycle gave check, and "perpetually chases" if every move
 * was a check or a chase and the chase moves all attacked one same piece.
 */
export const judgeCycle = (cycle: readonly MoveRecord[]): GameResult => {
  const check: [boolean, boolean] = [false, false];
  const chase: [boolean, boolean] = [false, false];
  for (const color of [0, 1] as Color[]) {
    const moves = cycle.filter((record) => record.color === color);
    if (moves.length === 0) continue;
    check[color] = moves.every((record) => record.givesCheck);
    if (check[color]) continue;
    const chasing = moves.filter((record) => !record.givesCheck);
    if (chasing.every((record) => record.chased.length > 0)) {
      let common = new Set(chasing[0].chased);
      for (const record of chasing.slice(1)) common = new Set(record.chased.filter((id) => common.has(id)));
      chase[color] = common.size > 0;
    }
  }
  if (check[0] !== check[1]) return { winner: check[0] ? 1 : 0, reason: 'perpetual-check' };
  if (check[0]) return { winner: null, reason: 'repetition' };
  if (chase[0] !== chase[1]) return { winner: chase[0] ? 1 : 0, reason: 'perpetual-chase' };
  return { winner: null, reason: 'repetition' };
};
