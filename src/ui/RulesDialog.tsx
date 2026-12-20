import { useMemo, useState } from 'react';
import { BLACK, Color, RED, moveFrom, moveTo } from '../engine/board';
import { Position } from '../engine/position';
import { Board } from './Board';
import { Modal } from './Dialogs';
import { MiniPiece, PieceStyle } from './Piece';

interface DiagramProps {
  fen: string;
  /** The pieces whose moves are shown. */
  from: number[];
  color?: Color;
  marks?: number[];
  pieceStyle: PieceStyle;
  caption: string;
}

/** A small, static board showing where a piece may go. */
const Diagram = ({ fen, from, color = RED, marks, pieceStyle, caption }: DiagramProps) => {
  const pos = useMemo(() => Position.fromFen(fen), [fen]);
  const targets = useMemo(
    () => pos.legalMoves(color).filter((m) => from.includes(moveFrom(m))).map(moveTo),
    [pos, from, color],
  );
  const ids = useMemo(() => {
    const ids = new Int16Array(90).fill(-1);
    pos.board.forEach((piece, sq) => {
      if (piece) ids[sq] = sq;
    });
    return ids;
  }, [pos]);
  return (
    <figure className="diagram">
      <Board
        board={pos.board}
        ids={ids}
        flipped={false}
        pieceStyle={pieceStyle}
        selected={from.length === 1 ? from[0] : null}
        targets={targets}
        lastMove={null}
        checkSquare={null}
        marks={marks}
        showCoordinates={false}
        animate={false}
        interactive={false}
        label={caption}
      />
      <figcaption>{caption}</figcaption>
    </figure>
  );
};

const sq = (row: number, col: number) => row * 9 + col;

type Tab = 'basics' | 'pieces' | 'special' | 'notation';

