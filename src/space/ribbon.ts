/** The row of worlds along the bottom, in order from the Sun, with a visited planet's moons beside it. */
import { mapUrl } from './system';
import { WORLDS, moonsOf, PLANETS, type World } from './worlds';
import earthUrl from './maps/earth-small.jpg';

export interface Ribbon { show(focus: World | null): void }

export function createRibbon(bar: HTMLElement, visit: (w: World) => void): Ribbon {
  const buttons = new Map<string, HTMLButtonElement>();
  const add = (w: World) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `world${w.parent ? ' moon' : ''}${w.rings === 'saturn' ? ' ringed' : ''}${w.id === 'sun' ? ' sun' : ''}`;
    b.dataset.world = w.id;
    b.setAttribute('aria-label', w.name);
    const ball = document.createElement('i');
    ball.style.backgroundImage = `url("${w.id === 'earth' ? earthUrl : mapUrl(w.id, true)}")`;
    b.append(ball);
    b.addEventListener('click', () => visit(w));
    bar.append(b);
    buttons.set(w.id, b);
  };
  for (const w of PLANETS) { add(w); moonsOf(w.id).forEach(add); }
  return {
    show(focus) {
      const family = focus ? focus.parent ?? focus.id : null;
      for (const w of WORLDS) {
        const b = buttons.get(w.id)!;
        if (w.parent) b.hidden = w.parent !== family;
        if (w === focus) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      }
      const here = focus && buttons.get(focus.id);
      if (here) bar.scrollTo({ left: here.offsetLeft + here.offsetWidth / 2 - bar.clientWidth / 2, behavior: 'smooth' });
    },
  };
}
