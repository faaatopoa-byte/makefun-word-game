// Boot and the round's heartbeat: screens (title, play, pause, results), the rising tide,
// what a played word scores, and the wiring between input, rendering and sound. The pool's
// rules live in grid.js; this file runs the round around them.
//
// ?seed=N deals a fixed pool. ?shot=cover|howto|bigword|results (with &seed=N) stages a
// screenshot scene instead of starting the loop, paints it and sets window.__shotReady.

import { createRandom } from './random.js';
import {
  MIN_WORD, collapseBoard, dealBoard, pathWord, scorePath, streakMultiplier, tidePushback,
} from './grid.js';
import { isWord } from './words.js';
import { createPathBuilder, wirePointer } from './input.js';
import { createRenderer } from './render.js';
import {
  playAlreadyFound, playClick, playDud, playRoundEnd, playTileTick, playTideWarning,
  playWordPop, setSoundEnabled, soundEnabled, wakeAudio,
} from './audio.js';
import { stageShot } from './shots.js';

const TIDE_START = 0.08;
const TIDE_FLOOR = 0.03;
const RECORD_KEY = 'tidepool-words-best';
const MAX_FRAME = 0.05;
const STEP = 1 / 30;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const rng = createRandom(seed);

const els = {
  pool: document.getElementById('pool'),
  tiles: document.getElementById('tiles'),
  fx: document.getElementById('fx'),
  water: document.getElementById('water'),
  wave: document.querySelector('#water svg.wave'),
  pathline: document.getElementById('pathline'),
  pathPolyline: document.querySelector('#pathline polyline'),
  currentWord: document.getElementById('current-word'),
  wordPoints: document.getElementById('word-points'),
  wordHint: document.getElementById('word-hint'),
  message: document.getElementById('message'),
  score: document.getElementById('score'),
  streak: document.getElementById('streak'),
  tideFill: document.getElementById('tide-fill'),
  tideText: document.getElementById('tide-text'),
  bestWord: document.getElementById('best-word'),
  wordsCount: document.getElementById('words-count'),
  foundList: document.getElementById('found-list'),
  titleOverlay: document.getElementById('title-overlay'),
  pauseOverlay: document.getElementById('pause-overlay'),
  resultsOverlay: document.getElementById('results-overlay'),
  finalScore: document.getElementById('final-score'),
  finalBest: document.getElementById('final-best'),
  finalCount: document.getElementById('final-count'),
  finalStreak: document.getElementById('final-streak'),
  finalRecord: document.getElementById('final-record'),
  resultsWords: document.getElementById('results-words'),
  status: document.getElementById('status'),
};

const renderer = createRenderer(els);

