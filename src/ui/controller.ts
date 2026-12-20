/**
 * Everything that happens in a session, outside React: the game, whose turn
 * it is, the AI, undo/redo, review, hints and saving. Components read an
 * immutable snapshot through `useXiangqi` and call the methods here.
 */
import { BotClient } from '../ai/protocol';
import { BLACK, Color, RED, colorOf, encodeMove, moveFrom, moveTo } from '../engine/board';
import { Game, GameResult } from '../engine/game';
import { describeMove, fromIccs } from '../engine/notation';
import { START_FEN } from '../engine/position';
import { DEFAULT_SETUP, Settings, Setup, loadGame, loadSettings, saveGame, saveSettings } from './settings';
import { buzz, playSound } from './sound';

/** The AI always takes at least this long, so its reply never lands before your own move has finished animating. */
const MIN_THINK_MS = 450;
/** Pass-and-play turns the board after the move has been seen. */
const TURN_FLIP_MS = 550;
const HINT_LEVEL = 4;

export interface Hint {
  from: number;
  to: number;
  text: string;
}

export interface Snapshot {
  game: Game;
  /** The position on show: the live game, or an earlier one while reviewing. */
  shown: Game;
  version: number;
  setup: Setup;
  settings: Settings;
  selected: number | null;
  targets: number[];
  viewPly: number | null;
  thinking: boolean;
  hint: Hint | null;
  hinting: boolean;
  flipped: boolean;
  interactive: boolean;
  canUndo: boolean;
  canRedo: boolean;
  announcement: string;
  /** Counts games ending, so the UI can show the result once per ending. */
  endedCount: number;
}

export const resultTitle = (result: GameResult, setup: Setup): string => {
  if (result.winner === null) return 'Draw';
  if (setup.mode === 'ai') return result.winner === setup.humanColor ? 'You win!' : 'The computer wins';
  return `${result.winner === RED ? 'Red' : 'Black'} wins`;
};

export const resultReason = (result: GameResult, setup?: Setup): string => {
  const loserColor = result.winner === RED ? BLACK : RED;
  const loser = setup?.mode === 'ai' && setup.humanColor === loserColor ? 'You' : loserColor === RED ? 'Red' : 'Black';
  const possessive = loser === 'You' ? 'Your' : `${loser}'s`;
  switch (result.reason) {
    case 'checkmate':
      return `Checkmate: ${possessive} general is in check and has no escape.`;
    case 'stalemate':
      return `${loser === 'You' ? 'You have' : `${loser} has`} no legal move. In xiangqi that loses the game, even without check.`;
    case 'perpetual-check':
      return `${loser} repeated the position three times by checking on every move. Perpetual check loses.`;
    case 'perpetual-chase':
      return `${loser} repeated the position three times by chasing the same unprotected piece. Perpetual chase loses.`;
    case 'repetition':
      return 'The same position came up three times without a forbidden check or chase.';
    case 'move-limit':
      return 'Sixty moves each without a capture.';
    case 'material':
      return 'Neither side has a piece left that can cross the river, so no one can win.';
    case 'resignation':
      return `${loser} resigned.`;
    case 'agreement':
      return 'Both players agreed to a draw.';
  }
};

export class Controller {
  private game: Game;
  private redoStack: string[];
  private setup: Setup;
  private settings: Settings;
  private selected: number | null = null;
  private viewPly: number | null = null;
  private thinking = false;
  private hint: Hint | null = null;
  private hinting = false;
  private manualFlip = false;
  private turnFlip: boolean;
  private announcement = '';
  private endedCount = 0;
  private version = 0;

  private readonly bot = new BotClient();
  private readonly hintBot = new BotClient();
  private aiRequest = 0;
  private hintRequest = 0;
  private flipTimer = 0;
  private listeners = new Set<() => void>();
  private snapshot: Snapshot;

  constructor() {
    this.settings = loadSettings();
    const saved = loadGame();
    let game: Game | null = null;
    if (saved) {
      try {
        game = Game.fromMoves(saved.startFen, saved.moves);
        if (saved.finished && !game.result) game.finish(saved.finished);
      } catch {
        game = null; // A saved game that no longer replays: start fresh.
      }
    }
    this.game = game ?? new Game(START_FEN);
    this.setup = game && saved ? saved.setup : DEFAULT_SETUP;
    this.redoStack = game && saved ? saved.redo : [];
    this.turnFlip = this.game.side === BLACK;
    this.snapshot = this.buildSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    // The AI starts once someone is watching (and again after a reload mid-game).
    this.startAiIfDue();
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): Snapshot => this.snapshot;

