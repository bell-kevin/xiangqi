import { afterEach, expect, it, vi } from 'vitest';
import { BotClient } from '../ai/protocol';
import { Game } from '../engine/game';
import { toIccs } from '../engine/notation';
import { START_FEN } from '../engine/position';

afterEach(() => { vi.unstubAllGlobals(); });

it('returns a legal reply when the browser blocks workers', async () => {
  vi.stubGlobal('Worker', undefined);
  const moves = ['a3a4'];
  const reply = await new BotClient().request(START_FEN, moves, 6);
  expect(Game.fromMoves(START_FEN, moves).legalMoves().map(toIccs)).toContain(reply.move);
});

it('recovers a pending request if the worker script fails to load', async () => {
  vi.stubGlobal('Worker', class {
    onerror?: (event: { message: string }) => void;
    postMessage() { queueMicrotask(() => this.onerror?.({ message: 'Worker failed to load' })); }
    terminate = vi.fn();
  });
  const reply = await new BotClient().request(START_FEN, [], 4);
  expect(reply.fromBook).toBe(true);
  expect(new Game().legalMoves().map(toIccs)).toContain(reply.move);
});
