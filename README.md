[![make.fun · u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/faaatopoa-byte/makefun-word-game/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)
[![reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/faaatopoa-byte/makefun-word-game/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01)

# Tidepool Words

A word game in a rock pool. The tide rises the whole round. Every word you find pushes it back down.

You drag across letter tiles that touch each other, diagonals included, to spell a word of three letters or more. Let go and the word pops in a splash. The tiles above fall in, fresh letters rain down, and the water drops a little. Play a dud and the tiles shake, the streak breaks, and the tide keeps coming. When the pool fills, the round ends and you get your score, your best word, and every word you found.

Scoring rewards nerve. Rare letters carry bigger numbers, long words multiply hard (eight letters pays eight times the letters), and words found back to back build a streak bonus that climbs to ×8. A short safe word buys a little time. A long one buys a lot, if you can spot it while the water is at your ankles.

The pool is dealt fresh each round with a vowel guarantee and at least one five-letter word hiding in it, so a round never starts dead. The dictionary holds about two thousand common words and accepts their regular endings too, so "splashes" and "tided" count. Sounds are synthesized with WebAudio: a splash and pop for good words, the pop rising in pitch as your streak grows, a thud for duds, a chirp when the water runs high. There are no audio files, no images, and no libraries. The whole game is DOM, CSS, and arithmetic.

## Controls

- Mouse: drag across tiles to build a word, drag back to undo a tile, let go to play it
- Keyboard: type letters to extend the path, Backspace steps back, Enter plays
- Esc clears the path, P pauses

## Run it

Open `game/index.html` in a desktop browser, or serve the folder:

```
node serve.ts
```

then visit http://localhost:8080. Everything runs offline from the files in `game/`.

## Layout

- `game/src/grid.js` the pool: letter dealing, paths, scoring, collapse and refill, the word solver
- `game/src/words.js` the dictionary and its regular endings
- `game/src/input.js` mouse drags and typed letters building one shared path
- `game/src/render.js` tiles, water, path line, splashes, panels
- `game/src/audio.js` synthesized pops, splashes, thuds and jingles
- `game/src/shots.js` the deterministic scenes behind the screenshots
- `game/src/main.js` screens, the tide, judging played words
- `main.ts` hands the game in: copies `game/` and `screenshots/` out and writes the dossier

Built for the make.fun word game bounty. MIT licensed.
