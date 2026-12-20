import { describe, expect, it } from 'vitest';
import { Game, MOVE_LIMIT_PLIES, MoveRecord, judgeCycle } from '../engine/game';
import { fromIccs } from '../engine/notation';
import { START_FEN } from '../engine/position';
import { play } from './helpers';

/** Plays a cycle of moves over and over until the game ends (or the cycle has run `limit` times). */
const loop = (game: Game, cycle: string[], limit = 6) => {
  for (let i = 0; i < limit && !game.result; i++) {
    for (const move of cycle) {
      if (game.result) break;
      game.play(fromIccs(move));
    }
  }
  return game;
};

describe('repetition rules', () => {
  it('perpetual check loses for the side giving it', () => {
    // Red's chariot checks from the e file, then the f file; Black's general must step aside each time.
    const game = new Game('4k4/9/9/9/3R5/9/9/9/9/3K5 w - - 0 1');
    play(game, 'd5e5');
    loop(game, ['e9f9', 'e5f5', 'f9e9', 'f5e5']);
    expect(game.result).toEqual({ winner: 1, reason: 'perpetual-check' });
    // Decided on the third occurrence of the position after Red's first check.
    expect(game.ply).toBe(9);
  });

  it('perpetual chase of an unprotected piece loses', () => {
    // Red's chariot keeps attacking Black's lone cannon, which keeps stepping aside.
    const game = new Game('4k4/9/1c7/9/9/9/R8/9/9/3K5 w - - 0 1');
    loop(game, ['a3b3', 'b7a7', 'b3a3', 'a7b7']);
    expect(game.result).toEqual({ winner: 1, reason: 'perpetual-chase' });
  });

  it('chasing a protected piece is allowed: the repetition is a draw', () => {
    // The same dance, but Black's chariot on i7 guards the cannon along the rank.
    const game = new Game('4k4/9/1c6r/9/9/9/R8/9/9/3K5 w - - 0 1');
    loop(game, ['a3b3', 'b7a7', 'b3a3', 'a7b7']);
    expect(game.result).toEqual({ winner: null, reason: 'repetition' });
  });

  it('a plain repetition without checks or chases is a draw', () => {
    const game = new Game('4k4/9/1c7/9/9/9/9/9/9/R2K5 w - - 0 1');
    loop(game, ['a0a1', 'b7c7', 'a1a0', 'c7b7']);
    expect(game.result).toEqual({ winner: null, reason: 'repetition' });
    // The starting position is the one that occurs a third time.
    expect(game.ply).toBe(8);
  });

  it('perpetual check outranks perpetual chase', () => {
    const record = (color: 0 | 1, givesCheck: boolean, chased: number[]) =>
      ({ color, givesCheck, chased }) as unknown as MoveRecord;
    const cycle = [record(0, true, []), record(1, false, [7]), record(0, true, []), record(1, false, [7])];
    expect(judgeCycle(cycle)).toEqual({ winner: 1, reason: 'perpetual-check' });
    // Both sides checking: a draw.
    expect(judgeCycle([record(0, true, []), record(1, true, [])])).toEqual({ winner: null, reason: 'repetition' });
    // Chasing different pieces in turn is not a perpetual chase.
    expect(judgeCycle([record(0, false, [3]), record(1, false, []), record(0, false, [4]), record(1, false, [])])).toEqual({
      winner: null,
      reason: 'repetition',
    });
    // One check, one chase of the same piece still counts as chasing.
    expect(judgeCycle([record(0, true, []), record(1, false, []), record(0, false, [4]), record(1, false, [])])).toEqual({
      winner: 1,
      reason: 'perpetual-chase',
    });
  });
});

describe('the move limit', () => {
  it('draws after 60 moves each without a capture', () => {
    const game = new Game(`4k4/9/1c7/9/9/9/9/9/9/R2K5 w - - ${MOVE_LIMIT_PLIES - 1} 1`);
    play(game, 'a0a1');
    expect(game.result).toEqual({ winner: null, reason: 'move-limit' });
  });
});

describe('undo and replay', () => {
  it('undo restores the exact position, hash and piece ids', () => {
    const game = new Game();
    const fen = game.pos.toFen();
    const hash = [game.pos.hashLo, game.pos.hashHi];
    const ids = [...game.ids];
    play(game, 'h2e2', 'h7e7', 'e2e6', 'e7e3');
    expect(game.records[2].captured).not.toBe(0);
    for (let i = 0; i < 4; i++) game.undo();
    expect(game.pos.toFen()).toBe(fen);
    expect([game.pos.hashLo, game.pos.hashHi]).toEqual(hash);
    expect([...game.ids]).toEqual(ids);
  });

  it('rebuilds a game from its moves', () => {
    const moves = ['h2e2', 'h9g7', 'h0g2', 'i9h9', 'i0h0', 'b9c7'];
    const game = Game.fromMoves(START_FEN, moves);
    expect(game.iccsMoves()).toEqual(moves);
    expect(game.ply).toBe(6);
  });

  it('refuses illegal moves', () => {
    const game = new Game();
    expect(() => game.play(fromIccs('h2h8'))).toThrow();
    expect(() => game.play(fromIccs('e0e1'))).not.toThrow();
  });

  it('keeps a piece id attached to the piece as it moves', () => {
    const game = new Game();
    const id = game.ids[fromIccs('h2h2') & 127];
    play(game, 'h2e2');
    expect(game.ids[fromIccs('e2e2') & 127]).toBe(id);
  });

  it('reports the result a move would have without playing it', () => {
    const game = new Game('4k4/R8/8R/9/9/9/9/9/9/3K5 w - - 0 1');
    expect(game.resultAfter(fromIccs('i7i9'))).toEqual({ winner: 0, reason: 'checkmate' });
    expect(game.ply).toBe(0);
    expect(game.result).toBeNull();
  });

  it('resignation and agreed draws end the game', () => {
    const game = new Game();
    game.finish({ winner: 0, reason: 'resignation' });
    expect(game.legalMoves()).toEqual([]);
    game.reopen();
    expect(game.result).toBeNull();
  });
});
