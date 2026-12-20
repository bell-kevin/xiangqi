import { describe, expect, it } from 'vitest';
import { Color } from '../engine/board';
import { Position, START_FEN } from '../engine/position';

const perft = (pos: Position, depth: number): number => {
  if (depth === 0) return 1;
  let nodes = 0;
  for (const move of pos.generateMoves([])) {
    const captured = pos.makeMove(move);
    if (!pos.inCheck((pos.side ^ 1) as Color)) nodes += perft(pos, depth - 1);
    pos.unmakeMove(move, captured);
  }
  return nodes;
};

describe('perft from the starting position', () => {
  // The standard figures for xiangqi move generation (see chessprogramming.org/Perft_Results).
  it.each([
    [1, 44],
    [2, 1920],
    [3, 79666],
    [4, 3290240],
  ])('depth %i has %i leaf positions', (depth, nodes) => {
    expect(perft(Position.fromFen(START_FEN), depth)).toBe(nodes);
  });

  it('leaves the position exactly as it found it', () => {
    const pos = Position.fromFen(START_FEN);
    const before = [pos.toFen(), pos.hashLo, pos.hashHi, pos.score];
    perft(pos, 3);
    expect([pos.toFen(), pos.hashLo, pos.hashHi, pos.score]).toEqual(before);
  });
});