function readRecord() {
  try {
    return Number.parseInt(window.localStorage.getItem(RECORD_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveRecord(value) {
  try {
    window.localStorage.setItem(RECORD_KEY, String(value));
  } catch {
    // Storage can be off; the record then lasts this visit only.
  }
}

const state = {
  screen: 'title',
  board: dealBoard(rng),
  path: [],
  popping: [],
  effects: [],
  score: 0,
  streak: 0,
  bestStreak: 0,
  tide: 0.2,
  roundTime: 0,
  time: 0,
  found: [],
  bestWord: null,
  record: readRecord(),
  message: { text: '', kind: '' },
};

let nextEffectId = 1;

function announce(text) {
  els.status.textContent = text;
}

function setMessage(text, kind = '') {
  state.message = { text, kind };
}

function setScreen(screen) {
  state.screen = screen;
  els.titleOverlay.classList.toggle('show', screen === 'title');
  els.pauseOverlay.classList.toggle('show', screen === 'paused');
  els.resultsOverlay.classList.toggle('show', screen === 'results');
}

/** Start a fresh round: new pool, empty score, tide back at the bottom. */
function startRound() {
  state.board = dealBoard(rng);
  state.path = [];
  state.popping = [];
  state.effects = [];
  state.score = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.tide = TIDE_START;
  state.roundTime = 0;
  state.found = [];
  state.bestWord = null;
  builder.clearPath();
  setMessage('The tide is coming in. Spell!');
  setScreen('play');
  announce('Round started. Drag across letters to spell a word.');
}

/** The tide's climb rate now: gentle at first, faster the longer the round runs. */
function tideRate() {
  return 0.008 + state.roundTime * 0.00008;
}

/** End the round: the pool is full. */
function endRound() {
  state.tide = 1;
  builder.clearPath();
  if (state.score > state.record) {
    state.record = state.score;
    saveRecord(state.record);
  }
  renderer.fillResults(state);
  setScreen('results');
  playRoundEnd();
  announce(`Round over. Final score ${state.score}.`);
}

/** Judge a played path: score it, pop it, or shake it off. */
function judgeWord(path) {
  if (state.screen !== 'play' || path.length === 0) return;
  const word = pathWord(path);
  const lower = word.toLowerCase();
  if (path.length < MIN_WORD) {
    setMessage('Words need at least three letters.', 'warn');
    return;
  }
  if (state.found.some((entry) => entry.word === lower)) {
    for (const tile of path) tile.rejectAt = state.time;
    setMessage(`${word} is already found. Find a new one!`, 'warn');
    playAlreadyFound();
    announce(`${word} already found.`);
    return;
  }
  if (!isWord(word)) {
    for (const tile of path) tile.rejectAt = state.time;
    state.streak = 0;
    setMessage(`Not a word — try again.`, 'bad');
    playDud();
    announce(`${word} is not a word.`);
    return;
  }
  const multiplier = streakMultiplier(state.streak);
  const points = scorePath(path, multiplier);
  state.score += points;
  state.streak += 1;
  state.bestStreak = Math.max(state.bestStreak, state.streak);
  state.found.push({ word: lower, points });
  if (state.bestWord === null || points > state.bestWord.points) {
    state.bestWord = { word: lower, points };
  }
  state.tide = Math.max(TIDE_FLOOR, state.tide - tidePushback(path.length));
  // Splashes on every popped tile, one floating score at the path's middle.
  let cx = 0;
  let cy = 0;
  for (const tile of path) {
    tile.popAt = state.time;
    state.popping.push(tile);
    const center = renderer.tileCenter(tile);
    cx += center.x;
    cy += center.y;
    state.effects.push({
      id: nextEffectId++, kind: 'splash', at: state.time,
      x: center.x - 14, y: center.y - 14, seed: tile.id * 31 + state.found.length,
    });
  }
  state.effects.push({
    id: nextEffectId++, kind: 'floater', at: state.time,
    x: cx / path.length - 14, y: cy / path.length - 48, text: `+${points}`,
  });
  const poppedIds = new Set(path.map((tile) => tile.id));
  state.board = collapseBoard(state.board, poppedIds, rng, state.time + 0.16);
  setMessage(
    multiplier > 1 ? `${word} +${points} · streak ×${multiplier}` : `${word} +${points}`,
    'good',
  );
  playWordPop(state.streak, path.length);
  announce(`${word}, plus ${points} points.`);
}

const builder = createPathBuilder({
  onPathChange(path) {
    state.path = path;
    if (path.length > 0) playTileTick(path.length);
  },
  onSubmit(path) {
    judgeWord(path);
  },
});

/** Advance the world by `seconds` in fixed steps: tide, warnings, effect cleanup. */
function advanceTime(seconds) {
  let remaining = seconds;
  while (remaining > 0) {
    const h = Math.min(STEP, remaining);
    remaining -= h;
    state.time += h;
    if (state.screen === 'play') {
      state.roundTime += h;
      state.tide += tideRate() * h;
      if (state.tide > 0.78) playTideWarning(state.time);
      if (state.tide >= 1) {
        endRound();
        break;
      }
    }
    state.popping = state.popping.filter((tile) => state.time - tile.popAt < 0.4);
    state.effects = state.effects.filter((effect) => state.time - effect.at < 1.3);
  }
}

function pauseGame() {
  if (state.screen !== 'play') return;
  builder.clearPath();
  setScreen('paused');
  announce('Paused.');
}

function resumeGame() {
  if (state.screen !== 'paused') return;
  setScreen('play');
  announce('Playing.');
}

/** The handles the screenshot scenes drive: the real game, staged deterministically. */
const game = {
  state,
  builder,
  renderer,
  startRound,
  advanceTime,
  setScreen,
  judgeWord,
  rng,
};

function runShot(name) {
  stageShot(name, game);
  let painted = 0;
  function paint() {
    renderer.draw(state);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  wirePointer(els.pool, builder, (event) => renderer.tileFromEvent(event, state.board), () => state.screen === 'play');

  document.getElementById('play-btn').addEventListener('click', () => { wakeAudio(); playClick(); startRound(); });
  document.getElementById('again-btn').addEventListener('click', () => { wakeAudio(); playClick(); startRound(); });
  document.getElementById('resume-btn').addEventListener('click', () => { playClick(); resumeGame(); });
  document.getElementById('restart-btn').addEventListener('click', () => { playClick(); startRound(); });
  document.getElementById('pause-btn').addEventListener('click', () => {
    playClick();
    if (state.screen === 'play') pauseGame();
    else if (state.screen === 'paused') resumeGame();
  });
  const soundBtn = document.getElementById('sound-btn');
  soundBtn.addEventListener('click', () => {
    wakeAudio();
    const on = setSoundEnabled(!soundEnabled());
    soundBtn.textContent = on ? 'Sound: on' : 'Sound: off';
    if (on) playClick();
  });
  document.addEventListener('pointerdown', wakeAudio, { once: true });

  document.addEventListener('keydown', (event) => {
    wakeAudio();
    const key = event.key;
    if (state.screen === 'title' || state.screen === 'results') {
      if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        startRound();
      }
      return;
    }
    if (state.screen === 'paused') {
      if (key === 'p' || key === 'P' || key === 'Escape' || key === 'Enter') resumeGame();
      return;
    }
    if (state.screen !== 'play') return;
    if (key === 'p' || key === 'P') {
      pauseGame();
    } else if (key === 'Escape') {
      if (state.path.length > 0) builder.clearPath();
      else pauseGame();
    } else if (key === 'Enter') {
      builder.submitPath();
    } else if (key === 'Backspace') {
      event.preventDefault();
      builder.stepBack();
    } else if (/^[a-zA-Z]$/.test(key)) {
      builder.typeLetter(state.board, key);
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.screen === 'play') pauseGame();
  });

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (state.screen === 'play' || state.screen === 'title' || state.screen === 'results') {
      advanceTime(dt);
    }
    renderer.draw(state);
  }
  setScreen('title');
  announce('Tidepool Words. Press Play to start.');
  requestAnimationFrame(frame);
}

// A handle for headless tests; the game itself never reads it.
window.__tidepool = game;

if (shotName) runShot(shotName);
else runGame();
