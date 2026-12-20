import { ReactNode, useEffect, useId, useRef, useState } from 'react';
import { BLACK, Color, RED } from '../engine/board';
import { LEVELS } from '../engine/bot';
import { GameResult } from '../engine/game';
import { CloseIcon, CpuIcon, UsersIcon } from './icons';
import { BoardTheme, Mode, NotationStyle, Orientation, Settings, Setup } from './settings';
import { resultReason, resultTitle } from './controller';
import { MiniPiece } from './Piece';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}

/** A dialog over the game. Escape or the backdrop closes it; focus returns to where it was. */
export const Modal = ({ title, onClose, children, footer, wide }: ModalProps) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab' && panelRef.current) {
        // Keep keyboard focus inside the dialog.
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input, select, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className={`modal ${wide ? 'is-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={panelRef}
        tabIndex={-1}
      >
        <header className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>
  );
};

interface ChoiceProps<T extends string | number> {
  label: string;
  value: T;
  options: { value: T; label: ReactNode; hint?: string }[];
  onChange: (value: T) => void;
  columns?: number;
}

/** A row of mutually exclusive buttons (a radio group that is easy to hit on a phone). */
export function Choice<T extends string | number>({ label, value, options, onChange, columns }: ChoiceProps<T>) {
  const id = useId();
  return (
    <fieldset className="choice">
      <legend id={id}>{label}</legend>
      <div className="choice-options" style={columns ? { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` } : undefined}>
        {options.map((option) => (
          <label key={String(option.value)} className={`choice-option ${option.value === value ? 'is-checked' : ''}`}>
            <input
              type="radio"
              name={id}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <span className="choice-label">{option.label}</span>
            {option.hint && <span className="choice-hint">{option.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const Toggle = ({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) => (
  <label className="toggle">
    <span>
      <span className="toggle-label">{label}</span>
      {hint && <span className="toggle-hint">{hint}</span>}
    </span>
    <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    <span className="toggle-track" aria-hidden="true" />
  </label>
);

export const NewGameDialog = ({
  initial,
  onStart,
  onClose,
}: {
  initial: Setup;
  onStart: (setup: Setup) => void;
  onClose: () => void;
}) => {
  const [mode, setMode] = useState<Mode>(initial.mode);
  const [color, setColor] = useState<Color | 'random'>(initial.humanColor);
  const [level, setLevel] = useState(initial.level);
  const [orientation, setOrientation] = useState<Orientation>(initial.orientation);

  const start = () => {
    const humanColor: Color = color === 'random' ? (Math.random() < 0.5 ? RED : BLACK) : color;
    onStart({ mode, humanColor, level, orientation });
  };

  return (
    <Modal
      title="New game"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" onClick={start}>
            Start game
          </button>
        </>
      }
    >
      <Choice<Mode>
        label="Opponent"
        value={mode}
        onChange={setMode}
        options={[
          {
            value: 'ai',
            label: (
              <span className="choice-with-icon">
                <CpuIcon /> Computer
              </span>
            ),
          },
          {
            value: 'local',
            label: (
              <span className="choice-with-icon">
                <UsersIcon /> Two players
              </span>
            ),
          },
        ]}
      />
      {mode === 'ai' ? (
        <>
          <Choice<Color | 'random'>
            label="You play"
            value={color}
            onChange={setColor}
            columns={3}
            options={[
              { value: RED, label: <span className="choice-with-icon"><MiniPiece piece={(RED << 3) | 1} style="traditional" size={22} /> Red</span>, hint: 'moves first' },
              { value: BLACK, label: <span className="choice-with-icon"><MiniPiece piece={(BLACK << 3) | 1} style="traditional" size={22} /> Black</span>, hint: 'moves second' },
              { value: 'random', label: 'Random' },
            ]}
          />
          <Choice<number>
            label="Difficulty"
            value={level}
            onChange={setLevel}
            columns={2}
            options={LEVELS.map((l) => ({ value: l.id, label: `${l.id}. ${l.name}`, hint: l.blurb }))}
          />
        </>
      ) : (
        <Choice<Orientation>
          label="Board"
          value={orientation}
          onChange={setOrientation}
          columns={1}
          options={[
            { value: 'fixed', label: 'Red at the bottom', hint: 'One screen you both look at.' },
            { value: 'flip-each-turn', label: 'Turn to the player to move', hint: 'Pass the phone back and forth.' },
            { value: 'face-to-face', label: 'Face to face', hint: 'A tablet flat on the table: the far side’s pieces face them.' },
          ]}
        />
      )}
    </Modal>
  );
};

export const SettingsDialog = ({
  settings,
  onChange,
  onClose,
}: {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onClose: () => void;
}) => (
  <Modal title="Settings" onClose={onClose}>
    <Choice
      label="Pieces"
      value={settings.pieceStyle}
      onChange={(pieceStyle) => onChange({ pieceStyle })}
      options={[
        {
          value: 'traditional',
          label: (
            <span className="choice-with-icon">
              <MiniPiece piece={(RED << 3) | 5} style="traditional" size={26} />
              <MiniPiece piece={(BLACK << 3) | 4} style="traditional" size={26} /> Chinese
            </span>
          ),
        },
        {
          value: 'western',
          label: (
            <span className="choice-with-icon">
              <MiniPiece piece={(RED << 3) | 5} style="western" size={26} />
              <MiniPiece piece={(BLACK << 3) | 4} style="western" size={26} /> Western
            </span>
          ),
        },
      ]}
    />
    <Choice<BoardTheme>
      label="Board"
      value={settings.boardTheme}
      onChange={(boardTheme) => onChange({ boardTheme })}
      columns={3}
      options={[
        { value: 'wood', label: <span className="swatch swatch-wood">Wood</span> },
        { value: 'jade', label: <span className="swatch swatch-jade">Jade</span> },
        { value: 'night', label: <span className="swatch swatch-night">Night</span> },
      ]}
    />
    <Choice<NotationStyle>
      label="Move notation"
      value={settings.notation}
      onChange={(notation) => onChange({ notation })}
      options={[
        { value: 'wxf', label: 'WXF', hint: 'C2=5, H8+7' },
        { value: 'chinese', label: '中文', hint: '炮二平五' },
      ]}
    />
    <div className="toggles">
      <Toggle label="Show legal moves" checked={settings.showTargets} onChange={(showTargets) => onChange({ showTargets })} />
      <Toggle label="Mark the last move" checked={settings.showLastMove} onChange={(showLastMove) => onChange({ showLastMove })} />
      <Toggle label="File numbers" checked={settings.showCoordinates} onChange={(showCoordinates) => onChange({ showCoordinates })} />
      <Toggle label="Animate moves" checked={settings.animate} onChange={(animate) => onChange({ animate })} />
      <Toggle label="Sound" checked={settings.sound} onChange={(sound) => onChange({ sound })} />
    </div>
  </Modal>
);

export const GameOverDialog = ({
  result,
  setup,
  onNewGame,
  onReview,
  onClose,
}: {
  result: GameResult;
  setup: Setup;
  onNewGame: () => void;
  onReview: () => void;
  onClose: () => void;
}) => {
  const won = setup.mode === 'ai' && result.winner === setup.humanColor;
  return (
    <Modal
      title="Game over"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn ghost" onClick={onReview}>
            Review moves
          </button>
          <button type="button" className="btn primary" onClick={onNewGame}>
            New game
          </button>
        </>
      }
    >
      <div className={`result ${won ? 'is-win' : ''}`}>
        {result.winner !== null && (
          <MiniPiece piece={(result.winner << 3) | 1} style="traditional" size={64} />
        )}
        <p className="result-title">{resultTitle(result, setup)}</p>
        <p className="result-reason">{resultReason(result, setup)}</p>
      </div>
    </Modal>
  );
};

export const ConfirmDialog = ({
  title,
  message,
  confirm,
  danger,
  onConfirm,
  onClose,
}: {
  title: string;
  message: string;
  confirm: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) => (
  <Modal
    title={title}
    onClose={onClose}
    footer={
      <>
        <button type="button" className="btn ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={`btn ${danger ? 'danger' : 'primary'}`}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirm}
        </button>
      </>
    }
  >
    <p>{message}</p>
  </Modal>
);
