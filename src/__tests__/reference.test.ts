/**
 * Cross-checks the engine's move generator against a deliberately simple,
 * independent implementation of the rules, written straight from the rule
 * book with no tables or bit tricks, over thousands of positions reached by
 * random play.
 */
import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game';
import { toIccs } from '../engine/notation';
import { START_FEN } from '../engine/position';
import { seeded } from './helpers';

type Grid = (string | null)[][]; // grid[row][col], 'R' red chariot, 'r' black chariot, ...

const parse = (fen: string): { grid: Grid; red: boolean } => {
  const [placement, side] = fen.split(' ');
  const grid = placement.split('/').map((rank) => {
    const row: (string | null)[] = [];
    for (const ch of rank) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) row.push(null);
      else row.push(ch);
    }
    return row;
  });
  return { grid, red: side !== 'b' };
};

const isRed = (p: string) => p === p.toUpperCase();
const inBoard = (r: number, c: number) => r >= 0 && r < 10 && c >= 0 && c < 9;
const inPalace = (red: boolean, r: number, c: number) => c >= 3 && c <= 5 && (red ? r >= 7 && r <= 9 : r >= 0 && r <= 2);
const ownHalf = (red: boolean, r: number) => (red ? r >= 5 : r <= 4);

/** Every move obeying piece movement, ignoring check. */
const pseudoMoves = (grid: Grid, red: boolean): [number, number, number, number][] => {
  const moves: [number, number, number, number][] = [];
  const canLand = (r: number, c: number) => inBoard(r, c) && (grid[r][c] === null || isRed(grid[r][c]!) !== red);
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = grid[r][c];
      if (!p || isRed(p) !== red) continue;
      const kind = p.toLowerCase();
      const add = (tr: number, tc: number) => moves.push([r, c, tr, tc]);
      if (kind === 'k') {
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (inPalace(red, r + dr, c + dc) && canLand(r + dr, c + dc)) add(r + dr, c + dc);
        }
      } else if (kind === 'a') {
        for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          if (inPalace(red, r + dr, c + dc) && canLand(r + dr, c + dc)) add(r + dr, c + dc);
        }
      } else if (kind === 'b') {
        for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const tr = r + 2 * dr;
          const tc = c + 2 * dc;
          if (inBoard(tr, tc) && ownHalf(red, tr) && grid[r + dr][c + dc] === null && canLand(tr, tc)) add(tr, tc);
        }
      } else if (kind === 'n') {
        for (const [dr, dc] of [[2, 1], [2, -1], [-2, 1], [-2, -1], [1, 2], [-1, 2], [1, -2], [-1, -2]]) {
          const legR = Math.abs(dr) === 2 ? r + dr / 2 : r;
          const legC = Math.abs(dc) === 2 ? c + dc / 2 : c;
          if (canLand(r + dr, c + dc) && grid[legR][legC] === null) add(r + dr, c + dc);
        }
      } else if (kind === 'r' || kind === 'c') {
        for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          let jumped = false;
          for (let tr = r + dr, tc = c + dc; inBoard(tr, tc); tr += dr, tc += dc) {
            const target = grid[tr][tc];
            if (kind === 'r') {
              if (target === null) add(tr, tc);
              else {
                if (isRed(target) !== red) add(tr, tc);
                break;
              }
            } else if (!jumped) {
              if (target === null) add(tr, tc);
              else jumped = true;
            } else if (target !== null) {
              if (isRed(target) !== red) add(tr, tc);
              break;
            }
          }
        }
      } else if (kind === 'p') {
        const forward = red ? -1 : 1;
        if (canLand(r + forward, c)) add(r + forward, c);
        if (!ownHalf(red, r)) {
          if (canLand(r, c - 1)) add(r, c - 1);
          if (canLand(r, c + 1)) add(r, c + 1);
        }
      }
    }
  }
  return moves;
};

/** Whether `red`'s general can be captured, or faces the other general. */
const generalInDanger = (grid: Grid, red: boolean): boolean => {
  let kr = -1;
  let kc = -1;
  let er = -1;
  let ec = -1;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      if (grid[r][c] === (red ? 'K' : 'k')) [kr, kc] = [r, c];
      if (grid[r][c] === (red ? 'k' : 'K')) [er, ec] = [r, c];
    }
  }
  if (kc === ec) {
    let blocked = false;
    for (let r = Math.min(kr, er) + 1; r < Math.max(kr, er); r++) if (grid[r][kc] !== null) blocked = true;
    if (!blocked) return true;
  }
  return pseudoMoves(grid, !red).some(([, , tr, tc]) => tr === kr && tc === kc);
};

const legalMoves = (fen: string): string[] => {
  const { grid, red } = parse(fen);
  const files = 'abcdefghi';
  const name = (r: number, c: number) => `${files[c]}${9 - r}`;
  const result: string[] = [];
  for (const [r, c, tr, tc] of pseudoMoves(grid, red)) {
    const copy = grid.map((row) => [...row]);
    copy[tr][tc] = copy[r][c];
    copy[r][c] = null;
    if (!generalInDanger(copy, red)) result.push(`${name(r, c)}${name(tr, tc)}`);
  }
  return result.sort();
};

describe('move generation matches a plain reference implementation', () => {
  it('agrees in every position of 40 random games', () => {
    const random = seeded(2024);
    let positions = 0;
    for (let g = 0; g < 40; g++) {
      const game = new Game(START_FEN);
      for (let ply = 0; ply < 160 && !game.result; ply++) {
        const fen = game.pos.toFen();
        const engine = game.legalMoves().map(toIccs).sort();
        expect(engine, fen).toEqual(legalMoves(fen));
        positions++;
        const moves = game.legalMoves();
        // Prefer captures now and then, so games reach sparse endgames too.
        const captures = moves.filter((m) => game.pos.board[m >> 7] !== 0);
        const pool = captures.length && random() < 0.5 ? captures : moves;
        game.play(pool[Math.floor(random() * pool.length)]);
      }
    }
    expect(positions).toBeGreaterThan(2000);
  });
});
