/**
 * The device's own voice, reading every line until the real recordings are made. One voice, chosen
 * once, so a trip never sounds like two people. Without one the game stays quiet and the pictures do it.
 */
type Heard = Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService' | 'default'>;

/** Apple's joke voices, and the robots of last resort. */
const ODD = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|fred|good news|jester|junior|organ|ralph|superstar|trinoids|whisper|wobble|zarvox|espeak|compact|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;

/** The kindest English voice there is: British if possible, natural if possible, never a joke one unless alone. */
export function pickVoice<T extends Heard>(voices: readonly T[], online = true): T | null {
  const score = (v: T) =>
    (/^en[-_]GB/i.test(v.lang) ? 40 : /^en[-_](IE|AU|NZ|ZA)/i.test(v.lang) ? 15 : 0)
    + (/natural|neural|premium|enhanced/i.test(v.name) ? 30 : /google/i.test(v.name) ? 15 : 0)
    + (v.default ? 2 : 0) + (v.localService ? 5 : online ? 0 : -200) - (ODD.test(v.name) ? 100 : 0);
  return voices.filter((v) => /^en/i.test(v.lang)).sort((a, b) => score(b) - score(a))[0] ?? null;
}

/** Roughly how long a line takes to hear or to look at, in seconds. */
export const lineSeconds = (text: string) => 1.2 + text.split(/\s+/).length * 0.4;

export interface Voice {
  /** Must first be called from a touch, or browsers keep it silent. */
  say(text: string): void;
  hush(): void;
  /** A line is still being read. */
  readonly talking: boolean;
  /** This device has a voice at all. */
  readonly able: boolean;
}

export function createVoice(): Voice {
  const synth = typeof SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : undefined;
  let chosen: SpeechSynthesisVoice | null = null;
  const choose = () => { chosen ??= pickVoice(synth?.getVoices() ?? [], navigator.onLine); };
  choose();
  synth?.addEventListener?.('voiceschanged', choose); // some browsers list them late
  // Kept, because some browsers forget to say when a line nobody holds on to has ended.
  let line: SpeechSynthesisUtterance | null = null, until = 0, soon = 0;
  const hush = () => {
    clearTimeout(soon);
    line = null;
    if (synth && (synth.speaking || synth.pending)) synth.cancel();
  };
  return {
    say(text) {
      if (!synth) return;
      const busy = synth.speaking || synth.pending;
      hush();
      choose();
      const now = line = new SpeechSynthesisUtterance(text);
      now.lang = chosen?.lang.replace('_', '-') ?? 'en-GB';
      if (chosen) now.voice = chosen;
      now.rate = 0.9; now.pitch = 1.05;
      now.onend = now.onerror = () => { if (line === now) line = null; };
      // Never wait for ever on a voice that does not report back.
      until = performance.now() + lineSeconds(text) * 1800 + 1500;
      // Straight after a cancel some browsers drop the next line; otherwise speak at once, inside the touch.
      if (busy) soon = window.setTimeout(() => synth.speak(now), 80); else synth.speak(now);
    },
    hush,
    get talking() { return this.able && !!line && performance.now() < until; },
    get able() { return !!synth?.getVoices().length; },
  };
}
