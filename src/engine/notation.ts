/**
 * Move notation, three ways:
 *
 * - ICCS coordinates ("h2e2"): files a-i from Red's left, ranks 0-9 from Red's
 *   side. Unambiguous; used for saved games and the opening book.
 * - WXF ("C2=5"): the standard English notation. Piece letter, the file it
 *   stands on counted from its owner's right, then + (forward), - (back) or =
 *   (sideways), then the number of ranks moved for straight-moving pieces or the
 *   file arrived at for the ones that move diagonally or sideways.
 * - Chinese ("炮二平五"): the same scheme in characters. Red's files are written
 *   in Chinese numerals, Black's in full-width digits.
 *
 * When two pieces of the same kind share a file, the file number is replaced
 * by front/rear: "+R+1" in WXF, "前俥進一" in Chinese.
 */
import {
  ADVISOR,
  BLACK,
  Color,
  ELEPHANT,
  HORSE,
  KING,
  PieceType,
  RED,
  colOf,
  colorOf,
  moveFrom,
  moveTo,
  rowOf,
  typeOf,
  encodeMove,
  square,
} from './board';
import { Position } from './position';

const ICCS_FILES = 'abcdefghi';

export const squareName = (sq: number): string => `${ICCS_FILES[colOf(sq)]}${9 - rowOf(sq)}`;

export const toIccs = (move: number): string => `${squareName(moveFrom(move))}${squareName(moveTo(move))}`;

export const parseSquare = (text: string): number => {
  const col = ICCS_FILES.indexOf(text[0]?.toLowerCase());
  const rank = Number(text[1]);
  if (col < 0 || !(rank >= 0 && rank <= 9) || text.length !== 2) throw new Error(`Bad square "${text}"`);
  return square(9 - rank, col);
};

export const fromIccs = (text: string): number => {
  const clean = text.replace(/[^a-iA-I0-9]/g, '');
  if (clean.length !== 4) throw new Error(`Bad ICCS move "${text}"`);
  return encodeMove(parseSquare(clean.slice(0, 2)), parseSquare(clean.slice(2, 4)));
};

const WXF_LETTERS: Record<PieceType, string> = {
  1: 'K',
  2: 'A',
  3: 'E',
  4: 'H',
  5: 'R',
  6: 'C',
  7: 'P',
};

export const CHINESE_PIECES: Record<Color, Record<PieceType, string>> = {
  [RED]: { 1: '帥', 2: '仕', 3: '相', 4: '傌', 5: '俥', 6: '炮', 7: '兵' },
  [BLACK]: { 1: '將', 2: '士', 3: '象', 4: '馬', 5: '車', 6: '砲', 7: '卒' },
};

const RED_NUMERALS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const BLACK_NUMERALS = ['', '１', '２', '３', '４', '５', '６', '７', '８', '９'];

/** The file number (1-9) of a column, counted from the given side's right. */
export const fileNumber = (color: Color, col: number): number => (color === RED ? 9 - col : col + 1);

const DIAGONAL_MOVERS = new Set<number>([ADVISOR, ELEPHANT, HORSE]);

export interface MoveText {
  wxf: string;
  chinese: string;
  iccs: string;
}

/** Describes `move` as played in `pos` (the position before the move). */
export const describeMove = (pos: Position, move: number): MoveText => {
  const from = moveFrom(move);
  const to = moveTo(move);
  const piece = pos.board[from];
  const color = colorOf(piece);
  const type = typeOf(piece);
  const fromRow = rowOf(from);
  const toRow = rowOf(to);
  const col = colOf(from);
  const toCol = colOf(to);
  const numerals = color === RED ? RED_NUMERALS : BLACK_NUMERALS;

  // Same-kind pieces on this file, front first.
  const sameFile: number[] = [];
  for (let row = 0; row < 10; row++) if (pos.board[square(row, col)] === piece) sameFile.push(row);
  if (color === BLACK) sameFile.reverse();
  const index = sameFile.indexOf(fromRow);

  let wxfPrefix: string;
  let chinesePrefix: string;
  const letter = WXF_LETTERS[type];
  const char = CHINESE_PIECES[color][type];
  const file = fileNumber(color, col);
  if (sameFile.length <= 1 || type === KING) {
    wxfPrefix = `${letter}${file}`;
    chinesePrefix = `${char}${numerals[file]}`;
  } else if (sameFile.length === 2) {
    wxfPrefix = `${index === 0 ? '+' : '-'}${letter}`;
    chinesePrefix = `${index === 0 ? '前' : '後'}${char}`;
  } else {
    // Three or more soldiers on one file: numbered from the front.
    wxfPrefix = `${index + 1}${letter}`;
    chinesePrefix =
      sameFile.length === 3 ? `${['前', '中', '後'][index]}${char}` : `${RED_NUMERALS[index + 1]}${char}`;
  }

  const forwardRows = color === RED ? fromRow - toRow : toRow - fromRow;
  let wxfAction: string;
  let chineseAction: string;
  let amount: number;
  if (forwardRows === 0) {
    wxfAction = '=';
    chineseAction = '平';
    amount = fileNumber(color, toCol);
  } else {
    wxfAction = forwardRows > 0 ? '+' : '-';
    chineseAction = forwardRows > 0 ? '進' : '退';
    amount = DIAGONAL_MOVERS.has(type) ? fileNumber(color, toCol) : Math.abs(forwardRows);
  }

  return {
    wxf: `${wxfPrefix}${wxfAction}${amount}`,
    chinese: `${chinesePrefix}${chineseAction}${numerals[amount]}`,
    iccs: toIccs(move),
  };
};
