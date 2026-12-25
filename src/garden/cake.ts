/** The birthday at the place where a year begins and ends: a cake, with one more candle each time Earth comes round. */
import type { Birthday } from './beside';

const CANDLES = 5;
const candle = (x: number, extra = false) => `<g class="${extra ? 'extra' : 'candle'}" transform="translate(${x} 0)"><path d="M0 22v-11" stroke="${extra ? '#ffc531' : '#2f86e8'}" stroke-width="3.4"/><path d="M0 1.500q4 4 0 8.500-4-4.500 0-8.500Z" fill="#ff7a1a"/></g>`;

export function createCake() {
  const el = document.getElementById('cake')!;
  el.innerHTML = `<svg viewBox="0 0 64 56"><ellipse cx="32" cy="50" rx="31" ry="5" fill="#fffdf6"/><path d="M6 27q0-6 6-6h40q6 0 6 6v22H6Z" fill="#ff8fb0"/><path d="M6 27q0-6 6-6h40q6 0 6 6v4q-4.300 6-8.600 0-4.300 6-8.600 0-4.300 6-8.700 0-4.300 6-8.700 0-4.300 6-8.700 0-4.300 6-8.700 0Z" fill="#fffdf6"/>${Array.from({ length: CANDLES }, (_, i) => candle(12 + i * 8)).join('')}${candle(52, true)}</svg>`;
  return {
    place(b: Birthday | null) {
      el.hidden = !b;
      if (!b) return;
      el.style.width = `${b.size}px`;
      el.style.opacity = String(b.show);
      el.style.transform = `translate(${b.x}px, ${b.y}px) translate(-50%, -50%)`;
      el.classList.toggle('come', b.come > 0);
    },
  };
}
