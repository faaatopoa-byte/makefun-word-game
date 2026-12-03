// Sound, synthesized live with WebAudio: no audio files anywhere. A splashy pop for a good
// word (its pitch climbs with the streak), a low thud for a dud, a warning chirp when the
// water runs high, and a short jingle when the round ends. Browsers only allow sound after
// the player has touched the page, so the context wakes on the first interaction.

let context = null;
let master = null;
let enabled = true;
let lastWarningAt = -10;

/** Wake the audio context on the first user gesture; safe to call again. */
export function wakeAudio() {
  if (context !== null) {
    if (context.state === 'suspended') context.resume();
    return;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  context = new AudioCtor();
  master = context.createGain();
  master.gain.value = 0.5;
  master.connect(context.destination);
}

/** Turn all sound on or off; returns the new state. */
export function setSoundEnabled(on) {
  enabled = on;
  return enabled;
}

/** Whether sound is currently on. */
export function soundEnabled() {
  return enabled;
}

/** One shaped tone: frequency glides from `from` to `to` over `seconds`, with a soft envelope. */
function tone(from, to, seconds, type, volume, delay = 0) {
  if (!enabled || context === null) return;
  const start = context.currentTime + delay;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), start + seconds);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  osc.connect(gain);
  gain.connect(master);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

/** A short burst of filtered noise: the splash under the pop. */
function splash(seconds, volume, delay = 0) {
  if (!enabled || context === null) return;
  const start = context.currentTime + delay;
  const length = Math.max(1, Math.floor(context.sampleRate * seconds));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1400;
  filter.Q.value = 0.8;
  const gain = context.createGain();
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start(start);
}

/** A tile joins the path: a tiny tick that rises as the word grows. */
export function playTileTick(pathLength) {
  tone(320 + pathLength * 40, 380 + pathLength * 40, 0.07, 'sine', 0.12);
}

/** A word lands: splash plus a pop whose pitch climbs with the streak. */
export function playWordPop(streak, wordLength) {
  const base = 420 + Math.min(streak, 8) * 45 + wordLength * 12;
  splash(0.22, 0.35);
  tone(base, base * 1.6, 0.16, 'triangle', 0.3);
  tone(base * 2, base * 2.4, 0.1, 'sine', 0.12, 0.03);
  if (wordLength >= 6) tone(base * 1.5, base * 2.2, 0.22, 'triangle', 0.2, 0.08);
}

/** A dud word: a low, flat thud. */
export function playDud() {
  tone(160, 90, 0.2, 'square', 0.12);
  tone(110, 70, 0.24, 'sine', 0.2, 0.02);
}

/** The word was already found: two soft knocks. */
export function playAlreadyFound() {
  tone(300, 260, 0.09, 'triangle', 0.16);
  tone(300, 260, 0.09, 'triangle', 0.16, 0.12);
}

/** The water is high: a warning chirp, at most once every few seconds. */
export function playTideWarning(nowSeconds) {
  if (nowSeconds - lastWarningAt < 4) return;
  lastWarningAt = nowSeconds;
  tone(880, 880, 0.09, 'sine', 0.14);
  tone(880, 880, 0.09, 'sine', 0.14, 0.14);
}

/** Round over: a falling three-note jingle, the tide settling. */
export function playRoundEnd() {
  tone(523, 523, 0.18, 'triangle', 0.22);
  tone(392, 392, 0.18, 'triangle', 0.22, 0.16);
  tone(262, 262, 0.34, 'triangle', 0.24, 0.32);
  splash(0.5, 0.18, 0.1);
}

/** A button press: a soft click. */
export function playClick() {
  tone(600, 500, 0.05, 'sine', 0.1);
}
