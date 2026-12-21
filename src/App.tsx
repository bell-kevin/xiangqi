import { useEffect, useState } from 'react';
import { BLACK, Color, RED } from './engine/board';
import { Board } from './ui/Board';
import { ConfirmDialog, GameOverDialog, NewGameDialog, SettingsDialog } from './ui/Dialogs';
import {
  BookIcon,
  BulbIcon,
  FlagIcon,
  FlipIcon,
  GearIcon,
  HandshakeIcon,
  PlusIcon,
  RedoIcon,
  UndoIcon,
} from './ui/icons';
import { sideName } from './ui/labels';
import { MoveList, PlayerBar } from './ui/Panels';
import { GLYPHS } from './ui/glyphs';
import { PieceDefs } from './ui/Piece';
import { RulesDialog } from './ui/RulesDialog';
import { resultReason, resultTitle } from './ui/controller';
import { useXiangqi } from './ui/useXiangqi';

type Dialog = 'new' | 'settings' | 'rules' | 'resign' | 'draw' | 'over' | null;

export default function App() {
  const x = useXiangqi();
  const { game, shown, setup, settings, ctl } = x;
  const [dialog, setDialog] = useState<Dialog>(null);

  // Show the result once each time a game ends.
  const [seenEnded, setSeenEnded] = useState(x.endedCount);
  if (x.endedCount !== seenEnded) {
    setSeenEnded(x.endedCount);
    setDialog('over');
  }

  useEffect(() => {
    document.documentElement.dataset.theme = settings.boardTheme;
  }, [settings.boardTheme]);

  // Keyboard shortcuts, when no dialog is open and focus is not in a form field.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (dialog || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement;
      if (target.closest('input, select, textarea')) return;
      // The focused board uses the arrow keys itself.
      if (target.closest('[role="application"]') && event.key.startsWith('Arrow')) return;
      switch (event.key.toLowerCase()) {
        case 'n':
          setDialog('new');
          break;
        case 'u':
          if (x.canUndo) ctl.undo();
          break;
        case 'r':
          if (x.canRedo) ctl.redo();
          break;
        case 'h':
          if (x.interactive) ctl.requestHint();
          break;
        case 'f':
          ctl.flip();
          break;
        case 'arrowleft':
          ctl.step(-1);
          break;
        case 'arrowright':
          ctl.step(1);
          break;
        default:
          return;
      }
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialog, ctl, x.canUndo, x.canRedo, x.interactive]);

  const bottom: Color = x.flipped ? BLACK : RED;
  const top: Color = x.flipped ? RED : BLACK;
  const captured = shown.capturedPieces();
  // The pieces a player has taken are the other side's losses.
  const takenBy = (color: Color) => (color === RED ? captured[BLACK] : captured[RED]);

  const last = shown.lastRecord;
  const checkSquare = shown.inCheck() ? shown.pos.kingSq[shown.side] : null;
  const reviewing = x.viewPly !== null;
  const faceToFace = setup.mode === 'local' && setup.orientation === 'face-to-face';

  let status: string;
  if (reviewing) status = `Reviewing move ${x.viewPly} of ${game.ply}. ${sideName(shown.side)} to move${shown.inCheck() ? ' and in check!' : '.'}`;
  else if (game.result) status = `${resultTitle(game.result, setup)}. ${resultReason(game.result, setup)}`;
  else if (x.thinking) status = 'The computer is thinking…';
  else if (setup.mode === 'ai' && game.side !== setup.humanColor) status = 'The computer is about to move.';
  else if (setup.mode === 'ai') status = game.inCheck() ? 'You are in check! Protect your general.' : 'Your move.';
  else status = `${sideName(game.side)} to move${game.inCheck() ? ' and in check!' : '.'}`;

  const boardLabel = `Xiangqi board. ${status}`;

  return (
    <div className="app">
      <svg width="0" height="0" className="defs-holder" aria-hidden="true">
        <PieceDefs />
      </svg>

      <header className="topbar">
        <h1 className="brand" aria-label="Xiangqi, Chinese chess">
          <svg className="brand-mark" viewBox="-50 -50 104 104" aria-hidden="true">
            <circle cx="2" cy="5" r="45" fill="#000" opacity=".32" />
            <circle r="45" fill="url(#piece-body)" strokeWidth="3" style={{ stroke: 'var(--piece-edge)' }} />
            <circle r="37" fill="none" strokeWidth="3" style={{ stroke: 'var(--ink-red)' }} />
            <path d={GLYPHS['象']} transform="scale(.58)" style={{ fill: 'var(--ink-red)' }} />
          </svg>
          <span className="brand-text">
            Xiangqi <span className="brand-sub">Chinese chess</span>
          </span>
        </h1>
        <nav className="topbar-actions" aria-label="Game menu">
          <button type="button" className="btn primary compact" onClick={() => setDialog('new')} aria-label="New game">
            <PlusIcon />
            <span className="label-md">New game</span>
          </button>
          <button type="button" className="icon-btn" onClick={() => setDialog('rules')} aria-label="Rules and help">
            <BookIcon />
          </button>
          <button type="button" className="icon-btn" onClick={() => setDialog('settings')} aria-label="Settings">
            <GearIcon />
          </button>
        </nav>
      </header>

      <main className="layout">
        <section className="board-column" aria-label="Game board">
          <PlayerBar
            color={top}
            setup={setup}
            captured={takenBy(top)}
            pieceStyle={settings.pieceStyle}
            active={!shown.result && shown.side === top}
            thinking={!reviewing && x.thinking && shown.side === top}
            inCheck={!shown.result && shown.side === top && shown.inCheck()}
          />
          <div className={`board-frame ${faceToFace ? 'is-face-to-face' : ''}`}>
            <Board
              board={shown.pos.board}
              ids={shown.ids}
              flipped={x.flipped}
              pieceStyle={settings.pieceStyle}
              faceToFace={faceToFace}
              selected={reviewing ? null : x.selected}
              targets={x.targets}
              showTargets={settings.showTargets}
              lastMove={settings.showLastMove && last ? { from: last.move & 127, to: last.move >> 7 } : null}
              checkSquare={checkSquare}
              hint={x.hint && !reviewing ? { from: x.hint.from, to: x.hint.to } : null}
              showCoordinates={settings.showCoordinates}
              animate={settings.animate}
              interactive={x.interactive}
              canPick={ctl.canPick}
              onSelect={ctl.select}
              onMove={ctl.move}
              label={boardLabel}
            />
            {reviewing && (
              <button type="button" className="review-banner" onClick={() => ctl.viewAt(null)}>
                Viewing move {x.viewPly} of {game.ply}. Tap to return to the game.
              </button>
            )}
          </div>
          <PlayerBar
            color={bottom}
            setup={setup}
            captured={takenBy(bottom)}
            pieceStyle={settings.pieceStyle}
            active={!shown.result && shown.side === bottom}
            thinking={!reviewing && x.thinking && shown.side === bottom}
            inCheck={!shown.result && shown.side === bottom && shown.inCheck()}
          />
        </section>

        <aside className="side-panel" aria-label="Game controls">
          <div className={`status-card ${game.result ? 'is-over' : ''}`} aria-live="polite">
            <p className="status-text">{status}</p>
            {x.hint && !reviewing && <p className="hint-text">Hint: {x.hint.text}</p>}
            {game.result && (
              <button type="button" className="btn primary compact" onClick={() => setDialog('new')}>
                Play again
              </button>
            )}
          </div>

          <div className="controls" role="toolbar" aria-label="Moves">
            <button type="button" className="control" onClick={ctl.undo} disabled={!x.canUndo}>
              <UndoIcon />
              <span>Undo</span>
            </button>
            <button type="button" className="control" onClick={ctl.redo} disabled={!x.canRedo}>
              <RedoIcon />
              <span>Redo</span>
            </button>
            <button
              type="button"
              className="control"
              onClick={ctl.requestHint}
              disabled={!x.interactive || x.hinting}
            >
              <BulbIcon />
              <span>{x.hinting ? 'Thinking' : 'Hint'}</span>
            </button>
            <button type="button" className="control" onClick={ctl.flip}>
              <FlipIcon />
              <span>Flip</span>
            </button>
            {setup.mode === 'local' ? (
              <button type="button" className="control" onClick={() => setDialog('draw')} disabled={!!game.result}>
                <HandshakeIcon />
                <span>Draw</span>
              </button>
            ) : null}
            <button type="button" className="control" onClick={() => setDialog('resign')} disabled={!!game.result}>
              <FlagIcon />
              <span>Resign</span>
            </button>
          </div>

          <MoveList
            records={game.records}
            notation={settings.notation}
            viewPly={x.viewPly}
            startsWithBlack={game.startFen.split(' ')[1] === 'b'}
            onView={ctl.viewAt}
            onStep={ctl.step}
          />
        </aside>
      </main>

      <p className="sr-only" aria-live="assertive">
        {x.announcement}
      </p>

      {dialog === 'new' && (
        <NewGameDialog
          initial={setup}
          onClose={() => setDialog(null)}
          onStart={(next) => {
            ctl.newGame(next);
            setDialog(null);
          }}
        />
      )}
      {dialog === 'settings' && (
        <SettingsDialog settings={settings} onChange={ctl.setSettings} onClose={() => setDialog(null)} />
      )}
      {dialog === 'rules' && <RulesDialog pieceStyle={settings.pieceStyle} onClose={() => setDialog(null)} />}
      {dialog === 'resign' && (
        <ConfirmDialog
          title="Resign this game?"
          message={
            setup.mode === 'ai'
              ? 'The computer wins this game. You can still review the moves afterwards.'
              : `${sideName(game.side)} resigns and ${sideName((game.side ^ 1) as Color)} wins.`
          }
          confirm="Resign"
          danger
          onConfirm={ctl.resign}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'draw' && (
        <ConfirmDialog
          title="Agree to a draw?"
          message="Both players agree to end the game as a draw."
          confirm="Agree to a draw"
          onConfirm={ctl.agreeDraw}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'over' && game.result && (
        <GameOverDialog
          result={game.result}
          setup={setup}
          onClose={() => setDialog(null)}
          onReview={() => {
            setDialog(null);
            ctl.viewAt(0);
          }}
          onNewGame={() => setDialog('new')}
        />
      )}
    </div>
  );
}
