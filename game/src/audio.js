// Tiny synthesised sounds (WebAudio, no files): a blip when a part lands, a thud on a
// hard hit, a boom for the bomb, a little fanfare when the star is reached. Silent
// until the first click, and never fatal when audio is unavailable.
let ctx = null;
let muted = false;

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function ac() {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq, dur, type, gain, slideTo) {
  const c = ac();
  if (!c) return;
  try {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    g.gain.setValueAtTime(gain || 0.08, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + dur);
  } catch {
    // A sound is never worth breaking the game over.
  }
}

function noise(dur, gain, low) {
  const c = ac();
  if (!c) return;
  try {
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = low || 900;
    const g = c.createGain();
    g.gain.value = gain || 0.15;
    src.connect(filter).connect(g).connect(c.destination);
    src.start();
  } catch {
    // See tone().
  }
}

export function soundPlace() {
  tone(520, 0.07, 'triangle', 0.06, 760);
}

export function soundThud(hard) {
  noise(0.09, hard ? 0.16 : 0.07, hard ? 500 : 300);
}

export function soundBoom() {
  noise(0.5, 0.3, 420);
  tone(90, 0.45, 'sine', 0.22, 38);
}

export function soundStar() {
  if (typeof window === 'undefined') return;
  const notes = [523, 659, 784, 1047];
  notes.forEach((n, i) => {
    window.setTimeout(() => tone(n, 0.22, 'triangle', 0.09), i * 95);
  });
}

export function soundClick() {
  tone(880, 0.04, 'square', 0.03);
}