  private changed(save = true): void {
    this.version++;
    this.snapshot = this.buildSnapshot();
    if (save) this.save();
    for (const listener of this.listeners) listener();
  }

  private buildSnapshot(): Snapshot {
    const game = this.game;
    const setup = this.setup;
    const humanTurn = setup.mode === 'local' || game.side === setup.humanColor;
    const interactive = this.viewPly === null && !game.result && humanTurn && !this.thinking;
    const shown =
      this.viewPly === null || this.viewPly >= game.ply
        ? game
        : Game.fromMoves(game.startFen, game.iccsMoves().slice(0, this.viewPly));
    const baseFlip =
      setup.mode === 'ai' ? setup.humanColor === BLACK : setup.orientation === 'flip-each-turn' ? this.turnFlip : false;
    return {
      game,
      shown,
      version: this.version,
      setup,
      settings: this.settings,
      selected: this.selected,
      targets: interactive && this.selected !== null ? game.movesFrom(this.selected).map(moveTo) : [],
      viewPly: this.viewPly,
      thinking: this.thinking,
      hint: this.hint,
      hinting: this.hinting,
      flipped: baseFlip !== this.manualFlip,
      interactive,
      canUndo: game.ply > 0 && (setup.mode === 'local' || game.records.some((r) => r.color === setup.humanColor)),
      canRedo: this.redoStack.length > 0 && !this.thinking && !game.result,
      announcement: this.announcement,
      endedCount: this.endedCount,
    };
  }

  private save(): void {
    const result = this.game.result;
    saveGame({
      setup: this.setup,
      startFen: this.game.startFen,
      moves: this.game.iccsMoves(),
      redo: this.redoStack,
      finished: result && (result.reason === 'resignation' || result.reason === 'agreement') ? result : null,
    });
  }

  // ---- Settings ----------------------------------------------------------

  setSettings = (patch: Partial<Settings>): void => {
    this.settings = { ...this.settings, ...patch };
    saveSettings(this.settings);
    this.changed(false);
  };

  // ---- Playing -------------------------------------------------------------

  canPick = (sq: number): boolean => {
    const { game } = this;
    return this.snapshot.interactive && game.pos.board[sq] !== 0 && colorOf(game.pos.board[sq]) === game.side;
  };

  select = (sq: number | null): void => {
    if (this.selected === sq) return;
    this.selected = sq;
    this.changed(false);
  };

  move = (from: number, to: number): void => {
    const move = encodeMove(from, to);
    if (!this.snapshot.interactive || !this.game.isLegal(move)) return;
    this.apply(move, true);
  };

  private apply(move: number, byHuman: boolean): void {
    const game = this.game;
    const text = describeMove(game.pos, move);
    const record = game.play(move);
    if (byHuman) {
      this.redoStack = this.redoStack[0] === text.iccs ? this.redoStack.slice(1) : [];
      buzz();
    }
    if (this.settings.sound) {
      playSound(game.result ? 'end' : record.givesCheck ? 'check' : record.captured ? 'capture' : 'move');
    }
    const who = record.color === RED ? 'Red' : 'Black';
    this.announcement = `${who} ${this.settings.notation === 'chinese' ? text.chinese : text.wxf}${
      record.givesCheck ? ', check' : ''
    }${game.result ? `. ${resultReason(game.result, this.setup)}` : ''}`;
    this.selected = null;
    this.hint = null;
    if (game.result) this.endedCount++;
    this.afterMove();
  }

  /** Re-renders, saves, and starts whatever the new position calls for. */
  private afterMove(): void {
    this.changed();
    this.scheduleTurnFlip();
    this.startAiIfDue();
  }

  private scheduleTurnFlip(): void {
    window.clearTimeout(this.flipTimer);
    this.flipTimer = window.setTimeout(() => {
      const next = this.game.side === BLACK;
      if (next !== this.turnFlip) {
        this.turnFlip = next;
        this.changed(false);
      }
    }, TURN_FLIP_MS);
  }

  private startAiIfDue(): void {
    const game = this.game;
    if (this.thinking || this.setup.mode !== 'ai' || game.result || game.side === this.setup.humanColor) return;
    const request = ++this.aiRequest;
    const started = performance.now();
    this.thinking = true;
    this.changed(false);
    this.bot
      .request(game.startFen, game.iccsMoves(), this.setup.level)
      .then((reply) => {
        if (request !== this.aiRequest) return;
        const wait = Math.max(0, MIN_THINK_MS - (performance.now() - started));
        window.setTimeout(() => {
          if (request !== this.aiRequest) return;
          this.thinking = false;
          const move = reply.move ? fromIccs(reply.move) : 0;
          if (move && this.game.isLegal(move)) this.apply(move, false);
          else this.changed(false);
        }, wait);
      })
      .catch(() => {
        if (request !== this.aiRequest) return;
        this.thinking = false;
        this.changed(false);
      });
  }

