/** Messages between the page and the AI worker. */
export interface BotRequest {
  id: number;
  /** The game's starting position and its moves in ICCS coordinates. */
  fen: string;
  moves: string[];
  level: number;
}

export interface BotReply {
  id: number;
  move: string | null;
  score: number;
  depth: number;
  fromBook: boolean;
  error?: string;
}

/**
 * Talks to one AI worker. A search cannot be interrupted from outside, so
 * cancelling means replacing the worker; the next request starts a new one.
 */
export class BotClient {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, { resolve: (reply: BotReply) => void; reject: (error: Error) => void }>();

  private ensureWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./bot.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (event: MessageEvent<BotReply>) => {
        const entry = this.pending.get(event.data.id);
        if (!entry) return;
        this.pending.delete(event.data.id);
        if (event.data.error) entry.reject(new Error(event.data.error));
        else entry.resolve(event.data);
      };
      this.worker.onerror = (event) => {
        for (const entry of this.pending.values()) entry.reject(new Error(event.message || 'The AI stopped'));
        this.pending.clear();
        this.worker?.terminate();
        this.worker = null;
      };
    }
    return this.worker;
  }

  request(fen: string, moves: string[], level: number): Promise<BotReply> {
    const id = this.nextId++;
    const worker = this.ensureWorker();
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const message: BotRequest = { id, fen, moves, level };
      worker.postMessage(message);
    });
  }

  /** Abandons any search in progress. Its promise never settles. */
  cancel(): void {
    if (this.pending.size === 0) return;
    this.pending.clear();
    this.worker?.terminate();
    this.worker = null;
  }
}
