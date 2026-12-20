import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game';
import { play, targetsOf } from './helpers';

// Positions are FEN with Black at the top. Unless a test is about it, the
// generals stand on different files so the flying-general rule stays out of the way.

describe('the general', () => {
  it('steps one point orthogonally and stays in the palace', () => {
    expect(targetsOf('3k5/3a5/9/9/9/9/9/9/4K4/9 w - - 0 1', 'e1')).toEqual(['d1', 'e0', 'e2', 'f1']);
    expect(targetsOf('3k5/9/9/9/9/9/9/9/9/5K3 w - - 0 1', 'f0')).toEqual(['e0', 'f1']);
  });

  it('may not face the other general on an open file', () => {
    // From d0, stepping right to e0 would face Black's general on e9.
    expect(targetsOf('4k4/9/9/9/9/9/9/9/9/3K5 w - - 0 1', 'd0')).toEqual(['d1']);
  });

  it('may face it when a piece stands between them', () => {
    expect(targetsOf('4k4/9/9/9/4p4/9/9/9/9/3K5 w - - 0 1', 'd0')).toEqual(['d1', 'e0']);
  });
});

describe('the advisor', () => {
  it('moves one point diagonally inside the palace only', () => {
    expect(targetsOf('4k4/9/9/9/9/9/9/9/3KA4/9 w - - 0 1', 'e1')).toEqual(['d0', 'd2', 'f0', 'f2']);
    expect(targetsOf('4k4/9/9/9/9/9/9/5A3/9/3K5 w - - 0 1', 'f2')).toEqual(['e1']);
  });
});

describe('the elephant', () => {
  it('moves exactly two points diagonally', () => {
    expect(targetsOf('4k4/9/9/9/9/9/9/4B4/9/3K5 w - - 0 1', 'e2')).toEqual(['c0', 'c4', 'g0', 'g4']);
  });

  it('is blocked by a piece on its eye', () => {
    expect(targetsOf('4k4/9/9/9/9/9/3n5/4B4/9/3K5 w - - 0 1', 'e2')).toEqual(['c0', 'g0', 'g4']);
  });

  it('may not cross the river', () => {
    expect(targetsOf('4k4/9/9/9/9/2B6/9/9/9/3K5 w - - 0 1', 'c4')).toEqual(['a2', 'e2']);
    expect(targetsOf('3k5/9/9/9/2b6/9/9/9/9/4K4 b - - 0 1', 'c5')).toEqual(['a7', 'e7']);
  });
});

describe('the horse', () => {
  it('moves one straight then one diagonal, to up to eight points', () => {
    expect(targetsOf('4k4/9/9/9/9/4N4/9/9/9/3K5 w - - 0 1', 'e4')).toEqual(
      ['c3', 'c5', 'd2', 'd6', 'f2', 'f6', 'g3', 'g5'].sort(),
    );
  });

  it('is hobbled by a piece next to it in the direction it would go', () => {
    // A soldier in front blocks both forward moves; one on the right blocks both rightward ones.
    expect(targetsOf('4k4/9/9/9/4p4/4NP3/9/9/9/3K5 w - - 0 1', 'e4')).toEqual(['c3', 'c5', 'd2', 'f2']);
  });

  it('is not blocked by pieces on the diagonal', () => {
    expect(targetsOf('4k4/9/9/9/3p1p3/4N4/3p1p3/9/9/3K5 w - - 0 1', 'e4')).toHaveLength(8);
  });
});

describe('the chariot', () => {
  it('slides until blocked and captures the first enemy piece', () => {
    expect(targetsOf('4k4/9/1P7/9/9/1R4p2/9/9/9/3K5 w - - 0 1', 'b4')).toEqual(
      ['a4', 'b0', 'b1', 'b2', 'b3', 'b5', 'b6', 'c4', 'd4', 'e4', 'f4', 'g4'].sort(),
    );
  });
});

