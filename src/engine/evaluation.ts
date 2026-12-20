/**
 * Static evaluation tables: a value for every piece on every point, from Red's
 * point of view (Black's pieces count negative). The position keeps the sum
 * up to date as moves are made, so evaluating a leaf costs almost nothing.
 *
 * The numbers follow the usual xiangqi rules of thumb, in hundredths of a
 * soldier: a chariot is worth about two horses, a cannon a little more than a
 * horse in the opening, a soldier doubles in value once it crosses the river
 * and is best near the enemy palace, but is weak on the very last rank where
 * it can only move sideways.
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
  PIECE_TYPES,
  PieceType,
  RED,
  ROOK,
  SQUARES,
  colOf,
  makePiece,
  rowOf,
} from './board';

export const MATERIAL: Record<PieceType, number> = {
  [KING]: 0,
  [ADVISOR]: 200,
  [ELEPHANT]: 200,
  [HORSE]: 400,
  [ROOK]: 900,
  [CANNON]: 450,
  [PAWN]: 100,
};

/**
 * Positional bonus for a Red piece. `adv` is how far it has advanced (0 on
 * Red's back rank, 9 on Black's), `centre` its distance from the middle file.
 */
const positional = (type: PieceType, adv: number, col: number): number => {
  const centre = Math.abs(col - 4);
  switch (type) {
    case PAWN: {
      if (adv <= 4) return adv === 4 && centre === 0 ? 10 : 0;
      if (adv === 9) return 20 + (centre <= 1 ? 10 : 0);
      let bonus = 70; // across the river it moves sideways too
      if (adv >= 6 && adv <= 8) bonus += 25;
      if (centre <= 1) bonus += 25;
      else if (centre === 2) bonus += 10;
      return bonus;
    }
    case HORSE: {
      let bonus = (4 - centre) * 6;
      if (adv >= 2 && adv <= 4) bonus += 10;
      if (adv >= 5 && adv <= 7) bonus += 25;
      if (adv === 8) bonus += 10;
      if (col === 0 || col === 8) bonus -= 20;
      return bonus;
    }
    case CANNON: {
      let bonus = 0;
      if (col === 4) bonus += 15;
      if (adv <= 2) bonus += 5;
      if (adv >= 7) bonus += 10;
      return bonus;
    }
    case ROOK: {
      let bonus = adv * 3;
      if (centre <= 1) bonus += 10;
      if (adv === 6 || adv === 7) bonus += 15;
      if (adv === 0 && (col === 0 || col === 8)) bonus -= 10;
      return bonus;
    }
    case ADVISOR:
      return adv === 1 && col === 4 ? 10 : 0;
    case ELEPHANT:
      return adv === 2 && col === 4 ? 10 : col === 0 || col === 8 ? -5 : 0;
    case KING:
      return (adv === 0 ? 10 : -10 * adv) + (col === 4 ? 5 : 0);
  }
};

/** PIECE_SQUARE[piece][square]: signed value of that piece standing there (Red positive). */
export const PIECE_SQUARE: Int16Array[] = [];
for (let piece = 0; piece < 16; piece++) PIECE_SQUARE[piece] = new Int16Array(SQUARES);
for (const color of [RED, BLACK] as Color[]) {
  for (const type of PIECE_TYPES) {
    const table = PIECE_SQUARE[makePiece(color, type)];
    for (let sq = 0; sq < SQUARES; sq++) {
      const row = rowOf(sq);
      const col = colOf(sq);
      const adv = color === RED ? 9 - row : row;
      const value = MATERIAL[type] + positional(type, adv, col);
      table[sq] = color === RED ? value : -value;
    }
  }
}
