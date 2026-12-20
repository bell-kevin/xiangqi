/**
 * The AI player: difficulty levels, a small opening book, and the glue that
 * hands a game to the search.
 */
import { Game } from './game';
import { fromIccs } from './notation';
import { START_FEN, Position } from './position';
import { HistoryEntry, SearchResult, Searcher } from './search';

export interface Level {
  id: number;
  name: string;
  blurb: string;
  maxDepth: number;
  timeMs: number;
  noise: number;
  book: boolean;
}

export const LEVELS: readonly Level[] = [
  { id: 1, name: 'Novice', blurb: 'Looks one move ahead and often misjudges.', maxDepth: 1, timeMs: 400, noise: 160, book: false },
  { id: 2, name: 'Beginner', blurb: 'Sees simple threats, misses tactics.', maxDepth: 2, timeMs: 600, noise: 70, book: true },
  { id: 3, name: 'Casual', blurb: 'Plays sensibly and punishes loose pieces.', maxDepth: 3, timeMs: 800, noise: 20, book: true },
  { id: 4, name: 'Club', blurb: 'A solid player who thinks about a second.', maxDepth: 64, timeMs: 1200, noise: 0, book: true },
  { id: 5, name: 'Strong', blurb: 'Deeper search, fewer mistakes.', maxDepth: 64, timeMs: 3000, noise: 0, book: true },
  { id: 6, name: 'Master', blurb: 'Thinks up to six seconds a move.', maxDepth: 64, timeMs: 6000, noise: 0, book: true },
];

export const levelById = (id: number): Level => LEVELS.find((level) => level.id === id) ?? LEVELS[2];

/**
 * Opening lines in ICCS coordinates from the standard start, Red first. Each
 * is a well-known main line, so the AI opens like a person rather than
 * spending its first moves thinking about the obvious.
 */
export const BOOK_LINES: readonly string[] = [
  // Central cannon against screen horses (中炮對屏風馬).
  'h2e2 h9g7 h0g2 i9h9 i0h0 b9c7 c3c4 b7a7',
  'h2e2 h9g7 h0g2 g6g5 i0h0 b9c7 h0h6 c9e7',
  // Same-direction cannons (順炮).
  'h2e2 h7e7 h0g2 h9g7 i0h0 i9h9 b0c2 b9c7',
  // Opposite-direction cannons (列炮).
  'h2e2 b7e7 h0g2 b9c7 i0h0 a9b9',
  // Elephant opening (飛相局).
  'c0e2 h9g7 h0g2 i9h9 i0h0 g6g5',
  'c0e2 c6c5 b0c2 b9c7 a0b0 a9b9',
  // Pawn opening (仙人指路), with the cannon-under-pawn reply (卒底炮).
  'c3c4 c6c5 b0c2 b9c7 h0g2 h9g7',
  'c3c4 b7c7 h2e2 c9e7 h0g2 h9g7',
  // Horse opening (起馬局).
  'h0g2 h9g7 i0h0 i9h9 g3g4 g6g5',
  'h0g2 g6g5 g3g4 h9g7',
];

/** Book replies for the current game, or none once it has left the book. */
export const bookMoves = (game: Game): number[] => {
  if (game.startFen !== Position.fromFen(START_FEN).toFen() || game.ply >= 10) return [];
  const played = game.iccsMoves();
  const legal = new Set(game.legalMoves());
  const next = new Set<number>();
  for (const line of BOOK_LINES) {
    const moves = line.split(' ');
    if (moves.length <= played.length) continue;
    if (played.every((move, i) => moves[i] === move)) {
      const move = fromIccs(moves[played.length]);
      if (legal.has(move)) next.add(move);
    }
  }
  return [...next];
};

/** The game's positions since the last capture, for the search's repetition checks. */
export const searchHistory = (game: Game): HistoryEntry[] => {
  const entries: HistoryEntry[] = [];
  const n = game.ply;
  const first = Math.max(0, n - game.pos.quietPlies);
  for (let ply = first; ply < n; ply++) {
    const [hashLo, hashHi] = game.hashAt(ply);
    entries.push({ hashLo, hashHi, inCheck: ply > 0 ? game.records[ply - 1].givesCheck : false });
  }
  return entries;
};

/**
 * Root moves the AI may choose: every legal move except those that the
 * repetition rules would immediately turn into a loss. If every move loses,
 * it has to play one anyway.
 */
export const safeRootMoves = (game: Game): number[] => {
  const mover = game.side;
  const legal = game.legalMoves();
  const safe = legal.filter((move) => {
    const result = game.resultAfter(move);
    return !(result && result.winner !== null && result.winner !== mover);
  });
  return safe.length ? safe : legal;
};

export interface BotChoice extends SearchResult {
  fromBook: boolean;
}

export const chooseMove = (
  game: Game,
  level: Level,
  searcher: Searcher = new Searcher(),
  random: () => number = Math.random,
): BotChoice => {
  if (level.book) {
    const book = bookMoves(game);
    if (book.length) {
      const move = book[Math.floor(random() * book.length)];
      return { move, score: 0, depth: 0, nodes: 0, pv: [move], fromBook: true };
    }
  }
  const result = searcher.search(game.pos, {
    maxDepth: level.maxDepth,
    timeMs: level.timeMs,
    noise: level.noise,
    history: searchHistory(game),
    rootMoves: safeRootMoves(game),
    random,
  });
  return { ...result, fromBook: false };
};