describe('the cannon', () => {
  it('moves like a chariot but captures only over exactly one screen', () => {
    expect(targetsOf('1n2k4/9/9/1p7/9/9/9/1C7/9/3K5 w - - 0 1', 'b2')).toEqual(
      ['a2', 'b0', 'b1', 'b3', 'b4', 'b5', 'b9', 'c2', 'd2', 'e2', 'f2', 'g2', 'h2', 'i2'].sort(),
    );
  });

  it('may not capture without a screen, or over two', () => {
    expect(targetsOf('1n2k4/9/9/9/9/9/9/1C7/9/3K5 w - - 0 1', 'b2')).not.toContain('b9');
    expect(targetsOf('1n2k4/1p7/9/1p7/9/9/9/1C7/9/3K5 w - - 0 1', 'b2')).not.toContain('b9');
  });

  it('uses a friendly piece as a screen too', () => {
    expect(targetsOf('1n2k4/9/9/1P7/9/9/9/1C7/9/3K5 w - - 0 1', 'b2')).toContain('b9');
  });
});

describe('the soldier', () => {
  it('only moves forward before the river', () => {
    expect(targetsOf('4k4/9/9/9/9/9/2P6/9/9/3K5 w - - 0 1', 'c3')).toEqual(['c4']);
    expect(targetsOf('3k5/9/9/2p6/9/9/9/9/9/4K4 b - - 0 1', 'c6')).toEqual(['c5']);
  });

  it('also moves sideways after crossing, never backwards', () => {
    expect(targetsOf('4k4/9/9/9/6P2/9/9/9/9/3K5 w - - 0 1', 'g5')).toEqual(['f5', 'g6', 'h5']);
    expect(targetsOf('3k5/9/9/9/9/2p6/9/9/9/4K4 b - - 0 1', 'c4')).toEqual(['b4', 'c3', 'd4']);
  });

  it('can only move sideways on the last rank', () => {
    expect(targetsOf('3k5/9/9/9/9/9/9/9/9/2p1K4 b - - 0 1', 'c0')).toEqual(['b0', 'd0']);
  });
});

describe('check', () => {
  it('forbids moves that leave the own general attacked (pins)', () => {
    // The red chariot is pinned against its general by Black's chariot.
    expect(targetsOf('3k5/9/4r4/9/9/9/9/9/4R4/4K4 w - - 0 1', 'e1')).toEqual(
      ['e2', 'e3', 'e4', 'e5', 'e6', 'e7'].sort(),
    );
  });

  it('pins a piece standing between the two generals', () => {
    expect(targetsOf('4k4/9/9/9/9/4N4/9/9/9/4K4 w - - 0 1', 'e4')).toEqual([]);
  });

  it('is given by a cannon through a screen', () => {
    expect(new Game('3k5/9/9/9/9/4c4/9/4P4/9/4K4 w - - 0 1').inCheck()).toBe(true);
    expect(new Game('3k5/9/9/9/9/4c4/9/9/9/4K4 w - - 0 1').inCheck()).toBe(false);
    expect(new Game('3k5/9/4c4/9/4p4/9/9/9/9/4K4 w - - 0 1').inCheck()).toBe(true);
  });

  it('is given by a horse only if its leg is free', () => {
    expect(new Game('3k5/9/9/9/9/9/9/5n3/9/4K4 w - - 0 1').inCheck()).toBe(true);
    expect(new Game('3k5/9/9/9/9/9/9/5n3/5P3/4K4 w - - 0 1').inCheck()).toBe(false);
  });
});

describe('the end of the game', () => {
  it('is checkmate when the side in check has no legal move', () => {
    const game = new Game('4k3R/R8/9/9/9/9/9/9/9/3K5 b - - 0 1');
    expect(game.result).toEqual({ winner: 0, reason: 'checkmate' });
  });

  it('is a loss, not a draw, when the side to move has no move but is not in check', () => {
    const game = new Game('4k4/R8/5R3/9/9/9/9/9/9/3K5 b - - 0 1');
    expect(game.inCheck()).toBe(false);
    expect(game.result).toEqual({ winner: 0, reason: 'stalemate' });
  });

  it('is a draw when neither side has a piece that can cross the river', () => {
    // Red's general takes the last soldier; only generals and an advisor remain.
    const game = new Game('3k5/9/9/9/9/9/9/9/4p4/3AK4 w - - 0 1');
    expect(game.inCheck()).toBe(true);
    play(game, 'e0e1');
    expect(game.result).toEqual({ winner: null, reason: 'material' });
  });
});
