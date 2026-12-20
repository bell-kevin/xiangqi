import { describe, expect, it } from 'vitest';
import { BOOK_LINES, LEVELS, bookMoves, chooseMove, levelById, safeRootMoves } from '../engine/bot';
import { Game } from '../engine/game';
import { fromIccs, toIccs } from '../engine/notation';
import { START_FEN } from '../engine/position';
import { Searcher } from '../engine/search';
import { play, seeded } from './helpers';

const quick = { ...levelById(4), timeMs: 400 };

describe('opening book', () => {
  it('contains only legal lines', () => {
    for (const line of BOOK_LINES) {
      expect(() => Game.fromMoves(START_FEN, line.split(' ')), line).not.toThrow();
    }
  });

  it('offers replies while the game follows a line, and none after', () => {
    expect(bookMoves(new Game()).map(toIccs).sort()).toEqual(['c0e2', 'c3c4', 'h0g2', 'h2e2']);
    expect(bookMoves(Game.fromMoves(START_FEN, ['h2e2'])).map(toIccs).sort()).toEqual(['b7e7', 'h7e7', 'h9g7']);
    expect(bookMoves(Game.fromMoves(START_FEN, ['a3a4']))).toEqual([]);
  });
});

describe('the AI', () => {
  it('finds mate in one', () => {
    const game = new Game('4k4/R8/8R/9/9/9/9/9/9/3K5 w - - 0 1');
    const choice = chooseMove(game, quick, new Searcher(), seeded(1));
    game.play(choice.move);
    expect(game.result).toEqual({ winner: 0, reason: 'checkmate' });
  });

  it('takes a free chariot', () => {
    // Black's chariot on e5 is unprotected and Red's cannon can take it over the soldier.
    const game = new Game('4k4/9/9/9/4r4/4P4/9/4C4/9/3K5 w - - 0 1');
    const choice = chooseMove(game, quick, new Searcher(), seeded(1));
    expect(game.pos.board[choice.move >> 7]).not.toBe(0);
  });


  it('never picks a move the repetition rules would make it lose', () => {
    // Red has been checking perpetually; the next check would be the third repetition.
    const game = new Game('4k4/9/9/9/3R5/9/9/9/9/3K5 w - - 0 1');
    play(game, 'd5e5', 'e9f9', 'e5f5', 'f9e9', 'f5e5', 'e9f9', 'e5f5', 'f9e9');
    const losing = fromIccs('f5e5');
    expect(game.resultAfter(losing)?.reason).toBe('perpetual-check');
    expect(safeRootMoves(game)).not.toContain(losing);
    const choice = chooseMove(game, quick, new Searcher(), seeded(5));
    expect(choice.move).not.toBe(losing);
  });

  it('plays a legal move at every level from a middlegame position', () => {
    const game = Game.fromMoves(START_FEN, ['h2e2', 'h9g7', 'h0g2', 'i9h9', 'i0h0', 'b9c7', 'h0h6', 'c6c5']);
    for (const level of LEVELS) {
      const choice = chooseMove(game, { ...level, timeMs: Math.min(level.timeMs, 300) }, new Searcher(), seeded(level.id));
      expect(game.legalMoves()).toContain(choice.move);
    }
  });

  it('finishes a short game against itself without errors', () => {
    const game = new Game();
    const searcher = new Searcher();
    const random = seeded(9);
    const level = { ...levelById(3), timeMs: 150 };
    for (let i = 0; i < 30 && !game.result; i++) game.play(chooseMove(game, level, searcher, random).move);
    expect(game.ply).toBeGreaterThan(10);
  }, 30000);
});
