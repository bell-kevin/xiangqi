import { encodeMove, square } from '../engine/board';
import { Game } from '../engine/game';
import { fromIccs, toIccs } from '../engine/notation';
import { Position } from '../engine/position';

/** Board point from (row, col), row 0 being Black's back rank. */
export const sq = square;

/** Destinations of the piece on `from`, as ICCS squares, sorted. */
export const targetsOf = (fen: string, from: string): string[] => {
  const pos = Position.fromFen(fen);
  const fromSq = fromIccs(`${from}${from}`) & 127;
  return pos
    .legalMoves()
    .filter((m) => (m & 127) === fromSq)
    .map((m) => toIccs(m).slice(2))
    .sort();
};

export const play = (game: Game, ...moves: string[]): Game => {
  for (const move of moves) game.play(fromIccs(move));
  return game;
};

export const move = (fromRow: number, fromCol: number, toRow: number, toCol: number) =>
  encodeMove(square(fromRow, fromCol), square(toRow, toCol));

/** A minimal pseudo-random generator, so random games are the same on every run. */
export const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
