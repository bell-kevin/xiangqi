import { useEffect, useRef } from 'react';
import { BLACK, Color, RED } from '../engine/board';
import { MoveRecord } from '../engine/game';
import { playerLabel, sideName } from './labels';
import { MiniPiece, PieceStyle } from './Piece';
import { NotationStyle, Setup } from './settings';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
} from './icons';

interface PlayerBarProps {
  color: Color;
  setup: Setup;
  /** Enemy pieces this player has captured. */
  captured: number[];
  pieceStyle: PieceStyle;
  active: boolean;
  thinking: boolean;
  inCheck: boolean;
}

/** Most valuable first: chariot, cannon, horse, advisor, elephant, soldier. */
const CAPTURE_ORDER = [5, 6, 4, 2, 3, 7, 1];

/** Captured pieces as [piece, how many], one entry per kind, so the tray stays short on a phone. */
const groupCaptured = (pieces: number[]): [number, number][] => {
  const counts = new Map<number, number>();
  for (const piece of pieces) counts.set(piece, (counts.get(piece) ?? 0) + 1);
  return [...counts].sort((a, b) => CAPTURE_ORDER.indexOf(a[0] & 7) - CAPTURE_ORDER.indexOf(b[0] & 7));
};

export const PlayerBar = ({ color, setup, captured, pieceStyle, active, thinking, inCheck }: PlayerBarProps) => {
  const { name, detail } = playerLabel(color, setup);
  return (
    <div className={`player-bar ${active ? 'is-active' : ''}`} data-color={color === RED ? 'red' : 'black'}>
      <span className="player-dot" aria-hidden="true" />
      <div className="player-names">
        <span className="player-name">{name}</span>
        <span className="player-detail">
          {thinking ? (
            <span className="thinking">
              Thinking<span className="dots" aria-hidden="true" />
            </span>
          ) : inCheck ? (
            <span className="in-check">Check!</span>
          ) : (
            detail
          )}
        </span>
      </div>
      <div className="captured" role="group" aria-label={`${captured.length} pieces captured`}>
        {groupCaptured(captured).map(([piece, count]) => (
          <span key={piece} className="captured-group">
            <MiniPiece piece={piece} style={pieceStyle} size={22} />
            {count > 1 && <span className="captured-count">{count}</span>}
          </span>
        ))}
      </div>
    </div>
  );
};

interface MoveListProps {
  records: readonly MoveRecord[];
  notation: NotationStyle;
  viewPly: number | null;
  startsWithBlack: boolean;
  onView: (ply: number | null) => void;
  onStep: (delta: number) => void;
}

export const MoveList = ({ records, notation, viewPly, startsWithBlack, onView, onStep }: MoveListProps) => {
  const current = viewPly ?? records.length;
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector('.is-current');
    if (active && list) {
      const top = (active as HTMLElement).offsetTop - list.offsetTop;
      if (top < list.scrollTop || top > list.scrollTop + list.clientHeight - 32) list.scrollTop = top - 40;
    } else if (list && viewPly === null) {
      list.scrollTop = list.scrollHeight;
    }
  }, [current, records.length, viewPly]);

  // Pair the moves into numbered rows; a game set up with Black to move starts with a gap.
  const rows: { number: number; red?: { record: MoveRecord; ply: number }; black?: { record: MoveRecord; ply: number } }[] = [];
  records.forEach((record, index) => {
    const ply = index + 1;
    const slot = index + (startsWithBlack ? 1 : 0);
    const rowIndex = Math.floor(slot / 2);
    rows[rowIndex] ??= { number: rowIndex + 1 };
    if (record.color === RED) rows[rowIndex].red = { record, ply };
    else rows[rowIndex].black = { record, ply };
  });

  const cell = (entry: { record: MoveRecord; ply: number } | undefined, color: Color) => {
    if (!entry) return <span className="move-cell is-empty">{color === BLACK && rows.length ? '' : '…'}</span>;
    const text = notation === 'chinese' ? entry.record.text.chinese : entry.record.text.wxf;
    return (
      <button
        type="button"
        className={`move-cell ${entry.ply === current ? 'is-current' : ''} ${color === RED ? 'is-red' : 'is-black'}`}
        onClick={() => onView(entry.ply === records.length ? null : entry.ply)}
        aria-label={`Move ${Math.ceil((entry.ply + (startsWithBlack ? 1 : 0)) / 2)}, ${sideName(color)}: ${text}`}
      >
        {text}
        {entry.record.givesCheck && <span className="check-mark">+</span>}
      </button>
    );
  };

  return (
    <div className="move-list">
      <div className="move-list-head">
        <span>Moves</span>
        <div className="move-nav">
          <button type="button" className="icon-btn small" onClick={() => onView(0)} disabled={current === 0} aria-label="Go to the start">
            <ChevronsLeftIcon />
          </button>
          <button type="button" className="icon-btn small" onClick={() => onStep(-1)} disabled={current === 0} aria-label="Previous move">
            <ChevronLeftIcon />
          </button>
          <button
            type="button"
            className="icon-btn small"
            onClick={() => onStep(1)}
            disabled={current >= records.length}
            aria-label="Next move"
          >
            <ChevronRightIcon />
          </button>
          <button
            type="button"
            className="icon-btn small"
            onClick={() => onView(null)}
            disabled={current >= records.length}
            aria-label="Go to the latest move"
          >
            <ChevronsRightIcon />
          </button>
        </div>
      </div>
      {records.length === 0 ? (
        <p className="move-list-empty">No moves yet. Red moves first.</p>
      ) : (
        <ol className="move-rows" ref={listRef}>
          {rows.map((row) => (
            <li key={row.number} className="move-row">
              <span className="move-number">{row.number}.</span>
              {cell(row.red, RED)}
              {cell(row.black, BLACK)}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};