export const RulesDialog = ({ pieceStyle, onClose }: { pieceStyle: PieceStyle; onClose: () => void }) => {
  const [tab, setTab] = useState<Tab>('basics');
  const piece = (color: Color, type: number) => <MiniPiece piece={(color << 3) | type} style={pieceStyle} size={30} />;
  const pair = (type: number) => (
    <span className="piece-pair">
      {piece(RED, type)}
      {piece(BLACK, type)}
    </span>
  );

  return (
    <Modal title="How to play xiangqi" onClose={onClose} wide>
      <div className="tabs" role="tablist">
        {(
          [
            ['basics', 'Basics'],
            ['pieces', 'Pieces'],
            ['special', 'Special rules'],
            ['notation', 'Notation & controls'],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`tab ${tab === id ? 'is-active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'basics' && (
        <div className="rules">
          <p>
            Xiangqi (象棋, Chinese chess) is played by two sides, <strong className="red-text">Red</strong> and{' '}
            <strong>Black</strong>. Red moves first, then the players take turns, one move each.
          </p>
          <h3>Win by trapping the general</h3>
          <p>
            Attacking the enemy general is <em>check</em>. A player in check must get out of it at once. If the side to
            move has no legal move, it loses: that is <em>checkmate</em> when its general is in check, and{' '}
            <em>stalemate</em> when it is not. Unlike western chess, stalemate is a <strong>loss</strong>, not a draw.
          </p>
          <h3>The board</h3>
          <p>
            Pieces stand on the <em>points</em> where lines cross, not in the squares: 9 files by 10 ranks. The open
            band across the middle is the <em>river</em> (楚河 漢界). Each side has a <em>palace</em>, the 3 × 3 box
            marked with diagonals, which its general and advisors may never leave.
          </p>
          <h3>Capturing</h3>
          <p>
            A piece captures by moving onto a point held by an enemy piece, which is removed. Only the cannon captures
            differently from how it moves.
          </p>
          <p className="rules-note">
            New to the game? Start a game against level 1 or 2 and keep “Show legal moves” on: tapping a piece shows
            every point it may go to.
          </p>
        </div>
      )}

      {tab === 'pieces' && (
        <div className="rules pieces-grid">
          <section>
            <h3>
              {pair(1)} General (帥 / 將)
            </h3>
            <p>One point up, down, left or right, and only inside its palace.</p>
            <Diagram
              pieceStyle={pieceStyle}
              fen="3k5/3a5/9/9/9/9/9/9/4K4/9 w - - 0 1"
              from={[sq(8, 4)]}
              caption="The general steps along the lines of its palace."
            />
          </section>
          <section>
            <h3>
              {pair(2)} Advisor (仕 / 士)
            </h3>
            <p>One point diagonally, and only inside the palace, so it has just five points it can ever stand on.</p>
            <Diagram
              pieceStyle={pieceStyle}
              fen="4k4/9/9/9/9/9/9/9/3KA4/9 w - - 0 1"
              from={[sq(8, 4)]}
              caption="From the centre of the palace the advisor reaches all four corners."
            />
          </section>
          <section>
            <h3>
              {pair(3)} Elephant (相 / 象)
            </h3>
            <p>
              Exactly two points diagonally. It is blocked if the point in between (the elephant’s “eye”) is occupied,
              and it may not cross the river, so it only defends.
            </p>
            <Diagram
              pieceStyle={pieceStyle}
              fen="4k4/9/9/9/9/9/3n5/4B4/9/3K5 w - - 0 1"
              from={[sq(7, 4)]}
              marks={[sq(6, 3)]}
              caption="The horse on the elephant’s eye blocks the move up and to the left."
            />
          </section>
          <section>
            <h3>
              {pair(4)} Horse (傌 / 馬)
            </h3>
            <p>
              One point straight, then one point diagonally outwards, like a knight. It cannot jump: a piece on the
              point next to it in the direction it is heading (“hobbling the horse’s leg”) blocks those two moves.
            </p>
            <Diagram
              pieceStyle={pieceStyle}
              fen="4k4/9/9/9/4p4/4N4/9/9/9/4K4 w - - 0 1"
              from={[sq(5, 4)]}
              marks={[sq(4, 4)]}
              caption="The soldier in front of the horse blocks both of its forward moves."
            />
          </section>
          <section>
            <h3>
              {pair(5)} Chariot (俥 / 車)
            </h3>
            <p>Any distance along a line, like a rook, until it meets a piece. The strongest piece on the board.</p>
            <Diagram
              pieceStyle={pieceStyle}
              fen="4k4/9/1P7/9/9/1R4p2/9/9/9/3K5 w - - 0 1"
              from={[sq(5, 1)]}
              caption="The chariot slides until it is blocked, and captures the first enemy piece in its way."
            />
          </section>
          <section>
            <h3>
              {pair(6)} Cannon (炮 / 砲)
            </h3>
            <p>
              Moves like a chariot, but captures only by jumping over exactly one piece of either colour (the{' '}
              <em>screen</em>) to the enemy piece behind it.
            </p>
            <Diagram
              pieceStyle={pieceStyle}
              fen="1n2k4/9/9/1p7/9/9/9/1C7/9/3K5 w - - 0 1"
              from={[sq(7, 1)]}
              marks={[sq(3, 1)]}
              caption="Using the soldier as a screen, the cannon can capture the horse."
            />
          </section>
          <section>
            <h3>
              {pair(7)} Soldier (兵 / 卒)
            </h3>
            <p>
              One point forward. Once it has crossed the river it may also move one point sideways. It never moves
              backwards, and on the last rank it can only move sideways.
            </p>
            <Diagram
              pieceStyle={pieceStyle}
              fen="4k4/9/9/6P2/9/9/2P6/9/9/3K5 w - - 0 1"
              from={[sq(6, 2), sq(3, 6)]}
              caption="Before the river: forward only. After it: forward or sideways."
            />
          </section>
        </div>
      )}

      {tab === 'special' && (
        <div className="rules">
          <h3>The generals may not face each other</h3>
          <p>
            The two generals may never stand on the same file with nothing between them (the “flying general” rule).
            A move that would leave them facing is illegal, which makes the general a long-range attacker down an
            open file.
          </p>
          <Diagram
            pieceStyle={pieceStyle}
            fen="4k4/9/9/9/9/9/9/9/9/3K5 w - - 0 1"
            from={[sq(9, 3)]}
            marks={[sq(9, 4)]}
            caption="Red’s general may not step onto the open centre file, where it would face Black’s."
          />
          <h3>You may not leave your general in check</h3>
          <p>
            Every move must leave your own general safe, including from the other general. A piece that is shielding
            its general can therefore be pinned.
          </p>
          <h3>Repetition: perpetual check and perpetual chase</h3>
          <p>
            When the same position comes up for the third time, the game is judged by the repetition rules used in
            Asian and WXF play:
          </p>
          <ul>
            <li>
              <strong>Perpetual check loses.</strong> A side that gave check with every move of the repeating cycle
              loses. If both sides did, it is a draw.
            </li>
            <li>
              <strong>Perpetual chase loses.</strong> A side whose every move created a new threat to capture the same
              unprotected enemy piece loses. The general and soldiers may chase freely, soldiers that have not
              crossed the river may be chased freely, and a chariot counts as unprotected when a horse or cannon
              threatens it.
            </li>
            <li>
              <strong>Check outranks chase:</strong> if one side checks perpetually and the other chases, the checking
              side loses.
            </li>
            <li>Any other repetition is a draw.</li>
          </ul>
          <h3>Other draws</h3>
          <ul>
            <li>Sixty moves by each side with no capture.</li>
            <li>Neither side has a chariot, horse, cannon or soldier left, so no one can ever give mate.</li>
            <li>The players agree to a draw (two-player games), or one resigns.</li>
          </ul>
          <p className="rules-note">
            The full rulebooks of the Asian Xiangqi Federation cover rare repetition cases in more detail; this game
            applies the core rules above automatically, and the computer avoids moves that would lose by them.
          </p>
        </div>
      )}

      {tab === 'notation' && (
        <div className="rules">
          <h3>Reading moves</h3>
          <p>
            Each player numbers the files 1 to 9 from their own right. A move is written as the piece, the file it
            starts on, the direction and a number:
          </p>
          <ul>
            <li>
              <code>+</code> forward, <code>-</code> backward, <code>=</code> sideways (進, 退, 平 in Chinese).
            </li>
            <li>
              For pieces moving straight (general, chariot, cannon, soldier) forward or back, the number is how many
              ranks they move; sideways, it is the file they arrive on.
            </li>
            <li>For pieces moving diagonally (advisor, elephant, horse), the number is the file they arrive on.</li>
            <li>
              Letters: K general, A advisor, E elephant, H horse, R chariot, C cannon, P soldier. With two of the same
              piece on one file, + and - in front mark the front and rear one (前 and 後).
            </li>
          </ul>
          <p>
            Example: the classic first move <code>C2=5</code> (炮二平五, the “central cannon”) moves Red’s cannon from
            file 2 across to the centre file. Black often answers <code>H8+7</code> (馬８進７).
          </p>
          <h3>Controls</h3>
          <ul>
            <li>Tap or click a piece to see its moves, then tap where it should go. You can also drag it.</li>
            <li>
              Keyboard: focus the board with Tab, move around with the arrow keys, Enter to pick up and put down,
              Escape to cancel.
            </li>
            <li>
              Shortcuts: <kbd>N</kbd> new game, <kbd>U</kbd> undo, <kbd>R</kbd> redo, <kbd>H</kbd> hint, <kbd>F</kbd>{' '}
              flip the board, <kbd>←</kbd> <kbd>→</kbd> step through the moves.
            </li>
            <li>Tap any move in the list to see the board as it was; the arrows next to “Moves” step through.</li>
            <li>Your game is saved in this browser, so you can close the page and carry on later.</li>
          </ul>
        </div>
      )}
    </Modal>
  );
};
