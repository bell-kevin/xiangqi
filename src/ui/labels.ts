import { Color, PieceType, RED, TYPE_NAMES, colorOf, typeOf } from '../engine/board';
import { levelById } from '../engine/bot';
import { squareName } from '../engine/notation';
import type { Setup } from './settings';

export const sideName = (color: Color) => (color === RED ? 'Red' : 'Black');

export const playerLabel = (color: Color, setup: Setup): { name: string; detail: string } => {
  if (setup.mode === 'local') return { name: sideName(color), detail: color === RED ? 'moves first' : 'moves second' };
  if (color === setup.humanColor) return { name: 'You', detail: `playing ${sideName(color)}` };
  return { name: 'Computer', detail: `${levelById(setup.level).name} · ${sideName(color)}` };
};

/** Spoken description of a point, for screen readers. */
export const describeSquare = (board: Int8Array, sq: number): string => {
  const piece = board[sq];
  const name = squareName(sq);
  if (!piece) return `empty point ${name}`;
  return `${sideName(colorOf(piece))} ${TYPE_NAMES[typeOf(piece) as PieceType].toLowerCase()} on ${name}`;
};
