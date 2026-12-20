<a name="readme-top"></a>

# Xiangqi · 象棋

Xiangqi (Chinese chess) for phone, tablet and desktop: the full rules, an AI
opponent with six levels, two-player modes for one screen, and an illustrated
guide for newcomers. Built with React, TypeScript and Vite; free software under
the AGPL.

**Play it here: <https://bell-kevin.github.io/xiangqi/>**

<p align="center">
  <img src="docs/phone.png" alt="The game on a phone, with a chariot selected and its moves shown" width="280" />
  <img src="docs/western.png" alt="Western piece symbols on the jade board, on a tablet" width="380" />
</p>

<p align="center">
  <img src="docs/desktop.png" alt="The game on a desktop, with the move list beside the board" width="720" />
</p>

## Features

- **Full rules**, including the ones casual apps skip: the flying-general rule,
  stalemate counting as a loss, and the repetition rules (perpetual check and
  perpetual chase lose). See [Rules](#rules) below.
- **An AI opponent** with six levels, from Novice to Master, that thinks in a
  background worker so the board never freezes.
- **Two players on one device**, three ways: Red at the bottom, the board
  turning to face whoever is to move (pass the phone), or **face to face** with
  the far player's pieces upside down (a tablet lying flat between you).
- **Chinese or western pieces.** Traditional characters drawn from a brush-style
  font, or pictograms (a crown, a shield, an elephant, a knight, a tower, a
  cannon and a pawn) for players who don't read the characters.
- **Made for every screen.** The board is sized to the viewport: stacked on
  phones, side by side with the move list on tablets in landscape and on
  desktops, and with a compact column of controls on phones held sideways.
- **Tap, drag or type.** Tap a piece to see where it can go, tap again to move,
  or drag it. On a keyboard, the arrow keys and Enter play moves, and
  <kbd>N</kbd>, <kbd>U</kbd>, <kbd>R</kbd>, <kbd>H</kbd>, <kbd>F</kbd> start a
  new game, undo, redo, ask for a hint and flip the board.
- **Undo, redo, hints and review.** Take back moves, ask the AI for a hint
  (shown as an arrow), and tap any move in the list to see the board as it was.
- **Move notation** in WXF (`C2=5`, `H8+7`) or Chinese (炮二平五, 馬８進７).
- **Three boards** (wood, jade, night), synthesized wooden-click sounds,
  haptic taps on phones, and a reduced-motion mode that follows your system
  setting.
- **Remembers your game** in the browser, and **works offline** once visited;
  it can be installed to a home screen as an app.
- **Accessible:** screen-reader announcements for every move, labelled
  controls, keyboard play and visible focus.

<p align="center">
  <img src="docs/rules.png" alt="The built-in rules guide, showing how the elephant moves" width="280" />
</p>

## Rules

The in-game guide (the book icon) explains everything with diagrams. In short:

| Piece | Red / Black | Moves |
| --- | --- | --- |
| General | 帥 / 將 | One point orthogonally, inside its palace. |
| Advisor | 仕 / 士 | One point diagonally, inside its palace. |
| Elephant | 相 / 象 | Exactly two points diagonally; blocked by a piece on the point between; may not cross the river. |
| Horse | 傌 / 馬 | One point straight then one diagonally outwards; blocked by a piece next to it in the direction it goes. |
| Chariot | 俥 / 車 | Any distance along a line. |
| Cannon | 炮 / 砲 | Moves like a chariot; captures only by jumping over exactly one piece. |
| Soldier | 兵 / 卒 | One point forward; after crossing the river, also one point sideways. |

- **The generals may never face each other** on an open file. A move that
  leaves them facing, or leaves your own general attacked, is illegal.
- **The side with no legal move loses**, whether or not it is in check
  (checkmate, or stalemate, which is a loss in xiangqi).
- **Repetition** (judged when a position occurs for the third time):
  - Perpetual check loses for the side giving it; if both sides check, it is a draw.
  - Perpetual chase loses: every move making a new threat to capture the same
    unprotected piece. The general and soldiers may chase freely, soldiers
    still on their own side may be chased freely, and a chariot counts as
    unprotected when a horse or cannon threatens it. Protection counts only if
    the recapture (or a capture of the attacker) is legal.
  - Check outranks chase. Any other repetition is a draw.
- **Other draws:** 60 moves each with no capture, or neither side having a
  piece that can cross the river. In two-player games the players can also
  agree a draw, and either side can resign.

The repetition rules follow the common Asian and WXF practice as summarized,
for example, in the [XBoard xiangqi rules](https://www.gnu.org/software/xboard/whats_new/rules/Xiangqi.html).
The rulebooks cover rarer cases in more detail.

## The AI

The engine in [`src/engine`](src/engine) is written from scratch for this game:

- **Negamax with alpha-beta pruning** and iterative deepening under a time
  budget, with principal variation search, late-move reductions and null-move
  pruning.
- **Quiescence search** over captures (and every evasion when in check), plus
  a check extension, so it does not stop counting mid-exchange.
- **A transposition table** on a Zobrist hash, and move ordering by the
  table's move, most-valuable-victim captures, killer moves and history.
- **Evaluation** from piece values and position tables (soldiers gain value
  across the river and near the palace, horses prefer the centre), plus a king
  safety term for a palace that has lost its advisors and elephants.
- **The repetition rules are part of its play:** it scores perpetual check as
  a loss inside its search and never chooses a move that would lose to
  perpetual check or chase.
- **An opening book** of well-known lines (central cannon, same- and
  opposite-direction cannons, elephant, pawn and horse openings).

| Level | Search |
| --- | --- |
| 1 Novice | One move ahead, with a lot of randomness. |
| 2 Beginner | Two moves ahead, some randomness. |
| 3 Casual | Three moves ahead, a little randomness. |
| 4 Club | About 1 second a move. |
| 5 Strong | About 3 seconds a move. |
| 6 Master | About 6 seconds a move. |

## Tests

`npm test` runs the rules and AI tests in [`src/__tests__`](src/__tests__):

- **Perft:** move generation reproduces the standard node counts from the
  starting position (44, 1,920, 79,666, 3,290,240 to depth 4).
- **A reference implementation:** a deliberately plain second move generator,
  written straight from the rules, must agree with the engine in every
  position of 40 random games (over 2,000 positions).
- **Every piece rule:** palaces, the elephant's eye and the river, the
  hobbled horse, cannon screens, soldiers before and after the river, pins,
  flying generals, check by each piece, checkmate and stalemate.
- **Game rulings:** perpetual check, perpetual chase, protected pieces, plain
  repetition, the move limit, insufficient material, undo and replay.
- **Notation** in ICCS, WXF and Chinese, and FEN parsing.
- **The AI:** mate in one, winning material, avoiding moves that lose by the
  repetition rules, the opening book, and every level returning a legal move.

Pull requests are checked by [CI](.github/workflows/ci.yml): lint, typecheck,
tests and a production build.

## Running it

```sh
npm install
npm run dev        # development server
npm test           # rules and AI tests
npm run build      # production build in dist/
```

The site deploys to GitHub Pages from `main` through
[`deploy.yml`](.github/workflows/deploy.yml). In a fork, set
Settings → Pages → Source to "GitHub Actions" once.

### Project layout

```
src/engine/   rules, notation, game records and the AI (no browser code)
src/ai/       the web worker that runs the AI
src/ui/       board, pieces, panels, dialogs, settings and sound
scripts/      regenerates the piece-character outlines from the font
```

## Credits and licence

Copyright © 2026 Kevin Bell. Licensed under the
[GNU Affero General Public License v3.0](LICENSE).

The characters on the pieces and the river are outlines from
[LXGW WenKai TC](https://github.com/lxgw/LxgwWenkaiTC), used under the
[SIL Open Font License 1.1](licenses/OFL-LXGW-WenKai-TC.txt).

<p align="right">(<a href="#readme-top">back to top</a>)</p>
