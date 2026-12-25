/**
 * The window beside Earth: what is seen from the garden at this very moment, with a tail to the house it is seen
 * from. The picture is drawn small on the game's own canvas and copied out, before the big picture is drawn over it.
 */
import type { Box } from './letgo';
import housePicture from '../pictures/house.svg?raw';

type Point = { x: number; y: number };
export interface Pane {
  button: HTMLButtonElement;
  /** Copy the corner of the game's canvas that the garden has just been drawn in. */
  take(from: HTMLCanvasElement, w: number, h: number, ratio: number): void;
  place(box: Box | null, house: Point, tail: number, w: number, h: number): void;
}

export function createPane(): Pane {
  const button = document.querySelector<HTMLButtonElement>('#pane')!, picture = button.querySelector('canvas')!, beam = document.querySelector<SVGElement>('#beam')!;
  button.insertAdjacentHTML('beforeend', `<i>${housePicture}</i>`);
  const ink = picture.getContext('2d', { alpha: false })!, tip = beam.querySelector('polygon')!;
  return {
    button,
    take(from, w, h, ratio) {
      const pw = Math.max(1, Math.round(w * ratio)), ph = Math.max(1, Math.round(h * ratio));
      if (picture.width !== pw || picture.height !== ph) { picture.width = pw; picture.height = ph; }
      ink.drawImage(from, 0, from.height - ph, pw, ph, 0, 0, pw, ph);
    },
    place(box, house, tail, w, h) {
      button.hidden = !box;
      beam.style.opacity = String(box ? tail : 0);
      if (!box) return;
      Object.assign(button.style, { transform: `translate(${box.x}px, ${box.y}px)`, width: `${box.w}px`, height: `${box.h}px` });
      // From the house to the nearest edge of the window, as on a speech bubble: up to it, not over it.
      const px = Math.min(Math.max(house.x, box.x + 34), box.x + box.w - 34), py = Math.min(Math.max(house.y, box.y + 34), box.y + box.h - 34);
      const across = Math.max(box.x - house.x, house.x - box.x - box.w) > Math.max(box.y - house.y, house.y - box.y - box.h);
      const ends = across ? [[px, py - 14], [px, py + 14]] : [[px - 14, py], [px + 14, py]];
      beam.style.clipPath = `path(evenodd, "M0 0H${w}V${h}H0Z M${box.x} ${box.y}h${box.w}v${box.h}h${-box.w}Z")`;
      tip.setAttribute('points', `${house.x},${house.y} ${ends.join(' ')}`);
    },
  };
}
