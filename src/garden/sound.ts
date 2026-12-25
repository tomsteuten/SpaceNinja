/**
 * Sound, all optional: a voice reading the lines, birds by day, crickets by night and a rocket rumble.
 * Nothing plays until the first touch, because browsers do not allow it.
 */
import type { Friend } from './models';
import { createVoice } from './voice';

export interface Sound {
  /** Call from a touch or key press. */
  wake(): void;
  readonly on: boolean;
  toggle(): boolean;
  /** Read a line out, in place of any other. */
  say(text: string): void;
  hush(): void;
  readonly talking: boolean;
  /** Lines can be heard, so they last as long as the voice does. */
  readonly heard: boolean;
  chime(up: boolean): void;
  /** What a friend says when touched. */
  hello(who: Friend['voice']): void;
  /** `dayness` 0 to 1, `near` 1 in the garden and 0 in space, `thrust` 0 to 1. */
  update(dayness: number, near: number, thrust: number): void;
  pause(hidden: boolean): void;
}

export function createSound(): Sound {
  let on = true;
  let ctx: AudioContext | null = null;
  let master: GainNode, rumble: GainNode, crickets: GainNode, birds: GainNode, rumbleFilter: BiquadFilterNode;
  let nextBird = 0;
  const voice = createVoice();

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

  return {
    get on() { return on; },
    wake() {
      try { if (!ctx) build(); void ctx!.resume(); } catch { ctx = null; }
    },
    toggle() {
      on = !on;
      if (!on) voice.hush();
      if (ctx) master.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
      return on;
    },
    say(text) { if (on) voice.say(text); },
    hush() { voice.hush(); },
    get talking() { return voice.talking; },
    get heard() { return on && voice.able; },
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
    hello(who) {
      if (!ctx || !on) return;
      // Two barks, two rising notes, or three beeps: pitch from, pitch to, how long, how loud.
      const [type, notes] = ({
        dog: ['sawtooth', [[520, 240, 0.11, 0.1], [600, 260, 0.13, 0.12]]],
        child: ['triangle', [[520, 700, 0.14, 0.14], [700, 1050, 0.2, 0.14]]],
        rover: ['square', [[880, 880, 0.08, 0.035], [1175, 1175, 0.08, 0.035], [1480, 1320, 0.16, 0.035]]],
      } as const)[who];
      notes.forEach(([from, to, long, loud], i) => {
        const t = ctx!.currentTime + i * 0.19, o = ctx!.createOscillator(), soft = ctx!.createBiquadFilter(), g = ctx!.createGain();
        o.type = type; soft.frequency.value = 1700;
        o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, t + long);
        o.connect(soft).connect(g).connect(master); o.start(t); o.stop(t + long + 0.02);
      });
    },
    update(dayness, near, thrust) {
      if (!ctx) return;
      const t = ctx.currentTime;
      // Quieter under the voice.
      const under = voice.talking ? 0.4 : 1;
      rumble.gain.setTargetAtTime(thrust * 0.9 * under, t, 0.12);
      rumbleFilter.frequency.setTargetAtTime(140 + 420 * thrust * near, t, 0.2);
      crickets.gain.setTargetAtTime((1 - dayness) * near * under, t, 0.4);
      birds.gain.setTargetAtTime(dayness * near * under, t, 0.4);
      if (on && dayness * near > 0.5 && t > nextBird) { chirp(ctx); nextBird = t + 1.5 + Math.random() * 4; }
    },
    pause(hidden) {
      if (hidden) { voice.hush(); void ctx?.suspend(); } else void ctx?.resume();
    },
  };
}
