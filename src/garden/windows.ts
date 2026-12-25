/**
 * The goal, for a child who cannot read: a row of little windows on the map, one for each world to bring
 * a morning to. Night inside until then, with the Sun up after. At the end of the row is the house, which
 * is the way home at any time and shines when it is the last thing to do. The same window is by the
 * world's name.
 */
import housePicture from '../pictures/house.svg?raw';
import { LANDINGS } from '../space/landings';
import { worldOf } from '../space/worlds';
import { GOALS, HOME, isReady } from './goal';

export function windowPicture(id: string): string {
  const { ground, sky } = LANDINGS[id]!.window;
  return `<svg class="window" viewBox="0 0 48 48" style="--sky:${sky}"><rect class="night" width="48" height="48"/><rect class="day" width="48" height="48"/>
    <g class="stars" fill="#fff"><circle cx="13" cy="15" r="1.9"/><circle cx="25" cy="9" r="1.5"/><circle cx="36" cy="18" r="1.9"/><circle cx="24" cy="21" r="1.2"/></g>
    <g class="sun"><circle cx="17" cy="21" r="14" fill="#ffd24a" opacity=".4"/><circle cx="17" cy="21" r="10" fill="#ffd93b"/></g>
    <path class="land" d="M-2 34Q12 28 24 32T50 27V50H-2Z" fill="${ground}"/></svg>`;
}

export interface Windows {
  house: HTMLButtonElement;
  /** Light the windows of the worlds in `lit`. Those that were dark show their Sun coming up. */
  light(lit: ReadonlySet<string>): void;
  /** Point the row out while the words are about it. */
  wave(): void;
}

export function createWindows(row: HTMLElement, go: (id: string) => void, home: () => void): Windows {
  const panes = GOALS.map((id) => {
    const b = row.appendChild(document.createElement('button'));
    b.type = 'button';
    b.innerHTML = windowPicture(id);
    b.addEventListener('click', () => go(id));
    return { id, b };
  });
  const house = row.appendChild(document.createElement('button'));
  house.id = 'house';
  house.type = 'button';
  house.innerHTML = `<i></i>${housePicture}`;
  house.setAttribute('aria-label', 'Fly home to the garden');
  house.addEventListener('click', home);
  return {
    house,
    light(lit) {
      for (const { id, b } of panes) {
        b.classList.toggle('lit', lit.has(id));
        b.setAttribute('aria-label', `${worldOf(id).name}: ${lit.has(id) ? 'it is morning' : 'still dark'}`);
      }
      house.classList.toggle('lit', lit.has(HOME));
      house.classList.toggle('next', isReady(lit));
    },
    wave() { row.classList.remove('wave'); void row.offsetWidth; row.classList.add('wave'); },
  };
}
