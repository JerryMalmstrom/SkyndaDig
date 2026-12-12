import { dist } from './geometry';
import type { GameState } from './game';
import { BOOTH_STATIONS, DOOR, SPOT, TRUNK } from './layout';
import { isBoothFree } from './obstacles/showers';
import { nextRequiredTask } from './tasks';
import type { Vec2 } from './types';

/** Platsen som pilen i 3D-världen ska peka på, eller null om ingen pil ska visas. */
export function guideTarget(s: GameState): Vec2 | null {
  if (s.phase !== 'playing') return null;
  switch (nextRequiredTask(s.tasks)) {
    case 'undress':
    case 'dry':
    case 'grabBag':
      return SPOT;
    case 'packTrunk':
      return TRUNK;
    case 'dress':
      return s.sock.found ? SPOT : null;
    case 'exit':
      return DOOR;
    case 'shower': {
      // Den som står i ett bås duschar klart där (se findAction). Pilen stannar på det båset
      // och hoppar inte till ett annat som råkar ligga närmare.
      const own = s.player.inBooth;
      if (own !== null) return BOOTH_STATIONS[own];
      let best: Vec2 | null = null;
      BOOTH_STATIONS.forEach((pos, i) => {
        const free = isBoothFree(s.showers, i);
        if (free && (best === null || dist(s.player.pos, pos) < dist(s.player.pos, best))) {
          best = pos;
        }
      });
      return best;
    }
    default:
      return null;
  }
}

/** Kort tips som visas i HUD:en när spelaren kan ha kört fast. */
export function guideHint(s: GameState): string | null {
  if (s.phase !== 'playing') return null;
  const next = nextRequiredTask(s.tasks);
  if (next === 'dress' && !s.sock.found) return 'Du saknar en strumpa – leta i rummet!';
  if (next === 'shower' && guideTarget(s) === null) return 'Alla duschar är upptagna – vänta på grön lampa.';
  if (next === 'exit' && (s.parent.phase === 'watching' || s.parent.phase === 'talking')) {
    return 'Föräldern står i dörren – vänta!';
  }
  return null;
}
