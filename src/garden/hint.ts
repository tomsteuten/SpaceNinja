/**
 * Showing instead of telling: a dotted path for the Sun with an arrow at the end, a hand that pulls it
 * along, and the same hand tapping whatever is to be tapped. For a child who cannot read the words.
 */
import handPicture from '../pictures/hand.svg?raw';

type Point = { x: number; y: number };
export type Pointing = { held: boolean } & (
  | { at: 'sun'; /** From the Sun, or from where it will rise. */ path: Point[]; day: boolean }
  | ({ at: 'start' | 'button' | 'house' | 'more' | 'back' | 'world'; r: number } & Point)
  | ({ at: 'look'; wide: number } & Point));

export interface Show { every: number; from: number; to: number; day: number; dark: number }

const ease = (k: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (k - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How much of one pull is done, 0 to 1, this far into it. */
export const pulled = (clock: number, show: Show) => ease(clock % show.every, show.from, show.to);

export interface Hint {
  point(what: Pointing | null): void;
  /** Start the hand's show again from the beginning. */
  replay(): void;
  tick(dt: number): void;
  /** Hours the hand has pulled the Sun since the last tick. */
  pull(day: boolean): number;
}

export function createHint(show: Show): Hint {
  const box = document.getElementById('hint')!;
  box.innerHTML = `<svg id="path"><polyline class="edge"/><polyline class="dots"/><path d="M-20-19 17 0-20 19-12 0Z"/></svg><i id="ring"></i><div id="hand"><div>${handPicture}</div></div>`;
  const svg = box.querySelector<SVGElement>('#path')!, lines = box.querySelectorAll('polyline'), arrow = svg.querySelector('path')!;
  const ring = box.querySelector<HTMLElement>('#ring')!, hand = box.querySelector<HTMLElement>('#hand')!;
  let clock = 0, before = 0;
  const put = (el: HTMLElement, x: number, y: number, turn = '') => { el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ${turn}`; };
  /** Fingertip at the point; the other way round near the left edge, so the hand stays in the picture. */
  const reach = (x: number, y: number) => put(hand, x, y, x < 66 ? 'scaleX(-1)' : '');

  return {
    replay() { clock = before = 0; },
    tick(dt) { before = clock; clock += dt; },
    pull(day) {
      const hours = day ? show.day : show.dark;
      return Math.max(0, pulled(clock, show) - (clock % show.every < before % show.every ? 0 : pulled(before, show))) * hours;
    },
    point(what) {
      const at = what?.at ?? '';
      if (box.dataset.at !== at) box.dataset.at = at;
      hand.hidden = !what || what.held;
      if (!what) return;
      if (what.at === 'sun') {
        const { path } = what, end = path[path.length - 1]!, prior = path[path.length - 3]!;
        const long = path.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - path[i - 1]!.x, p.y - path[i - 1]!.y) : 0), 0);
        svg.style.opacity = String(ease(long, 30, 80));
        const points = path.slice(0, -1).map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
        lines.forEach((l) => l.setAttribute('points', points));
        arrow.setAttribute('transform', `translate(${end.x.toFixed(1)} ${end.y.toFixed(1)}) rotate(${((Math.atan2(end.y - prior.y, end.x - prior.x) * 180) / Math.PI).toFixed(1)})`);
        const k = clock % show.every;
        // By day it holds the Sun itself; in the dark it shows the way the Sun will come.
        const along = what.day ? 0 : pulled(clock, show) * (path.length - 1) * 0.6, i = Math.floor(along), a = path[i]!, b = path[i + 1] ?? a;
        reach(a.x + (b.x - a.x) * (along - i), a.y + (b.y - a.y) * (along - i));
        hand.style.opacity = String(ease(k, 0, 0.35) * (1 - ease(k, show.to + 0.2, show.to + 0.7)));
        hand.classList.toggle('grab', k > show.from - 0.15 && k < show.to + 0.1);
        return;
      }
      hand.style.opacity = '1';
      hand.classList.remove('grab');
      if (what.at === 'look') { reach(what.x + (pulled(clock, show) - 0.5) * what.wide, what.y); return; }
      if (what.at !== 'world' && what.at !== 'start') {
        // From whichever side has room, up to its edge, so its picture is never covered.
        const way = innerWidth - what.x - what.r < 84 ? 1 : -1;
        put(hand, what.x - way * what.r * 0.8, what.y, `rotate(${way * 90}deg)`);
        return;
      }
      put(hand, what.x + what.r * 0.5, what.y + what.r * 0.5);
      if (what.at === 'world') {
        put(ring, what.x, what.y);
        ring.style.setProperty('--r', `${Math.max(30, what.r + 14).toFixed(1)}px`);
      }
    },
  };
}
