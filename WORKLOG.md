# Worklog — Tidepool Words

Built 3 December 2026 for the make.fun bounty "Build a Word Game People Want to Play"
(`u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01`).

## What was built

- A complete word game in plain DOM/CSS/JS, no libraries and no network requests:
  title and how-to-play screen, a 6×6 letter pool, drag and keyboard word building,
  a rising tide that ends the round, streak scoring, pause, and a results screen.
- `game/src/words.js` carries the dictionary: common English words in themed lists,
  plus regular -s/-es/-ed/-ing/-er/-est endings generated from each base word.
- `game/src/grid.js` deals boards with a vowel floor and a guaranteed five-letter
  word, scores paths (letters × length bonus × streak), and collapses/refills the
  pool after each played word. Its solver also powers the screenshot autopilot.
- Sound is WebAudio only: splash and pop on good words (pitch climbs with the
  streak), a thud on duds, a warning chirp at high tide, a jingle at round end.
- Screenshots are staged by `game/src/shots.js` through `?shot=` scenes that play
  the real game with a fixed seed: solver words through the real path builder, and
  LAGOON / STARFISH planted as board letters then spelled tile by tile.

## Checks run before handing in

- `MAKEFUN_OUTPUT_DIR=out node main.ts` run twice: byte-identical dossier output.
- Headless Chrome play-through: title to Play, a word by mouse drag, a word by
  keyboard, a dud word rejected, tide filling to the results screen, Play again.
  Zero JavaScript errors.
- All four screenshots viewed at full size and the cover at 768×480 for legibility.
