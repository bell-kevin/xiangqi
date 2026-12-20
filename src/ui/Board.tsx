import { KeyboardEvent, PointerEvent, memo, useMemo, useRef, useState } from 'react';
import { BLACK, Color, KING, RED, SQUARES, colOf, colorOf, rowOf, square, typeOf } from '../engine/board';
import { describeSquare } from './labels';
import { GLYPHS } from './glyphs';
import { PieceDefs, PieceFace, PieceStyle } from './Piece';

export const CELL = 100;
/** Margins around the grid: room for the pieces on the edge lines, and above and below for the file numbers. */
export const PAD_X = 64;
export const PAD_Y = 92;
export const VIEW_W = PAD_X * 2 + CELL * 8;
export const VIEW_H = PAD_Y * 2 + CELL * 9;

export interface Arrow {
  from: number;
  to: number;
}

export interface BoardProps {
  board: Int8Array;
  ids: Int16Array;
  flipped: boolean;
  pieceStyle: PieceStyle;
  /** Face-to-face play: the top player's pieces are drawn upside down, for the player across the table. */
  faceToFace?: boolean;
  selected: number | null;
  /** Legal destinations of the selected piece. */
  targets: readonly number[];
  showTargets?: boolean;
  lastMove: Arrow | null;
  checkSquare: number | null;
  hint?: Arrow | null;
  /** Extra marks for the rules diagrams. */
  marks?: readonly number[];
  showCoordinates?: boolean;
  animate?: boolean;
  interactive: boolean;
  canPick?: (sq: number) => boolean;
  onSelect?: (sq: number | null) => void;
  onMove?: (from: number, to: number) => void;
  label: string;
  className?: string;
}

const RED_NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const MARK_POINTS: [number, number][] = [
  [2, 1], [2, 7], [7, 1], [7, 7],
  [3, 0], [3, 2], [3, 4], [3, 6], [3, 8],
  [6, 0], [6, 2], [6, 4], [6, 6], [6, 8],
];

