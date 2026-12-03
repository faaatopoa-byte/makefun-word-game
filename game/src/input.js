// Turning hands into words: mouse drags and typed letters both build the same path of
// tiles. A path only grows onto touching tiles, dragging back over the previous tile
// undoes it, and letting go (or pressing Enter) plays the word. The screenshot scenes
// build their paths through these same functions, so a staged frame is a real game state.

import { areNeighbours, longestWordFrom, pathWord, tileAt, COLS, ROWS } from './grid.js';

/**
 * The path builder. `hooks` receives onPathChange(path) after every change and
 * onSubmit(path) when the player plays the word; the game decides what the word scores.
 */
export function createPathBuilder(hooks) {
  let path = [];
  let dragging = false;

  function changed() {
    hooks.onPathChange([...path]);
  }

  /** Start a fresh path on a tile. */
  function beginPath(tile) {
    path = tile ? [tile] : [];
    dragging = true;
    changed();
    return path.length > 0;
  }

  /**
   * Grow or shrink the path toward a tile: a touching new tile joins, the tile before
   * the last one undoes the last step, anything else is ignored. Returns true on change.
   */
  function extendPathTo(tile) {
    if (!tile || path.length === 0) return false;
    const last = path[path.length - 1];
    if (tile === last) return false;
    if (path.length >= 2 && tile === path[path.length - 2]) {
      path.pop();
      changed();
      return true;
    }
    if (path.includes(tile)) return false;
    if (!areNeighbours(last, tile)) return false;
    path.push(tile);
    changed();
    return true;
  }

  /** Drop the last tile (Backspace). */
  function stepBack() {
    if (path.length === 0) return false;
    path.pop();
    changed();
    return true;
  }

  /** Empty the path without playing it. */
  function clearPath() {
    if (path.length === 0) return;
    path = [];
    dragging = false;
    changed();
  }

  /** Play the current path as a word, then clear it. */
  function submitPath() {
    const played = [...path];
    path = [];
    dragging = false;
    if (played.length > 0) hooks.onSubmit(played);
    changed();
    return played;
  }

  /**
   * Type one letter: extend the path onto a touching tile with that letter, or start
   * on one when the path is empty. When several tiles fit, prefer the one that keeps
   * a real word reachable, so typing feels like it reads your mind. Returns the tile
   * used, or null when the letter cannot be played.
   */
  function typeLetter(board, letter) {
    const want = letter.toUpperCase();
    const candidates = [];
    if (path.length === 0) {
      for (const tile of board) if (tile.letter === want) candidates.push(tile);
    } else {
      const last = path[path.length - 1];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const tile = tileAt(board, last.col + dc, last.row + dr);
          if (tile && tile.letter === want && !path.includes(tile)) candidates.push(tile);
        }
      }
    }
    if (candidates.length === 0) return null;
    // Among the tiles this letter could land on, keep the one from which the longest
    // real word can still be finished; a one-step greedy pick strands typed words.
    let chosen = candidates[0];
    let bestReach = -1;
    for (const tile of candidates) {
      const reach = longestWordFrom(board, [...path, tile]);
      if (reach > bestReach) {
        bestReach = reach;
        chosen = tile;
      }
    }
    if (path.length === 0) beginPath(chosen);
    else extendPathTo(chosen);
    dragging = false;
    return chosen;
  }

  return {
    beginPath,
    extendPathTo,
    stepBack,
    clearPath,
    submitPath,
    typeLetter,
    /** The current path, oldest tile first. */
    currentPath: () => [...path],
    /** The word the path currently spells. */
    currentWord: () => pathWord(path),
    /** Whether a mouse drag is in progress. */
    isDragging: () => dragging,
    setDragging: (on) => { dragging = on; },
  };
}

/**
 * Wire pointer events on the pool: press starts a path, moving with the button held
 * extends it tile by tile, release plays the word. `tileFromEvent` maps a pointer
 * event to the tile under it (the renderer owns the geometry).
 */
export function wirePointer(poolElement, builder, tileFromEvent, isPlayable) {
  poolElement.addEventListener('pointerdown', (event) => {
    if (!isPlayable()) return;
    const tile = tileFromEvent(event);
    if (tile && builder.beginPath(tile)) {
      poolElement.setPointerCapture(event.pointerId);
      event.preventDefault();
    }
  });
  poolElement.addEventListener('pointermove', (event) => {
    if (!isPlayable() || !builder.isDragging()) return;
    const tile = tileFromEvent(event);
    if (tile) builder.extendPathTo(tile);
  });
  const release = (event) => {
    if (!builder.isDragging()) return;
    builder.setDragging(false);
    if (isPlayable()) builder.submitPath();
    else builder.clearPath();
    event.preventDefault();
  };
  poolElement.addEventListener('pointerup', release);
  poolElement.addEventListener('pointercancel', release);
}

/** Board bounds re-exported for callers that map pixels to cells. */
export { COLS, ROWS };
