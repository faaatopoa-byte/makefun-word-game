// Drawing the pool: DOM tiles positioned by transform, water rising from the bottom, the
// coral path line, splashes and floating points. Every moving thing is computed from the
// game clock in the state, never from wall-clock CSS animation, so a screenshot scene can
// freeze any moment exactly and the live game and the staged frame agree.

import { COLS, ROWS, pathWord, scorePath, streakMultiplier } from './grid.js';
import { hasPrefix, isWord } from './words.js';

const POP_SECONDS = 0.26;
const FALL_SECONDS = 0.42;
const FLOATER_SECONDS = 1.15;
const SPLASH_SECONDS = 0.55;
const REJECT_SECONDS = 0.4;

/** Ease-out cubic: fast start, soft landing, for falling tiles. */
function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

/** A tiny deterministic scatter for splash droplets, seeded per splash. */
function scatter(seed, index) {
  let x = (seed * 2654435761 + index * 40503) >>> 0;
  x ^= x << 13; x >>>= 0;
  x ^= x >> 17;
  x ^= x << 5; x >>>= 0;
  return (x % 1000) / 1000;
}

/**
 * Build the renderer over the page's elements. `draw(state)` paints one frame;
 * `tileFromEvent(event, board)` maps a pointer event to the tile under it.
 */