/** The grid, palace, river and markings: they never change, so they are drawn once. */
const BoardBackground = memo(function BoardBackground({
  flipped,
  faceToFace,
  showCoordinates,
  pieceStyle,
}: {
  flipped: boolean;
  faceToFace: boolean;
  showCoordinates: boolean;
  pieceStyle: PieceStyle;
}) {
  const x = (c: number) => PAD_X + c * CELL;
  const y = (r: number) => PAD_Y + r * CELL;
  const lines: string[] = [];
  for (let r = 0; r < 10; r++) lines.push(`M${x(0)} ${y(r)}H${x(8)}`);
  lines.push(`M${x(0)} ${y(0)}V${y(9)}`, `M${x(8)} ${y(0)}V${y(9)}`);
  for (let c = 1; c < 8; c++) lines.push(`M${x(c)} ${y(0)}V${y(4)}`, `M${x(c)} ${y(5)}V${y(9)}`);
  lines.push(`M${x(3)} ${y(0)}L${x(5)} ${y(2)}M${x(5)} ${y(0)}L${x(3)} ${y(2)}`);
  lines.push(`M${x(3)} ${y(7)}L${x(5)} ${y(9)}M${x(5)} ${y(7)}L${x(3)} ${y(9)}`);

  const marks: string[] = [];
  const gap = 7;
  const arm = 16;
  for (const [r, c] of MARK_POINTS) {
    for (const dx of [-1, 1]) {
      if ((c === 0 && dx < 0) || (c === 8 && dx > 0)) continue;
      for (const dy of [-1, 1]) {
        const px = x(c) + dx * gap;
        const py = y(r) + dy * gap;
        marks.push(`M${px + dx * arm} ${py}H${px}V${py + dy * arm}`);
      }
    }
  }

  // Coordinates: the bottom row is numbered for the player sitting at the bottom
  // (9 to 1 from their left), the top row for the player at the top.
  const bottomColor: Color = flipped ? BLACK : RED;
  const topColor: Color = flipped ? RED : BLACK;
  const fileLabel = (color: Color, n: number) =>
    color === RED && pieceStyle === 'traditional' ? RED_NUMERALS[n - 1] : String(n);

  const riverY = y(4.5);
  const river = (chars: string, cx: number, rotate: boolean) => (
    <g transform={`translate(${cx} ${riverY})${rotate ? ' rotate(180)' : ''}`} className="board-river">
      {[...chars].map((ch, i) => (
        <path key={ch} d={GLYPHS[ch]} transform={`translate(${(i - 0.5) * 120} 0) scale(.62)`} />
      ))}
    </g>
  );

  return (
    <g>
      <rect x="4" y="4" width={VIEW_W - 8} height={VIEW_H - 8} rx="28" className="board-wood" fill="url(#board-wood)" />
      <rect x="4" y="4" width={VIEW_W - 8} height={VIEW_H - 8} rx="28" fill="url(#board-grain)" opacity=".5" />
      <rect x="4" y="4" width={VIEW_W - 8} height={VIEW_H - 8} rx="28" fill="url(#board-vignette)" />
      <rect
        x={x(0) - 14}
        y={y(0) - 14}
        width={CELL * 8 + 28}
        height={CELL * 9 + 28}
        fill="none"
        strokeWidth="5"
        className="board-line"
      />
      <path d={lines.join('')} fill="none" strokeWidth="2.6" strokeLinecap="square" className="board-line" />
      <path d={marks.join('')} fill="none" strokeWidth="2.4" className="board-line" />
      {river('楚河', x(2), false)}
      {river('漢界', x(6), faceToFace)}
      {showCoordinates && (
        <g className="board-coords" fontSize="26" textAnchor="middle" dominantBaseline="middle">
          {Array.from({ length: 9 }, (_, c) => (
            <text key={`b${c}`} x={x(c)} y={VIEW_H - 26}>
              {fileLabel(bottomColor, 9 - c)}
            </text>
          ))}
          {Array.from({ length: 9 }, (_, c) => (
            <text
              key={`t${c}`}
              x={x(c)}
              y={28}
              transform={faceToFace ? `rotate(180 ${x(c)} 28)` : undefined}
            >
              {fileLabel(topColor, c + 1)}
            </text>
          ))}
        </g>
      )}
    </g>
  );
});

