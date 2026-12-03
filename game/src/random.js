// Seeded randomness. One small generator drives the whole game, so a seed always deals the
// same pool: screenshots, tests and replays all see the same letters.

/** A mulberry32 generator: tiny, fast, and good enough for letter rain. */
export function createRandom(seed) {
  let state = seed >>> 0;
  if (state === 0) state = 0x9e3779b9;
  return {
    /** The next float in [0, 1). */
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    /** A whole number in [0, bound). */
    int(bound) {
      return Math.floor(this.next() * bound);
    },
    /** One item of a list, picked evenly. */
    pick(list) {
      return list[this.int(list.length)];
    },
    /** One item of a weighted list of [item, weight] pairs. */
    weighted(pairs) {
      let total = 0;
      for (const pair of pairs) total += pair[1];
      let roll = this.next() * total;
      for (const pair of pairs) {
        roll -= pair[1];
        if (roll < 0) return pair[0];
      }
      return pairs[pairs.length - 1][0];
    },
  };
}
