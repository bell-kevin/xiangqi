import { BLACK, Color, RED } from '../engine/board';
import type { GameResult } from '../engine/game';
import type { PieceStyle } from './Piece';

export type BoardTheme = 'wood' | 'jade' | 'night';
export type NotationStyle = 'wxf' | 'chinese';

export interface Settings {
  pieceStyle: PieceStyle;
  boardTheme: BoardTheme;
  notation: NotationStyle;
  showTargets: boolean;
  showLastMove: boolean;
  showCoordinates: boolean;
  sound: boolean;
  animate: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  pieceStyle: 'traditional',
  boardTheme: 'wood',
  notation: 'wxf',
  showTargets: true,
  showLastMove: true,
  showCoordinates: true,
  sound: true,
  animate: true,
};

export type Mode = 'ai' | 'local';
/**
 * How a two-player game is shown: always from Red's side, turned to face
 * whoever is to move (pass the phone), or face to face with the top player's
 * pieces upside down (a tablet lying flat between two people).
 */
export type Orientation = 'fixed' | 'flip-each-turn' | 'face-to-face';

export interface Setup {
  mode: Mode;
  humanColor: Color;
  level: number;
  orientation: Orientation;
}

export const DEFAULT_SETUP: Setup = { mode: 'ai', humanColor: RED, level: 3, orientation: 'fixed' };

export interface SavedGame {
  setup: Setup;
  startFen: string;
  moves: string[];
  redo: string[];
  /** A resignation or agreed draw (other results are recomputed from the moves). */
  finished: GameResult | null;
}

const SETTINGS_KEY = 'xiangqi.settings.v1';
const GAME_KEY = 'xiangqi.game.v1';

const read = <T,>(key: string): T | null => {
  try {
    const text = localStorage.getItem(key);
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
};

const write = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or a full quota: the game still works, it just is not remembered.
  }
};

export const loadSettings = (): Settings => ({ ...DEFAULT_SETTINGS, ...(read<Partial<Settings>>(SETTINGS_KEY) ?? {}) });
export const saveSettings = (settings: Settings): void => write(SETTINGS_KEY, settings);

export const loadGame = (): SavedGame | null => {
  const saved = read<SavedGame>(GAME_KEY);
  if (!saved || !Array.isArray(saved.moves) || typeof saved.startFen !== 'string' || !saved.setup) return null;
  const setup = { ...DEFAULT_SETUP, ...saved.setup };
  if (setup.humanColor !== RED && setup.humanColor !== BLACK) setup.humanColor = RED;
  return { ...saved, setup, redo: Array.isArray(saved.redo) ? saved.redo : [] };
};
export const saveGame = (game: SavedGame): void => write(GAME_KEY, game);
