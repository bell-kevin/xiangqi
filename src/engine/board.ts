/**
 * Board geometry and piece encoding shared by the whole engine.
 *
 * The board is a flat array of 90 points: `square = row * 9 + col`. Row 0 is
 * the top edge (Black's back rank) and row 9 the bottom edge (Red's back rank),
 * so Red moves "up" the board towards row 0. Column 0 is the left edge as Red
 * sees it.
 *
 * A piece is a small integer: `color << 3 | type`, so 0 is an empty point,
 * 1-7 are Red pieces and 9-15 are Black pieces.
 */

export const FILES = 9;
export const RANKS = 10;
export const SQUARES = FILES * RANKS;

export const RED = 0;
export const BLACK = 1;
export type Color = 0 | 1;

export const KING = 1;
export const ADVISOR = 2;
export const ELEPHANT = 3;
export const HORSE = 4;
export const ROOK = 5;
export const CANNON = 6;
export const PAWN = 7;
export type PieceType = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const PIECE_TYPES: readonly PieceType[] = [KING, ADVISOR, ELEPHANT, HORSE, ROOK, CANNON, PAWN];

export const makePiece = (color: Color, type: number): number => (color << 3) | type;
export const colorOf = (piece: number): Color => (piece >> 3) as Color;
export const typeOf = (piece: number): PieceType => (piece & 7) as PieceType;

export const square = (row: number, col: number): number => row * FILES + col;
export const rowOf = (sq: number): number => (sq / FILES) | 0;
export const colOf = (sq: number): number => sq % FILES;
export const onBoard = (row: number, col: number): boolean =>
  row >= 0 && row < RANKS && col >= 0 && col < FILES;

/** Whether a point is inside the given side's palace (the 3x3 box with the diagonals). */
export const inPalace = (color: Color, row: number, col: number): boolean =>
  col >= 3 && col <= 5 && (color === RED ? row >= 7 && row <= 9 : row >= 0 && row <= 2);

/** Whether a point is on the given side's own half of the board (before the river). */
export const onOwnSide = (color: Color, row: number): boolean => (color === RED ? row >= 5 : row <= 4);

/** A move is packed into one integer: the origin in the low 7 bits, the target above. */
export const encodeMove = (from: number, to: number): number => from | (to << 7);
export const moveFrom = (move: number): number => move & 127;
export const moveTo = (move: number): number => move >> 7;

/** The one-letter WXF code for each piece type, as used in FEN and notation. */
export const TYPE_LETTERS: Record<PieceType, string> = {
  [KING]: 'K',
  [ADVISOR]: 'A',
  [ELEPHANT]: 'B',
  [HORSE]: 'N',
  [ROOK]: 'R',
  [CANNON]: 'C',
  [PAWN]: 'P',
};

export const TYPE_NAMES: Record<PieceType, string> = {
  [KING]: 'General',
  [ADVISOR]: 'Advisor',
  [ELEPHANT]: 'Elephant',
  [HORSE]: 'Horse',
  [ROOK]: 'Chariot',
  [CANNON]: 'Cannon',
  [PAWN]: 'Soldier',
};

export const COLOR_NAMES: Record<Color, string> = { [RED]: 'Red', [BLACK]: 'Black' };