export const Board = memo(function Board(props: BoardProps) {
  const {
    board,
    ids,
    flipped,
    pieceStyle,
    faceToFace = false,
    selected,
    targets,
    showTargets = true,
    lastMove,
    checkSquare,
    hint,
    marks,
    showCoordinates = true,
    animate = true,
    interactive,
    canPick = () => false,
    onSelect,
    onMove,
    label,
    className,
  } = props;
  const svgRef = useRef<SVGSVGElement>(null);
  const press = useRef<{ sq: number; x: number; y: number; wasSelected: boolean; pointer: number } | null>(null);
  const [drag, setDrag] = useState<{ sq: number; x: number; y: number } | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);

  const displayRow = (sq: number) => (flipped ? 9 - rowOf(sq) : rowOf(sq));
  const displayCol = (sq: number) => (flipped ? 8 - colOf(sq) : colOf(sq));
  const px = (sq: number) => PAD_X + displayCol(sq) * CELL;
  const py = (sq: number) => PAD_Y + displayRow(sq) * CELL;

  const toBoardPoint = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    const matrix = svg?.getScreenCTM();
    if (!svg || !matrix) return null;
    const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: point.y };
  };

  const nearestSquare = (x: number, y: number): number | null => {
    const c = Math.round((x - PAD_X) / CELL);
    const r = Math.round((y - PAD_Y) / CELL);
    if (c < 0 || c > 8 || r < 0 || r > 9) return null;
    if (Math.hypot(x - (PAD_X + c * CELL), y - (PAD_Y + r * CELL)) > CELL * 0.62) return null;
    return flipped ? square(9 - r, 8 - c) : square(r, c);
  };

  const targetSet = useMemo(() => new Set(targets), [targets]);

  const click = (sq: number | null, wasSelected = false) => {
    if (!interactive) return;
    if (sq !== null && selected !== null && targetSet.has(sq)) {
      onMove?.(selected, sq);
      return;
    }
    if (sq !== null && canPick(sq)) {
      onSelect?.(wasSelected ? null : sq);
      return;
    }
    onSelect?.(null);
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (!interactive || (event.pointerType === 'mouse' && event.button !== 0)) return;
    setCursor(null);
    const point = toBoardPoint(event.clientX, event.clientY);
    if (!point) return;
    const sq = nearestSquare(point.x, point.y);
    if (sq === null) {
      onSelect?.(null);
      return;
    }
    const isTarget = selected !== null && targetSet.has(sq);
    if (!isTarget && canPick(sq)) {
      const wasSelected = selected === sq;
      if (!wasSelected) onSelect?.(sq);
      press.current = { sq, x: point.x, y: point.y, wasSelected, pointer: event.pointerId };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    press.current = { sq, x: point.x, y: point.y, wasSelected: false, pointer: event.pointerId };
  };

  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const current = press.current;
    if (!current || current.pointer !== event.pointerId || !canPick(current.sq)) return;
    const point = toBoardPoint(event.clientX, event.clientY);
    if (!point) return;
    if (drag || Math.hypot(point.x - current.x, point.y - current.y) > 14) {
      setDrag({ sq: current.sq, x: point.x, y: point.y });
    }
  };

  const onPointerUp = (event: PointerEvent<SVGSVGElement>) => {
    const current = press.current;
    press.current = null;
    if (!current || current.pointer !== event.pointerId) return;
    const point = toBoardPoint(event.clientX, event.clientY);
    if (drag) {
      setDrag(null);
      const sq = point ? nearestSquare(point.x, point.y) : null;
      if (sq !== null && sq !== current.sq && targetSet.has(sq)) onMove?.(current.sq, sq);
      return;
    }
    if (canPick(current.sq) && selected === current.sq && !current.wasSelected) return; // just picked up
    click(current.sq, current.wasSelected);
  };

  const onPointerCancel = () => {
    press.current = null;
    setDrag(null);
  };

  const onKeyDown = (event: KeyboardEvent<SVGSVGElement>) => {
    if (!interactive) return;
    const start = cursor ?? selected ?? (flipped ? square(0, 4) : square(9, 4));
    let r = displayRow(start);
    let c = displayCol(start);
    switch (event.key) {
      case 'ArrowUp':
        r = Math.max(0, r - 1);
        break;
      case 'ArrowDown':
        r = Math.min(9, r + 1);
        break;
      case 'ArrowLeft':
        c = Math.max(0, c - 1);
        break;
      case 'ArrowRight':
        c = Math.min(8, c + 1);
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (cursor !== null) click(cursor, selected === cursor);
        else setCursor(start);
        return;
      case 'Escape':
        onSelect?.(null);
        return;
      default:
        return;
    }
    event.preventDefault();
    setCursor(flipped ? square(9 - r, 8 - c) : square(r, c));
  };

  const pieces: { sq: number; piece: number; id: number }[] = [];
  for (let sq = 0; sq < SQUARES; sq++) if (board[sq]) pieces.push({ sq, piece: board[sq], id: ids[sq] });
  // The piece being dragged is drawn last so it passes over the others.
  if (drag) pieces.sort((a, b) => Number(a.sq === drag.sq) - Number(b.sq === drag.sq));
  const topColor: Color = flipped ? RED : BLACK;

  const bracket = (sq: number, size: number, cls: string) => {
    const cx = px(sq);
    const cy = py(sq);
    const a = 15;
    const d = [-1, 1]
      .flatMap((dx) => [-1, 1].map((dy) => [dx, dy]))
      .map(([dx, dy]) => {
        const x0 = cx + dx * size;
        const y0 = cy + dy * size;
        return `M${x0 - dx * a} ${y0}H${x0}V${y0 - dy * a}`;
      })
      .join('');
    return <path d={d} className={cls} fill="none" strokeWidth="5" strokeLinecap="round" />;
  };

  const arrowPath = (arrow: Arrow) => {
    const x1 = px(arrow.from);
    const y1 = py(arrow.from);
    const x2 = px(arrow.to);
    const y2 = py(arrow.to);
    const length = Math.hypot(x2 - x1, y2 - y1);
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    const end = { x: x2 - ux * 34, y: y2 - uy * 34 };
    return `M${x1 + ux * 30} ${y1 + uy * 30}L${end.x} ${end.y}`;
  };

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className={`board-svg ${interactive ? 'is-interactive' : ''} ${className ?? ''}`}
      role="application"
      aria-label={label}
      tabIndex={interactive ? 0 : -1}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onKeyDown={onKeyDown}
      onBlur={() => setCursor(null)}
    >
      <PieceDefs />
      <defs>
        <linearGradient id="board-wood" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--board-light)' }} />
          <stop offset="1" style={{ stopColor: 'var(--board-dark)' }} />
        </linearGradient>
        <pattern id="board-grain" width="240" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(-4)">
          <path d="M0 4 C60 1 120 8 240 4 M0 12 C80 15 160 9 240 13" fill="none" strokeWidth="1.4" style={{ stroke: 'var(--board-grain)' }} />
        </pattern>
        <radialGradient id="board-vignette" cx="50%" cy="50%" r="75%">
          <stop offset=".6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity=".22" />
        </radialGradient>
        <marker id="hint-head" viewBox="0 0 10 10" refX="3" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto">
          <path d="M0 0L10 5L0 10z" style={{ fill: 'var(--hint)' }} />
        </marker>
      </defs>

      <BoardBackground flipped={flipped} faceToFace={faceToFace} showCoordinates={showCoordinates} pieceStyle={pieceStyle} />

      {lastMove && (
        <g>
          <circle cx={px(lastMove.from)} cy={py(lastMove.from)} r="16" className="mark-last-from" />
          {bracket(lastMove.to, 50, 'mark-last-to')}
        </g>
      )}
      {marks?.map((sq) => (
        <circle key={`m${sq}`} cx={px(sq)} cy={py(sq)} r="54" className="mark-diagram" />
      ))}
      {selected !== null && <circle cx={px(selected)} cy={py(selected)} r="54" className="mark-selected" />}

      <g>
        {pieces.map(({ sq, piece, id }) => {
          const dragging = drag?.sq === sq;
          const lifted = sq === selected && !dragging;
          const x = dragging ? drag.x : px(sq);
          const y = dragging ? drag.y : py(sq);
          const color = colorOf(piece);
          return (
            <g
              key={id >= 0 ? id : `sq${sq}`}
              className={`piece ${animate && !dragging ? 'piece-animate' : ''} ${dragging ? 'piece-dragging' : ''} ${
                interactive && canPick(sq) ? 'piece-pickable' : ''
              }`}
              style={{ transform: `translate(${x}px, ${y}px)${lifted ? ' scale(1.07)' : ''}${dragging ? ' scale(1.16)' : ''}` }}
            >
              <PieceFace
                color={color}
                type={typeOf(piece)}
                style={pieceStyle}
                rotated={faceToFace && color === topColor}
              />
            </g>
          );
        })}
      </g>

      {checkSquare !== null && board[checkSquare] && typeOf(board[checkSquare]) === KING && (
        <circle cx={px(checkSquare)} cy={py(checkSquare)} r="50" className="mark-check" />
      )}

      {showTargets &&
        targets.map((sq) =>
          board[sq] ? (
            <circle key={`t${sq}`} cx={px(sq)} cy={py(sq)} r="49" className="mark-capture" />
          ) : (
            <circle key={`t${sq}`} cx={px(sq)} cy={py(sq)} r="14" className="mark-target" />
          ),
        )}

      {hint && <path d={arrowPath(hint)} className="mark-hint" markerEnd="url(#hint-head)" />}

      {cursor !== null && (
        <rect
          x={px(cursor) - 50}
          y={py(cursor) - 50}
          width="100"
          height="100"
          rx="14"
          className="mark-cursor"
          aria-hidden="true"
        />
      )}
      {cursor !== null && (
        <text x="0" y="0" className="sr-only" aria-live="polite">
          {describeSquare(board, cursor)}
        </text>
      )}
    </svg>
  );
});
