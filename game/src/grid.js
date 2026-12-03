// The pool itself: a 6x6 grid of letter tiles, how letters are dealt, how a path of tiles
// becomes a word, what a word scores, and how the board refills after a word pops. The tide,
// the screens and the drawing live elsewhere; this file only knows tiles and words.

import { hasPrefix, isBaseWord, isWord } from './words.js';

export const COLS = 6;
export const ROWS = 6;
export const MIN_WORD = 3;

/** Points each letter carries, printed small in the tile's corner. Rare letters pay more. */
export const LETTER_VALUES = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 3, G: 2, H: 2, I: 1, J: 6, K: 4, L: 1, M: 3,
  N: 1, O: 1, P: 3, Q: 8, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 6, Y: 3, Z: 8,
};

/** How often each letter is dealt, roughly English frequency with a friendlier vowel share. */
const LETTER_WEIGHTS = [
  ['A', 9], ['B', 2], ['C', 3], ['D', 4], ['E', 12], ['F', 2], ['G', 3], ['H', 3],
  ['I', 8], ['J', 1], ['K', 1], ['L', 5], ['M', 3], ['N', 7], ['O', 8], ['P', 3],
  ['Q', 1], ['R', 7], ['S', 7], ['T', 8], ['U', 4], ['V', 1], ['W', 2], ['X', 1],
  ['Y', 2], ['Z', 1],
];

const VOWELS = 'AEIOU';
const MIN_VOWELS = 10;

let nextTileId = 1;

/** One tile: its letter, where it sits, and the animation marks the renderer reads. */
function makeTile(letter, col, row) {
  return {
    id: nextTileId++,
    letter,
    value: LETTER_VALUES[letter],
    col,
    row,
    // Render-only animation state, all in game-clock seconds.
    bornAt: -10,      // when the tile rained in
    fallFrom: 0,      // rows above its cell it started falling from
    fallAt: -10,      // when its current fall began
    popAt: -1,        // when it started popping (a played word), -1 while alive
    rejectAt: -10,    // when it last shook for a dud word
  };
}

/** Deal one letter from the weighted pool. */
function dealLetter(rng) {
  return rng.weighted(LETTER_WEIGHTS);
}

/** Count the vowels on a board of letters. */
function countVowels(letters) {
  let n = 0;
  for (const letter of letters) if (VOWELS.includes(letter)) n++;
  return n;
}

/**
 * Deal a fresh 6x6 board: weighted letters, at least ten vowels, and at least one word of
 * five letters or more hiding in it, so every round opens with something worth hunting.
 * The same seed always deals the same board.
 */
export function dealBoard(rng) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const letters = [];
    for (let i = 0; i < COLS * ROWS; i++) letters.push(dealLetter(rng));
    if (countVowels(letters) < MIN_VOWELS) continue;
    const board = letters.map((letter, i) => makeTile(letter, i % COLS, Math.floor(i / COLS)));
    if (findBestWord(board, new Set(), 5) !== null) return board;
  }
  // Practically unreachable; a plain weighted deal keeps the game running regardless.
  const letters = [];
  for (let i = 0; i < COLS * ROWS; i++) letters.push(dealLetter(rng));
  return letters.map((letter, i) => makeTile(letter, i % COLS, Math.floor(i / COLS)));
}

/** The tile at a column and row, or null outside the pool. */
export function tileAt(board, col, row) {
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
  return board[row * COLS + col];
}

/** True when two tiles touch, diagonals included, and are not the same tile. */
export function areNeighbours(a, b) {
  return a !== b && Math.abs(a.col - b.col) <= 1 && Math.abs(a.row - b.row) <= 1;
}

/** The word a path of tiles spells. */
export function pathWord(path) {
  return path.map((tile) => tile.letter).join('');
}

/** The raw letter sum of a path, before length and streak multipliers. */
export function pathLetterSum(path) {
  return path.reduce((sum, tile) => sum + tile.value, 0);
}

/** The length multiplier: long words are where the points live. */
export function lengthBonus(length) {
  if (length >= 8) return 8;
  if (length === 7) return 5;
  if (length === 6) return 3;
  if (length === 5) return 2;
  return 1;
}

/** What a path scores at a streak multiplier: letters × length bonus × streak. */
export function scorePath(path, streakMultiplier) {
  return pathLetterSum(path) * lengthBonus(path.length) * streakMultiplier;
}

/** The streak multiplier for the next word: 1 plus the run of good words so far, capped. */
export function streakMultiplier(streak) {
  return Math.min(1 + streak, 8);
}

