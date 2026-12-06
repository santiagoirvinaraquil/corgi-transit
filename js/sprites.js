// Pixel-art sprites for the corgi. Symmetric sprites are written as LEFT HALVES
// and mirrored, which keeps them perfectly symmetrical.

export const PALETTE = {
  o: '#5b3a29', // outline
  O: '#f2a65a', // corgi orange
  d: '#d9823b', // darker orange / food
  w: '#fff8ec', // cream white
  k: '#2b1d16', // eyes / dark
  h: '#ffffff', // eye shine
  n: '#2b1d16', // nose
  p: '#ff8fab', // pink (ears, blush, hearts)
  t: '#ff5d8f', // tongue
  b: '#6cc3ff', // tear / water
  r: '#e84a5f', // bandana / bowl
  N: '#2f3e75', // station master cap navy
  y: '#ffd166', // gold / ball
  B: '#3a7bd5', // bus blue
  g: '#7bbf6a', // grass
  G: '#4f9a44', // dark grass
  m: '#fff3b0', // moon
};

const mirror = (half) => half.map((row) => row + row.split('').reverse().join(''));

// ---- Adult corgi (22 x 22) ----
const ADULT_HALF = [
  '..o........', // 0
  '.oOo.......', // 1
  '.oOOo......', // 2
  'oOpOOo.....', // 3
  'oOppOOooooo', // 4
  'oOppOOOOOOw', // 5
  'oOOOOOOOOww', // 6
  'oOOOOOOOOww', // 7
  'oOOOhkOOOww', // 8  eyes
  'oOOOkkOOwww', // 9  eyes
  'oOOwwwwwwww', // 10
  'oOwppwwwwww', // 11 blush
  '.owwwwwwwwn', // 12 nose
  '.owwwwwwwow', // 13 mouth
  '..owwwwwwwo', // 14 mouth
  '..oOOwwwwww', // 15 chest
  '.oOOOOwwwww', // 16
  '.oOOOOwwwww', // 17
  '.oOOOOwwwwo', // 18
  '.oOOOowwwwo', // 19
  '.oOOowwwwwo', // 20
  '..oooooooo.', // 21
];

const ADULT_EXPR = {
  normal: {},
  blink: { 8: 'oOOOOOOOOww', 9: 'oOOOkkOOwww' },
  happy: { 8: 'oOOOOkOOOww', 9: 'oOOOkOkOwww', 14: '..owwwwwwwt' },
  sad: { 8: 'oOOOOOOOOww', 9: 'oOOkkkOOwww', 10: 'oOObwwwwwww' },
  eat: { 13: '.owwwwwwwok', 14: '..owwwwwwwt' },
  sleep: { 8: 'oOOOOOOOOww', 9: 'oOOOkkOOwww' },
};

const BANDANA = { 15: '..orrrrrrrr', 16: '.oOOOrrrrrr', 17: '.oOOOOwwrrr' };
const CAP = {
  0: '...........',
  1: '.oOo...NNNN',
  2: '.oOOo.NNNNN',
  3: 'oOpOoNNNNNy',
  4: 'oOppNyyyyyy',
  5: 'oOppNNNNNNN',
};

// ---- Puppy corgi (14 x 13) ----
const PUPPY_HALF = [
  '.o.....', // 0
  'oOo....', // 1
  'oOpoooo', // 2
  'oOOOOOw', // 3
  'oOhkOww', // 4 eyes
  'oOkkOww', // 5 eyes
  'oOwwwww', // 6
  'owpwwwn', // 7 blush + nose
  '.owwwow', // 8 mouth
  '..ooooo', // 9
  '.oOOwww', // 10
  '.oOwwwo', // 11
  '..ooooo', // 12
];

const PUPPY_EXPR = {
  normal: {},
  blink: { 4: 'oOOOOww', 5: 'oOkkOww' },
  happy: { 4: 'oOOkOww', 5: 'oOkOkww', 9: '..oooot' },
  sad: { 4: 'oOOOOww', 5: 'oOkkkww', 6: 'oObwwww' },
  eat: { 8: '.owwwok', 9: '..oooot' },
  sleep: { 4: 'oOOOOww', 5: 'oOkkOww' },
};

function build(half, ...overrides) {
  const rows = half.slice();
  for (const ov of overrides) {
    if (!ov) continue;
    for (const [i, r] of Object.entries(ov)) rows[+i] = r;
  }
  return mirror(rows);
}

/**
 * Returns an array of strings (rows) for the corgi.
 * stage: 0 puppy, 1 doggo, 2 stylish (bandana), 3 station master (bandana + cap)
 * expr: normal | blink | happy | sad | eat | sleep
 */
export function corgiSprite(stage, expr = 'normal') {
  if (stage <= 0) return build(PUPPY_HALF, PUPPY_EXPR[expr] || {});
  return build(
    ADULT_HALF,
    stage >= 3 ? CAP : null,
    ADULT_EXPR[expr] || {},
    stage >= 2 ? BANDANA : null,
  );
}

// Small props (not mirrored).
export const PROPS = {
  heart: ['.pp.pp.', 'ppppppp', 'ppppppp', '.ppppp.', '..ppp..', '...p...'],
  bone: ['oo...oo', 'owoooow', '.owwwo.', 'owoooow', 'oo...oo'],
  bowl: ['..ddd..', '.ddddd.', 'rrrrrrr', '.rrrrr.'],
  ball: ['.yyy.', 'yyhyy', 'yyyyy', '.yyy.'],
  z: ['kkk', '.k.', 'kkk'],
  bus: [
    '.BBBBBBBBB.',
    'BwwBwwBwwBB',
    'BwwBwwBwwBB',
    'BBBBBBBBBBB',
    'BByyBBBBByB',
    '.kk....kk..',
  ],
  tuft: ['g.g', 'GgG'],
  moon: ['.mm', 'mm.', 'mm.', '.mm'],
  star: ['.y.', 'yyy', '.y.'],
};

export function drawSprite(ctx, rows, x, y, scale = 1, palette = PALETTE) {
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      const col = palette[row[c]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect((x + c) * scale, (y + r) * scale, scale, scale);
    }
  }
}