export function createRenderer(els) {
  const tileEls = new Map();
  const effectEls = new Map();
  let geometry = { tile: 84, gap: 8, cell: 92, pad: 14 };
  let lastFoundSignature = '';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function measure() {
    const style = getComputedStyle(document.documentElement);
    const tile = parseFloat(style.getPropertyValue('--tile')) || 84;
    const gap = parseFloat(style.getPropertyValue('--gap')) || 8;
    geometry = { tile, gap, cell: tile + gap, pad: 14 };
    const width = geometry.pad * 2 + tile * COLS + gap * (COLS - 1);
    els.pathline.setAttribute('viewBox', `0 0 ${width} ${width}`);
  }
  measure();
  window.addEventListener('resize', measure);

  function tileCenter(tile) {
    return {
      x: geometry.pad + tile.col * geometry.cell + geometry.tile / 2,
      y: geometry.pad + tile.row * geometry.cell + geometry.tile / 2,
    };
  }

  function ensureTileEl(tile) {
    let el = tileEls.get(tile.id);
    if (!el) {
      el = document.createElement('button');
      el.type = 'button';
      el.className = 'tile';
      el.dataset.tileId = String(tile.id);
      el.innerHTML = '<span class="letter"></span><span class="value"></span>';
      els.tiles.appendChild(el);
      tileEls.set(tile.id, el);
    }
    el.querySelector('.letter').textContent = tile.letter;
    el.querySelector('.value').textContent = String(tile.value);
    el.setAttribute('aria-label', `Letter ${tile.letter}, worth ${tile.value}`);
    return el;
  }

  function drawTile(tile, state, pathIndex) {
    const el = ensureTileEl(tile);
    const now = state.time;
    let y = tile.row * geometry.cell;
    let x = tile.col * geometry.cell;
    let scale = 1;
    let opacity = 1;
    // Falling in after a collapse or as fresh rain. Before the fall starts the tile
    // waits at its full height above the cell, so it never flashes into place early.
    const fallT = (now - tile.fallAt) / FALL_SECONDS;
    if (tile.fallFrom > 0 && fallT < 1) {
      const settled = fallT <= 0 ? 0 : easeOutCubic(fallT);
      y -= tile.fallFrom * geometry.cell * (1 - settled);
    }
    // Gentle bobbing on the water; stronger once the tile sits in the tide.
    const waterY = (1 - state.tide) * (ROWS * geometry.cell);
    const wet = tile.row * geometry.cell + geometry.tile * 0.55 > waterY;
    if (!reducedMotion) {
      const amp = wet ? 3.4 : 1.5;
      y += Math.sin(now * 1.7 + tile.col * 1.35 + tile.row * 2.15) * amp;
    }
    // Popping: swell bright, hold, then fade fast at the end.
    if (tile.popAt >= 0) {
      const popT = (now - tile.popAt) / POP_SECONDS;
      scale = 1 + Math.sin(Math.min(popT, 1) * Math.PI) * 0.26;
      opacity = popT < 0.55 ? 1 : 1 - (popT - 0.55) / 0.45;
    }
    // A dud word shakes its tiles.
    const rejectT = (now - tile.rejectAt) / REJECT_SECONDS;
    if (rejectT >= 0 && rejectT < 1) {
      x += Math.sin(rejectT * Math.PI * 6) * 5 * (1 - rejectT);
    }
    const lifted = pathIndex >= 0 ? -5 : 0;
    el.style.transform = `translate(${x}px, ${y + lifted}px) scale(${pathIndex >= 0 ? scale * 1.05 : scale})`;
    el.style.opacity = String(opacity);
    el.classList.toggle('selected', pathIndex >= 0);
    el.classList.toggle('wet', wet && tile.popAt < 0);
    el.classList.toggle('reject', rejectT >= 0 && rejectT < 1);
    el.classList.toggle('pop', tile.popAt >= 0);
  }

  function drawEffects(state) {
    const now = state.time;
    const alive = new Set();
    for (const effect of state.effects) {
      const age = now - effect.at;
      if (effect.kind === 'floater') {
        if (age < 0 || age > FLOATER_SECONDS) continue;
        alive.add(effect.id);
        let el = effectEls.get(effect.id);
        if (!el) {
          el = document.createElement('div');
          el.className = 'floater';
          el.textContent = effect.text;
          els.fx.appendChild(el);
          effectEls.set(effect.id, el);
        }
        const t = age / FLOATER_SECONDS;
        const rise = easeOutCubic(t) * 54;
        el.style.transform = `translate(${effect.x}px, ${effect.y - rise}px) translate(-50%, -50%) scale(${1 + Math.sin(Math.min(t * 3, 1) * Math.PI) * 0.12})`;
        el.style.opacity = String(t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3);
      } else if (effect.kind === 'splash') {
        if (age < 0 || age > SPLASH_SECONDS) continue;
        alive.add(effect.id);
        let group = effectEls.get(effect.id);
        if (!group) {
          group = [];
          for (let i = 0; i < 9; i++) {
            const drop = document.createElement('div');
            drop.className = 'drop';
            els.fx.appendChild(drop);
            group.push(drop);
          }
          effectEls.set(effect.id, group);
        }
        group.forEach((drop, i) => {
          const angle = scatter(effect.seed, i * 2) * Math.PI * 2;
          const speed = 60 + scatter(effect.seed, i * 2 + 1) * 120;
          const dx = Math.cos(angle) * speed * age;
          const dy = Math.sin(angle) * speed * age * 0.7 + 260 * age * age;
          drop.style.transform = `translate(${effect.x + dx}px, ${effect.y + dy}px)`;
          drop.style.opacity = String(1 - age / SPLASH_SECONDS);
        });
      }
    }
    for (const [id, el] of effectEls) {
      if (!alive.has(id)) {
        if (Array.isArray(el)) el.forEach((drop) => drop.remove());
        else el.remove();
        effectEls.delete(id);
      }
    }
  }

  function drawWordBar(state) {
    const word = pathWord(state.path);
    const bar = els.currentWord;
    if (state.path.length === 0) {
      bar.textContent = 'Drag across letters to spell a word';
      bar.className = 'empty';
      els.wordPoints.textContent = '';
      els.wordHint.textContent = 'Three letters or more';
      return;
    }
    bar.textContent = word;
    const lower = word.toLowerCase();
    const already = state.found.some((entry) => entry.word === lower);
    if (word.length >= 3 && isWord(word) && !already) {
      bar.className = 'good';
      els.wordPoints.textContent = `+${scorePath(state.path, streakMultiplier(state.streak))}`;
      els.wordHint.textContent = 'A word! Let go to play it';
    } else if (already) {
      bar.className = 'bad';
      els.wordPoints.textContent = '';
      els.wordHint.textContent = 'Already found this round';
    } else if (hasPrefix(word)) {
      bar.className = '';
      els.wordPoints.textContent = '';
      els.wordHint.textContent = word.length < 3 ? 'Keep going…' : 'Not a word yet — keep going';
    } else {
      bar.className = 'bad';
      els.wordPoints.textContent = '';
      els.wordHint.textContent = 'No word starts like that';
    }
  }

  function drawPanel(state) {
    els.score.textContent = String(state.score);
    els.streak.textContent = `×${streakMultiplier(state.streak)}`;
    els.tideFill.style.transform = `scaleX(${Math.min(1, Math.max(0, state.tide))})`;
    els.tideFill.classList.toggle('danger', state.tide > 0.72);
    els.tideText.textContent = `Tide ${Math.round(state.tide * 100)}%`;
    els.bestWord.textContent = state.bestWord ? state.bestWord.word.toUpperCase() : '—';
    els.wordsCount.textContent = String(state.found.length);
    const signature = state.found.map((entry) => entry.word).join(',');
    if (signature !== lastFoundSignature) {
      lastFoundSignature = signature;
      els.foundList.innerHTML = '';
      if (state.found.length === 0) {
        const li = document.createElement('li');
        li.className = 'empty';
        li.textContent = 'No words yet. The tide is patient, for now.';
        els.foundList.appendChild(li);
      } else {
        for (const entry of [...state.found].reverse().slice(0, 9)) {
          const li = document.createElement('li');
          const word = document.createElement('span');
          word.textContent = entry.word.toUpperCase();
          const pts = document.createElement('span');
          pts.className = 'pts';
          pts.textContent = `+${entry.points}`;
          li.append(word, pts);
          els.foundList.appendChild(li);
        }
      }
    }
    els.message.textContent = state.message.text;
    els.message.className = state.message.kind;
  }

  /** Paint one frame of the given state. */
  function draw(state) {
    const pathIndex = new Map(state.path.map((tile, i) => [tile.id, i]));
    const alive = new Set();
    for (const tile of state.board) {
      alive.add(tile.id);
      drawTile(tile, state, pathIndex.get(tile.id) ?? -1);
    }
    for (const tile of state.popping) {
      alive.add(tile.id);
      drawTile(tile, state, -1);
    }
    for (const [id, el] of tileEls) {
      if (!alive.has(id)) {
        el.remove();
        tileEls.delete(id);
      }
    }
    // Water height and wave drift, both from the game clock.
    els.water.style.transform = `translateY(${(1 - state.tide) * 100}%)`;
    els.water.classList.toggle('danger', state.tide > 0.72);
    const waveShift = -((state.time * 0.045) % 0.25) * 100;
    els.wave.style.transform = `translateX(${waveShift}%)`;
    // The coral line through the path's tile centers.
    const points = state.path.map((tile) => {
      const c = tileCenter(tile);
      return `${c.x},${c.y}`;
    }).join(' ');
    els.pathPolyline.setAttribute('points', points);
    drawEffects(state);
    drawWordBar(state);
    drawPanel(state);
  }

  /** The tile under a pointer event, or null when the pointer is off the tiles. */
  function tileFromEvent(event, board) {
    const rect = els.pool.getBoundingClientRect();
    const x = event.clientX - rect.left - geometry.pad;
    const y = event.clientY - rect.top - geometry.pad;
    const col = Math.floor(x / geometry.cell);
    const row = Math.floor(y / geometry.cell);
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return null;
    if (x - col * geometry.cell > geometry.tile || y - row * geometry.cell > geometry.tile) return null;
    return board[row * COLS + col] ?? null;
  }

  /** Fill the results sheet from a finished round. */
  function fillResults(state) {
    els.finalScore.textContent = String(state.score);
    els.finalBest.textContent = state.bestWord ? `${state.bestWord.word.toUpperCase()} (+${state.bestWord.points})` : '—';
    els.finalCount.textContent = String(state.found.length);
    els.finalStreak.textContent = String(state.bestStreak);
    els.finalRecord.textContent = String(state.record);
    els.resultsWords.innerHTML = '';
    const sorted = [...state.found].sort((a, b) => b.points - a.points);
    for (const entry of sorted) {
      const li = document.createElement('li');
      if (state.bestWord && entry.word === state.bestWord.word) li.className = 'best';
      const word = document.createElement('span');
      word.textContent = entry.word.toUpperCase();
      const pts = document.createElement('span');
      pts.className = 'pts';
      pts.textContent = `+${entry.points}`;
      li.append(word, pts);
      els.resultsWords.appendChild(li);
    }
    if (sorted.length === 0) {
      const li = document.createElement('li');
      li.textContent = 'No words this round. The pool keeps its secrets.';
      els.resultsWords.appendChild(li);
    }
  }

  return { draw, tileFromEvent, fillResults, tileCenter };
}
