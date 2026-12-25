/**
 * Sound, all optional: the recorded voice, birds by day, crickets by night and a rocket rumble.
 * Nothing plays until the first touch, because browsers do not allow it.
 */
import earth from '../audio/recordings/arrival-earth.mp3';
import turning from '../audio/recordings/spin-intro-earth.mp3';
import sun from '../audio/recordings/arrival-sun.mp3';
import moon from '../audio/recordings/spin-moon.mp3';
import mars from '../audio/recordings/spin-mars.mp3';
import saturn from '../audio/recordings/spin-saturn.mp3';
import any from '../audio/recordings/home-any.mp3';

const LINES = { earth, turning, sun, moon, mars, saturn, any };
export type Line = keyof typeof LINES;

export interface Sound {
  /** Call from a touch or key press. */
  wake(): void;
  readonly on: boolean;
  toggle(): boolean;
  say(line: Line): void;
  /** The device's own voice, for words nobody has recorded. Only ever when asked for by a tap. */
  read(text: string): void;
  hush(): void;
  chime(up: boolean): void;
  /** `dayness` 0 to 1, `near` 1 in the garden and 0 in space, `thrust` 0 to 1. */
  update(dayness: number, near: number, thrust: number): void;
  pause(hidden: boolean): void;
}

export function createSound(): Sound {
  let on = true;
  let ctx: AudioContext | null = null;
  let master: GainNode, rumble: GainNode, crickets: GainNode, birds: GainNode, rumbleFilter: BiquadFilterNode;
  let nextBird = 0;
  const voice = new Audio();
  voice.preload = 'auto';
  let waiting: Line | null = null;

  const build = () => {
    ctx = new AudioContext();
    const c = ctx;
    const gain = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    master = gain(on ? 0.8 : 0, c.destination);
    rumble = gain(0, master); crickets = gain(0, master); birds = gain(0, master);

    const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const data = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) { last = last * 0.96 + (Math.random() * 2 - 1) * 0.16; data[i] = last; }
    const engine = c.createBufferSource();
    engine.buffer = noise; engine.loop = true;
    rumbleFilter = c.createBiquadFilter();
    rumbleFilter.type = 'lowpass'; rumbleFilter.frequency.value = 220;
    engine.connect(rumbleFilter).connect(rumble);
    engine.start();

    for (const [pitch, rate, level] of [[4300, 17, 0.018], [4750, 14, 0.012]] as const) {
      const tone = c.createOscillator(), trill = c.createOscillator(), burst = c.createOscillator();
      const a = gain(0, crickets), depth = gain(level, a.gain as unknown as AudioNode);
      const b = c.createGain(); b.gain.value = 0.5;
      tone.frequency.value = pitch; trill.frequency.value = rate; trill.type = 'square';
      burst.frequency.value = 0.7 + rate * 0.02; burst.connect(gain(0.5, b.gain as unknown as AudioNode));
      trill.connect(b).connect(depth);
      tone.connect(a);
      tone.start(); trill.start(); burst.start();
    }
  };

  const chirp = (c: AudioContext) => {
    const base = 2300 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + i * 0.13, o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(base * (1.15 + Math.random() * 0.3), t + 0.05);
      o.frequency.exponentialRampToValueAtTime(base * 0.9, t + 0.1);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 0.02); g.gain.linearRampToValueAtTime(0, t + 0.1);
      o.connect(g).connect(birds); o.start(t); o.stop(t + 0.12);
    }
  };

  const speak = (line: Line) => {
    window.speechSynthesis?.cancel();
    voice.src = LINES[line];
    voice.play().catch(() => { waiting = line; });
  };

  return {
    get on() { return on; },
    wake() {
      try { if (!ctx) build(); void ctx!.resume(); } catch { ctx = null; }
      if (waiting && on) { const line = waiting; waiting = null; speak(line); }
    },
    toggle() {
      on = !on;
      if (!on) { voice.pause(); waiting = null; window.speechSynthesis?.cancel(); }
      if (ctx) master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
      return on;
    },
    say(line) { if (on) speak(line); },
    read(text) {
      if (!on || typeof SpeechSynthesisUtterance !== 'function') return;
      voice.pause();
      speechSynthesis.cancel();
      const words = new SpeechSynthesisUtterance(text);
      words.lang = 'en-GB'; words.rate = 0.9;
      speechSynthesis.speak(words);
    },
    hush() { voice.pause(); waiting = null; window.speechSynthesis?.cancel(); },
    chime(up) {
      if (!ctx || !on) return;
      const notes = up ? [523, 659, 784, 1047] : [784, 659, 523];
      notes.forEach((f, i) => {
        const t = ctx!.currentTime + i * 0.12, o = ctx!.createOscillator(), g = ctx!.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.9);
        o.connect(g).connect(master); o.start(t); o.stop(t + 1);
      });
    },
    update(dayness, near, thrust) {
      if (!ctx) return;
      const t = ctx.currentTime;
      rumble.gain.setTargetAtTime(thrust * 0.9, t, 0.12);
      rumbleFilter.frequency.setTargetAtTime(140 + 420 * thrust * near, t, 0.2);
      crickets.gain.setTargetAtTime((1 - dayness) * near, t, 0.4);
      birds.gain.setTargetAtTime(dayness * near, t, 0.4);
      if (on && dayness * near > 0.5 && t > nextBird) { chirp(ctx); nextBird = t + 1.5 + Math.random() * 4; }
    },
    pause(hidden) {
      if (hidden) { voice.pause(); window.speechSynthesis?.cancel(); void ctx?.suspend(); } else void ctx?.resume();
    },
  };
}
