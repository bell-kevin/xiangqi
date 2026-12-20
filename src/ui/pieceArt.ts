import { BLACK, Color, PieceType, RED } from '../engine/board';

/**
 * Pictograms for the western style, drawn in a 100-unit box centred on (0, 0):
 * a crown for the general, a shield for the advisor, an elephant, a knight's
 * head for the horse, a castle tower for the chariot (it moves like a rook),
 * a cannon on its wheel, and a pawn for the soldier.
 */
export const WESTERN_ICONS: Record<PieceType, string> = {
  1: 'M-28 12 L-32 -18 L-15 -3 L0 -26 L15 -3 L32 -18 L28 12 Z M-28 16 H28 V25 H-28 Z',
  2: 'M0 -28 C10 -22 20 -21 26 -21 C26 4 16 20 0 28 C-16 20 -26 4 -26 -21 C-20 -21 -10 -22 0 -28 Z',
  3: 'M26 22 L26 4 C26 -12 14 -20 0 -20 C-6 -20 -10 -18 -14 -16 C-20 -22 -30 -18 -30 -8 C-30 0 -26 4 -24 6 L-24 18 C-24 22 -28 24 -32 22 L-32 26 C-24 30 -18 26 -18 18 L-18 8 C-14 10 -10 10 -8 8 L-8 22 L0 22 L0 10 L14 10 L14 22 Z',
  4: 'M-22 26 L22 26 L22 20 C22 2 14 -10 6 -16 L8 -26 L-2 -20 L-6 -26 L-10 -16 C-22 -10 -30 0 -28 8 L-20 12 L-10 2 C-12 12 -18 18 -22 26 Z',
  5: 'M-22 26 H22 V18 H16 V-6 H22 V-24 H13 V-16 H5 V-24 H-5 V-16 H-13 V-24 H-22 V-6 H-16 V18 H-22 Z',
  6: 'M-29 5 L15 -25 L26 -9 L-19 19 Z M-6 15 m-13 0 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0 Z M-6 15 m-4.5 0 a4.5 4.5 0 1 1 9 0 a4.5 4.5 0 1 1 -9 0 Z',
  7: 'M0 -27 a10 10 0 1 0 0.01 0 Z M-12 -7 H12 V-1 H-12 Z M-7 -1 C-7 8 -13 15 -18 20 L-19 26 L19 26 L18 20 C13 15 7 8 7 -1 Z',
};

export const PIECE_INK: Record<Color, string> = { [RED]: 'var(--ink-red)', [BLACK]: 'var(--ink-black)' };