/** How far a played word pushes the tide back, as a share of the pool: longer words push more. */
export function tidePushback(wordLength) {
  return 0.045 + wordLength * 0.012;
}

/**
 * After a word pops: tiles above the gaps fall into them and fresh letters rain in from
 * above. Returns the new board; surviving tiles keep their identity so the renderer can
 * animate their fall. `now` is the game clock, stamped onto falling and newborn tiles.
 */
export function collapseBoard(board, poppedIds, rng, now) {
  const next = new Array(COLS * ROWS).fill(null);
  for (let col = 0; col < COLS; col++) {
    const survivors = [];
    for (let row = ROWS - 1; row >= 0; row--) {
      const tile = tileAt(board, col, row);
      if (tile && !poppedIds.has(tile.id)) survivors.push(tile);
    }
    let writeRow = ROWS - 1;
    for (const tile of survivors) {
      const fall = writeRow - tile.row;
      tile.row = writeRow;
      if (fall > 0) {
        tile.fallFrom = fall;
        tile.fallAt = now;
      }
      next[writeRow * COLS + col] = tile;
      writeRow--;
    }
    let rain = 0;
    while (writeRow >= 0) {
      const tile = makeTile(dealLetter(rng), col, writeRow);
      tile.bornAt = now;
      tile.fallFrom = writeRow + 1 + rain;
      tile.fallAt = now;
      rain++;
      next[writeRow * COLS + col] = tile;
      writeRow--;
    }
  }
  return next;
}

/** Overwrite one cell's letter. Used by the screenshot scenes to stage a known word. */
export function plantLetter(board, col, row, letter) {
  const tile = tileAt(board, col, row);
  if (tile) {
    tile.letter = letter;
    tile.value = LETTER_VALUES[letter];
  }
  return tile;
}

/**
 * The best word hiding in the board: a depth-first walk over touching tiles, pruned by the
 * dictionary's prefixes, skipping words already found. Returns { word, path } for the
 * highest-scoring path of at least `minLength` letters, or null when the pool is dry.
 * The screenshot autopilot plays with this, and dealBoard uses it to promise a playable pool.
 */
export function findBestWord(board, foundWords, minLength = MIN_WORD, baseOnly = false) {
  let best = null;
  const used = new Set();
  const path = [];
  function walk(tile) {
    path.push(tile);
    used.add(tile.id);
    const word = pathWord(path);
    if (path.length >= minLength && isWord(word) && !foundWords.has(word.toLowerCase())
      && (!baseOnly || isBaseWord(word))) {
      const score = scorePath(path, 1);
      if (best === null || score > best.score) best = { word, path: [...path], score };
    }
    if (path.length < 10 && hasPrefix(word)) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const next = tileAt(board, tile.col + dc, tile.row + dr);
          if (next && !used.has(next.id)) walk(next);
        }
      }
    }
    path.pop();
    used.delete(tile.id);
  }
  for (const tile of board) walk(tile);
  return best;
}

/** Every path that spells `word` on the board, first match only; null when it cannot be spelled. */
export function findPathForWord(board, word) {  const target = word.toUpperCase();
  const used = new Set();
  const path = [];
  function walk(tile, index) {
    if (tile.letter !== target[index]) return false;
    path.push(tile);
    used.add(tile.id);
    if (index === target.length - 1) return true;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const next = tileAt(board, tile.col + dc, tile.row + dr);
        if (next && !used.has(next.id) && walk(next, index + 1)) return true;
      }
    }
    path.pop();
    used.delete(tile.id);
    return false;
  }
  for (const tile of board) {
    if (walk(tile, 0)) return [...path];
  }
  return null;
}

/**
 * The longest accepted word reachable by growing `path` over touching unused tiles,
 * counting the path itself when it already spells a word. Keyboard typing uses this to
 * pick, among the tiles a typed letter could land on, the one that keeps the best word
 * alive, so a typed word is never stranded by an early greedy choice.
 */
export function longestWordFrom(board, path) {
  const used = new Set(path.map((tile) => tile.id));
  const trail = [...path];
  let best = 0;
  function walk() {
    const word = pathWord(trail);
    if (trail.length >= MIN_WORD && isWord(word)) best = Math.max(best, trail.length);
    if (trail.length >= 10 || !hasPrefix(word)) return;
    const last = trail[trail.length - 1];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const next = tileAt(board, last.col + dc, last.row + dr);
        if (next && !used.has(next.id)) {
          trail.push(next);
          used.add(next.id);
          walk();
          trail.pop();
          used.delete(next.id);
        }
      }
    }
  }
  walk();
  return best;
}
