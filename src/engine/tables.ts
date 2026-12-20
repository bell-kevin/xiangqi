/**
 * Precomputed move tables. Everything here depends only on board geometry, so
 * it is built once at load time and shared by move generation, attack
 * detection and the search.
 */
import {
  BLACK,
  Color,
  FILES,
  RANKS,
  RED,
  SQUARES,
  inPalace,
  onBoard,
  onOwnSide,
  rowOf,
  colOf,
  square,
} from './board';

const ORTHOGONAL = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
] as const;
const DIAGONAL = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
] as const;

/** For each point and direction, the points a sliding piece passes, nearest first. Index 0/1 are vertical. */
export const RAYS: number[][][] = [];
/** King steps for each side, restricted to its palace. */
export const KING_MOVES: number[][][] = [[], []];
/** Advisor steps for each side, restricted to its palace. */
export const ADVISOR_MOVES: number[][][] = [[], []];
/** Elephant moves for each side as [target, eye] pairs; the eye must be empty. */
export const ELEPHANT_MOVES: [number, number][][][] = [[], []];
/** Horse moves as [target, leg] pairs; the leg point next to the horse must be empty. */
export const HORSE_MOVES: [number, number][][] = [];
/** For a target point: [horse square, leg square] pairs from which a horse would attack it. */
export const HORSE_ATTACKERS: [number, number][][] = [];
/** Soldier moves for each side: forward, and sideways once across the river. */
export const PAWN_MOVES: number[][][] = [[], []];
/** For a target point and an attacking side: the points a soldier of that side attacks it from. */
export const PAWN_ATTACKERS: number[][][] = [[], []];

const forward = (color: Color): number => (color === RED ? -1 : 1);

for (let sq = 0; sq < SQUARES; sq++) {
  const row = rowOf(sq);
  const col = colOf(sq);

  RAYS[sq] = ORTHOGONAL.map(([dr, dc]) => {
    const ray: number[] = [];
    for (let r = row + dr, c = col + dc; onBoard(r, c); r += dr, c += dc) ray.push(square(r, c));
    return ray;
  });

  for (const color of [RED, BLACK] as Color[]) {
    KING_MOVES[color][sq] = inPalace(color, row, col)
      ? ORTHOGONAL.filter(([dr, dc]) => inPalace(color, row + dr, col + dc)).map(([dr, dc]) =>
          square(row + dr, col + dc),
        )
      : [];

    ADVISOR_MOVES[color][sq] = inPalace(color, row, col)
      ? DIAGONAL.filter(([dr, dc]) => inPalace(color, row + dr, col + dc)).map(([dr, dc]) =>
          square(row + dr, col + dc),
        )
      : [];

    ELEPHANT_MOVES[color][sq] = onOwnSide(color, row)
      ? DIAGONAL.filter(
          ([dr, dc]) => onBoard(row + 2 * dr, col + 2 * dc) && onOwnSide(color, row + 2 * dr),
        ).map(([dr, dc]) => [square(row + 2 * dr, col + 2 * dc), square(row + dr, col + dc)])
      : [];

    const pawn: number[] = [];
    const f = forward(color);
    if (onBoard(row + f, col)) pawn.push(square(row + f, col));
    if (!onOwnSide(color, row)) {
      if (col > 0) pawn.push(square(row, col - 1));
      if (col < FILES - 1) pawn.push(square(row, col + 1));
    }
    PAWN_MOVES[color][sq] = pawn;
  }

  const horse: [number, number][] = [];
  for (const [dr, dc] of [
    [-2, -1],
    [-2, 1],
    [2, -1],
    [2, 1],
    [-1, -2],
    [1, -2],
    [-1, 2],
    [1, 2],
  ]) {
    if (!onBoard(row + dr, col + dc)) continue;
    const leg = Math.abs(dr) === 2 ? square(row + dr / 2, col) : square(row, col + dc / 2);
    horse.push([square(row + dr, col + dc), leg]);
  }
  HORSE_MOVES[sq] = horse;
}

for (let sq = 0; sq < SQUARES; sq++) {
  HORSE_ATTACKERS[sq] = [];
  PAWN_ATTACKERS[RED][sq] = [];
  PAWN_ATTACKERS[BLACK][sq] = [];
}
for (let sq = 0; sq < SQUARES; sq++) {
  for (const [target, leg] of HORSE_MOVES[sq]) HORSE_ATTACKERS[target].push([sq, leg]);
  for (const color of [RED, BLACK] as Color[]) {
    for (const target of PAWN_MOVES[color][sq]) PAWN_ATTACKERS[color][target].push(sq);
  }
}

/** Sanity: 90 points. Exported so tests can assert the geometry. */
export const BOARD_POINTS = FILES * RANKS;