  private stopThinking(): void {
    this.aiRequest++;
    this.hintRequest++;
    this.bot.cancel();
    this.hintBot.cancel();
    this.thinking = false;
    this.hinting = false;
  }

  undo = (): void => {
    const game = this.game;
    if (!this.snapshot.canUndo) return;
    this.stopThinking();
    game.reopen();
    const takeBack = () => {
      const record = game.undo();
      if (record) this.redoStack = [record.text.iccs, ...this.redoStack];
    };
    takeBack();
    if (this.setup.mode === 'ai') {
      while (game.ply > 0 && game.side !== this.setup.humanColor) takeBack();
    }
    this.selected = null;
    this.hint = null;
    this.viewPly = null;
    this.announcement = 'Move taken back';
    this.afterMove();
  };

  redo = (): void => {
    const game = this.game;
    if (!this.snapshot.canRedo) return;
    const replay = (): boolean => {
      const next = this.redoStack[0];
      if (!next) return false;
      const move = fromIccs(next);
      if (!game.isLegal(move)) {
        this.redoStack = [];
        return false;
      }
      this.redoStack = this.redoStack.slice(1);
      game.play(move);
      return true;
    };
    this.stopThinking();
    if (!replay()) return;
    if (this.setup.mode === 'ai') {
      while (!game.result && game.side !== this.setup.humanColor && replay()) {
        // Also replays the computer's reply.
      }
    }
    this.selected = null;
    this.hint = null;
    this.viewPly = null;
    this.announcement = 'Move replayed';
    if (game.result) this.endedCount++;
    this.afterMove();
  };

  newGame = (setup: Setup): void => {
    this.stopThinking();
    this.game = new Game(START_FEN);
    this.setup = setup;
    this.redoStack = [];
    this.selected = null;
    this.hint = null;
    this.viewPly = null;
    this.manualFlip = false;
    this.turnFlip = false;
    this.announcement = 'New game';
    this.afterMove();
  };

  resign = (): void => {
    const game = this.game;
    if (game.result) return;
    this.stopThinking();
    const loser: Color = this.setup.mode === 'ai' ? this.setup.humanColor : game.side;
    game.finish({ winner: (loser ^ 1) as Color, reason: 'resignation' });
    this.selected = null;
    this.hint = null;
    if (this.settings.sound) playSound('end');
    this.endedCount++;
    this.changed();
  };

  agreeDraw = (): void => {
    if (this.game.result) return;
    this.stopThinking();
    this.game.finish({ winner: null, reason: 'agreement' });
    this.selected = null;
    this.hint = null;
    this.endedCount++;
    this.changed();
  };

  flip = (): void => {
    this.manualFlip = !this.manualFlip;
    this.changed(false);
  };

  requestHint = (): void => {
    const game = this.game;
    if (!this.snapshot.interactive || this.hinting) return;
    const request = ++this.hintRequest;
    this.hinting = true;
    this.changed(false);
    this.hintBot
      .request(game.startFen, game.iccsMoves(), HINT_LEVEL)
      .then((reply) => {
        if (request !== this.hintRequest) return;
        this.hinting = false;
        const move = reply.move ? fromIccs(reply.move) : 0;
        if (move && this.game.isLegal(move) && this.snapshot.interactive) {
          const text = describeMove(this.game.pos, move);
          this.hint = {
            from: moveFrom(move),
            to: moveTo(move),
            text: this.settings.notation === 'chinese' ? text.chinese : text.wxf,
          };
          this.selected = moveFrom(move);
        }
        this.changed(false);
      })
      .catch(() => {
        if (request !== this.hintRequest) return;
        this.hinting = false;
        this.changed(false);
      });
  };

  // ---- Reviewing earlier positions -----------------------------------------

  viewAt = (ply: number | null): void => {
    const game = this.game;
    this.viewPly = ply === null || ply >= game.ply ? null : Math.max(0, ply);
    this.selected = null;
    this.changed(false);
  };

  step = (delta: number): void => {
    const current = this.viewPly ?? this.game.ply;
    this.viewAt(Math.min(this.game.ply, Math.max(0, current + delta)));
  };
}
