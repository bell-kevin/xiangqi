/// <reference lib="webworker" />
/**
 * Runs the AI off the main thread, so the board stays responsive while it
 * thinks. It keeps one searcher (and its transposition table) for the life of
 * the page, so later moves reuse what earlier searches learned.
 */
import { chooseMove, levelById } from '../engine/bot';
import { Game } from '../engine/game';
import { toIccs } from '../engine/notation';
import { Searcher } from '../engine/search';
import type { BotReply, BotRequest } from './protocol';

const searcher = new Searcher();

self.onmessage = (event: MessageEvent<BotRequest>) => {
  const { id, fen, moves, level } = event.data;
  try {
    const game = Game.fromMoves(fen, moves);
    const choice = chooseMove(game, levelById(level), searcher);
    const reply: BotReply = {
      id,
      move: choice.move ? toIccs(choice.move) : null,
      score: choice.score,
      depth: choice.depth,
      fromBook: choice.fromBook,
    };
    self.postMessage(reply);
  } catch (error) {
    const reply: BotReply = { id, move: null, score: 0, depth: 0, fromBook: false, error: String(error) };
    self.postMessage(reply);
  }
};
