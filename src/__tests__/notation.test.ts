import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game';
import { describeMove, fromIccs, toIccs } from '../engine/notation';
import { Position, START_FEN } from '../engine/position';

const describe1 = (fen: string, iccs: string) => describeMove(Position.fromFen(fen), fromIccs(iccs));

describe('ICCS coordinates', () => {
  it('round-trip every legal move', () => {
    const game = new Game();
    for (const move of game.legalMoves()) expect(fromIccs(toIccs(move))).toBe(move);
  });

  it('name files a-i from Red’s left and ranks 0-9 from Red’s side', () => {
    expect(describe1(START_FEN, 'h2e2').iccs).toBe('h2e2');
  });
});

describe('WXF and Chinese notation', () => {
  it.each([
    ['h2e2', 'C2=5', '炮二平五'],
    ['b0c2', 'H8+7', '傌八進七'],
    ['i0i1', 'R1+1', '俥一進一'],
    ['c0e2', 'E7+5', '相七進五'],
    ['d0e1', 'A6+5', '仕六進五'],
    ['c3c4', 'P7+1', '兵七進一'],
  ])('describes Red’s %s as %s / %s', (iccs, wxf, chinese) => {
    expect(describe1(START_FEN, iccs)).toMatchObject({ wxf, chinese });
  });

  it('counts Black’s files from Black’s right and writes them as full-width digits', () => {
    const fen = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR b - - 0 1';
    expect(describe1(fen, 'h9g7')).toMatchObject({ wxf: 'H8+7', chinese: '馬８進７' });
    expect(describe1(fen, 'b7e7')).toMatchObject({ wxf: 'C2=5', chinese: '砲２平５' });
    expect(describe1(fen, 'f9e8')).toMatchObject({ wxf: 'A6+5', chinese: '士６進５' });
  });

  it('writes backward moves with - (退)', () => {
    const game = Game.fromMoves(START_FEN, ['h2h4', 'h9g7']);
    expect(describeMove(game.pos, fromIccs('h4h2'))).toMatchObject({ wxf: 'C2-2', chinese: '炮二退二' });
  });

  it('marks the front and rear of two same pieces on one file', () => {
    const fen = '3k5/9/9/9/R8/9/9/9/R8/4K4 w - - 0 1';
    expect(describe1(fen, 'a5a6')).toMatchObject({ wxf: '+R+1', chinese: '前俥進一' });
    expect(describe1(fen, 'a1a2')).toMatchObject({ wxf: '-R+1', chinese: '後俥進一' });
  });
});

describe('FEN', () => {
  it('round-trips the starting position', () => {
    expect(Position.fromFen(START_FEN).toFen()).toBe(START_FEN);
  });

  it('accepts H/E as horse and elephant letters', () => {
    expect(Position.fromFen('rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RHEAKAEHR w - - 0 1').toFen()).toBe(START_FEN);
  });

  it('rejects malformed positions', () => {
    expect(() => Position.fromFen('9/9/9 w')).toThrow();
    expect(() => Position.fromFen('rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBA1ABNR w - - 0 1')).toThrow();
  });
});
