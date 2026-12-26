/**
 * The three things to do beside Earth, as three round pictures in a row, and after them the way out to the map. For a
 * child who cannot read: the one that is open has a blue ring, and one that has been done shines.
 */
import planetPicture from '../pictures/planet.svg?raw';
import type { Mode } from './letgo';
import { PICTURES } from './goal';

const RAYS = Array.from({ length: 8 }, (_, i) => `<path d="M0-12V-15" transform="rotate(${i * 45})" stroke="#ffc531" stroke-width="3" stroke-linecap="round"/>`).join('');
const DRAWN: Record<Mode, { name: string; art: string }> = {
  // Earth, one half dark, with an arrow round it.
  turn: { name: 'Turn Earth', art: `<circle cx="24" cy="26" r="13" fill="#2f86e8"/><path d="M20 15q7 1 6 6t-7 5q-5 0-6-5 2-5 7-6ZM27 29q6-2 7 2t-5 6q-4-3-2-8Z" fill="#59b84a"/><path d="M24 13a13 13 0 0 0 0 26Z" fill="#101c4a" opacity=".72"/>
    <path d="M9 17A18 18 0 0 1 38 14" fill="none" stroke="#fffdf6" stroke-width="4" stroke-linecap="round"/><path d="M41 20 32 16l9-8Z" fill="#fffdf6" transform="rotate(12 38 14)"/>` },
  // Thin, half and full.
  moon: { name: 'The Moon', art: `<circle cx="24" cy="24" r="14" fill="#4b5788"/><path d="M24 10a14 14 0 0 1 0 28 19 19 0 0 0 0-28Z" fill="#fff3c9"/><g fill="#fff"><circle cx="8" cy="14" r="1.6"/><circle cx="13" cy="37" r="1.3"/><circle cx="41" cy="9" r="1.4"/></g>` },
  // A cake with the Sun behind it: once round is a birthday.
  year: { name: 'A year', art: `<g transform="translate(24 17)"><circle r="8.5" fill="#ffc531"/>${RAYS}</g><path d="M11 29q0-4 4-4h18q4 0 4 4v11H11Z" fill="#ff8fb0"/><path d="M11 29q0-4 4-4h18q4 0 4 4v2q-3 4-6.500 0-3.200 4-6.500 0-3.300 4-6.500 0-3.500 4-6.500 0Z" fill="#fffdf6"/><path d="M24 25v-7" stroke="#2f86e8" stroke-width="3"/><path d="M24 11q3 3 0 6-3-3 0-6Z" fill="#ff7a1a"/>` },
};

export interface Pictures {
  buttons: Record<Mode, HTMLButtonElement>;
  map: HTMLButtonElement;
  dress(o: { lit: ReadonlySet<Mode>; open: Mode; next: Mode | 'map' | null }): void;
}

export function createPictures(row: HTMLElement, choose: (mode: Mode) => void, map: () => void): Pictures {
  const make = (name: string, art: string, go: () => void) => {
    const b = row.appendChild(document.createElement('button'));
    b.type = 'button';
    b.innerHTML = art;
    b.setAttribute('aria-label', name);
    b.addEventListener('click', go);
    return b;
  };
  const buttons = Object.fromEntries(PICTURES.map((id) => [id, make(DRAWN[id].name, `<svg viewBox="0 0 48 48"><rect width="48" height="48" fill="#1a2658"/>${DRAWN[id].art}</svg>`, () => choose(id))])) as Pictures['buttons'];
  const out = make('The map of all the worlds', planetPicture, map);
  out.id = 'map';
  return {
    buttons, map: out,
    dress({ lit, open, next }) {
      for (const id of PICTURES) {
        const b = buttons[id];
        b.classList.toggle('lit', lit.has(id));
        b.classList.toggle('open', open === id);
        b.classList.toggle('next', next === id);
        b.setAttribute('aria-pressed', String(open === id));
      }
      out.classList.toggle('next', next === 'map');
    },
  };
}
