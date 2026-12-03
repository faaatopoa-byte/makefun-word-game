// The screenshot scenes behind ?shot=cover|howto|bigword|results. Each one plays the real
// game forward from a fresh round: an autopilot finds genuine words with the board solver
// and plays them through the same path builder a mouse uses, and the two staged words are
// planted as board letters and then spelled tile by tile through that builder. Nothing is
// drawn by hand; a scene is a moment a short game really reaches, and the same seed always
// stages the same frame.

import { findBestWord, findPathForWord, plantLetter } from './grid.js';

/** Play the best word the solver can find, through the real path builder. Staged scenes
 * prefer listed words over generated endings, so the found list reads naturally. */
function playSolverWord(game) {
  const found = new Set(game.state.found.map((entry) => entry.word));
  const best = findBestWord(game.state.board, found, 3, true) ?? findBestWord(game.state.board, found);
  if (!best) return null;
  game.builder.beginPath(best.path[0]);
  for (const tile of best.path.slice(1)) game.builder.extendPathTo(tile);
  game.builder.submitPath();
  return best.word;
}

/** Plant a word's letters along a snake of cells, then spell it through the path builder. */
function spellPlantedWord(game, word, cells) {
  cells.forEach(([col, row], i) => plantLetter(game.state.board, col, row, word[i]));
  const path = findPathForWord(game.state.board, word);
  if (!path) return false;
  game.builder.beginPath(path[0]);
  for (const tile of path.slice(1)) game.builder.extendPathTo(tile);
  return true;
}

/** Cover: mid-round, LAGOON being spelled, streak ×3 ready, tide partway up. */
function stageCover(game) {
  game.startRound();
  playSolverWord(game);
  game.advanceTime(0.6);
  playSolverWord(game);
  game.advanceTime(30);
  spellPlantedWord(game, 'LAGOON', [[1, 1], [2, 1], [3, 1], [3, 2], [2, 2], [1, 2]]);
  game.advanceTime(0.35);
}

/** Big word: STARFISH has just popped — splashes flying, points floating, tiles raining. */
function stageBigWord(game) {
  game.startRound();
  playSolverWord(game);
  game.advanceTime(0.6);
  playSolverWord(game);
  game.advanceTime(0.6);
  playSolverWord(game);
  game.advanceTime(34);
  const spelled = spellPlantedWord(game, 'STARFISH', [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1], [2, 1], [1, 1], [1, 2]]);
  if (spelled) game.builder.submitPath();
  game.advanceTime(0.14);
}

/** Results: a full round played out until the tide takes the pool. */
function stageResults(game) {
  game.startRound();
  for (let i = 0; i < 8; i++) {
    if (!playSolverWord(game)) break;
    game.advanceTime(5);
  }
  for (let i = 0; i < 600 && game.state.screen === 'play'; i++) {
    game.advanceTime(0.5);
  }
  game.advanceTime(0.4);
}

/** Stage the named scene on the game. Unknown names fall back to the title screen. */
export function stageShot(name, game) {
  if (name === 'cover') stageCover(game);
  else if (name === 'bigword') stageBigWord(game);
  else if (name === 'results') stageResults(game);
  else {
    game.setScreen('title');
    game.advanceTime(2.4);
  }
}
