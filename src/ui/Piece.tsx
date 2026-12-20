import { memo } from 'react';
import { Color, PieceType } from '../engine/board';
import { CHINESE_PIECES } from '../engine/notation';
import { GLYPHS } from './glyphs';
import { PIECE_INK, WESTERN_ICONS } from './pieceArt';

export type PieceStyle = 'traditional' | 'western';


interface FaceProps {
  color: Color;
  type: PieceType;
  style: PieceStyle;
  /** Turn the face upside down, for the player sitting across the table. */
  rotated?: boolean;
}

/** The disc of a piece, drawn around (0, 0) with radius 45. */
export const PieceFace = memo(function PieceFace({ color, type, style, rotated }: FaceProps) {
  const ink = PIECE_INK[color];
  const symbol =
    style === 'traditional' ? (
      <path d={GLYPHS[CHINESE_PIECES[color][type]]} transform="scale(.58)" style={{ fill: ink }} />
    ) : (
      <path d={WESTERN_ICONS[type]} fillRule="evenodd" style={{ fill: ink }} />
    );
  return (
    <g>
      <circle cx="2" cy="5" r="45" fill="#000" opacity=".32" />
      <circle r="45" fill="url(#piece-body)" strokeWidth="3" style={{ stroke: 'var(--piece-edge)' }} />
      <circle r="37" fill="none" strokeWidth="3" style={{ stroke: ink }} />
      <g transform={rotated ? 'rotate(180)' : undefined}>{symbol}</g>
    </g>
  );
});

/** Gradients the pieces use; render once inside any SVG that shows pieces. */
export const PieceDefs = () => (
  <defs>
    <radialGradient id="piece-body" cx="40%" cy="35%" r="70%">
      <stop offset="0" style={{ stopColor: 'var(--piece-light)' }} />
      <stop offset=".7" style={{ stopColor: 'var(--piece-mid)' }} />
      <stop offset="1" style={{ stopColor: 'var(--piece-dark)' }} />
    </radialGradient>
  </defs>
);

interface MiniProps {
  piece: number;
  style: PieceStyle;
  size?: number;
  title?: string;
}

/** A small stand-alone piece, for captured-piece trays and the rules page. */
export const MiniPiece = ({ piece, style, size = 22, title }: MiniProps) => (
  <svg width={size} height={size} viewBox="-50 -50 104 104" role="img" aria-label={title}>
    {title && <title>{title}</title>}
    <PieceFace color={(piece >> 3) as Color} type={(piece & 7) as PieceType} style={style} />
  </svg>
);
