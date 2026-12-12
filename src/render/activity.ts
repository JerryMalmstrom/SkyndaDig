// Översätter simuleringens tillstånd till det figuren ska visa: aktivitet, pose, klädsel
// och vad den bär på. Rena funktioner, så att hela kedjan går att testa utan webbläsare.

import { CONFIG } from '../config';
import type { GameState } from '../sim/game';
import { outfitOf } from '../sim/tasks';
import {
  dressLook,
  lookFor,
  undressLook,
  type Carry,
  type Look,
  type Palette,
} from './outfits';
import {
  activityPose,
  caughtPose,
  nudged,
  slipAmount,
  slipPose,
  standPose,
  walkPose,
  type ActivityKind,
  type Nudge,
  type Pose,
} from './poses';

/** Så länge visas reaktionen efter att ett gömställe har genomsökts (sekunder). */
export const REACTION_SECONDS = 0.9;

/** En kort reaktion efter en händelse: rycker på axlarna eller håller upp strumpan. */
export interface Reaction {
  kind: 'shrug' | 'holdUp';
  /** Sekunder sedan reaktionen började. */
  age: number;
}

export interface Activity {
  kind: ActivityKind;
  /** Hur långt aktiviteten har kommit, 0–1. */
  progress: number;
}

const IDLE: Activity = { kind: 'none', progress: 0 };

/** Vilken aktivitet spelaren visar just nu, utifrån handlingen som pågår. */
export function activityOf(state: GameState, reaction: Reaction | null = null): Activity {
  const action = state.action;
  if (action.key === null || action.duration <= 0) {
    // Den som rör sig visar gången, inte reaktionen: annars glider figuren fram med armarna
    // i vädret. Efter rundans slut står simuleringen still, och då går ingen.
    const walking = state.phase === 'playing' && state.player.moving;
    if (reaction && reaction.age < REACTION_SECONDS && !walking) {
      return { kind: reaction.kind, progress: reaction.age / REACTION_SECONDS };
    }
    return IDLE;
  }
  const progress = Math.min(1, Math.max(0, action.progress / action.duration));
  const [type, name] = action.key.split(':');
  if (type === 'search') return { kind: 'search', progress };
  switch (name) {
    case 'undress':
    case 'packTrunk':
    case 'towel':
    case 'dress':
    case 'grabBag':
      return { kind: name, progress };
    case 'dry':
      return { kind: state.tasks.towel ? 'dryWithTowel' : 'dryWithoutTowel', progress };
    default:
      // Duschen har ingen pose: spelaren ritas inte i båset.
      return IDLE;
  }
}

/** Allt som behövs för att rita spelaren i en bildruta. */
export interface PlayerFrame {
  visible: boolean;
  pose: Pose;
  look: Look;
  carry: Carry;
  activity: Activity;
}

/**
 * Spelarens utseende i den här bildrutan.
 * @param time Sekunder, driver de upprepade rörelserna.
 * @param reaction En pågående reaktion efter en genomsökning, eller null.
 * @param nudge Rycken efter de senaste trycken i ett moment, eller null.
 */
export function playerFrame(
  state: GameState,
  time: number,
  palette: Palette,
  reaction: Reaction | null = null,
  nudge: Nudge | null = null,
): PlayerFrame {
  const p = state.player;
  const playing = state.phase === 'playing';
  const activity = activityOf(state, reaction);
  const outfit = outfitOf(state.tasks);

  let look = lookFor(outfit, palette);
  if (activity.kind === 'undress') look = undressLook(activity.progress, palette);
  if (activity.kind === 'dress') {
    look = dressLook(outfit === 'towel' ? 'towel' : 'baseLayer', activity.progress, palette);
  }

  let pose: Pose;
  if (p.stunKind === 'slip') {
    pose = slipPose(slipAmount(p.stunLeft, CONFIG.puddles.slipSeconds), time);
  } else if (p.stunKind === 'talk' && p.stunLeft > 0) {
    pose = caughtPose(time);
  } else if (activity.kind !== 'none') {
    pose = activityPose(activity.kind, activity.progress, time);
    // Rycken för trycken läggs ovanpå aktivitetens pose. Den som går, halkar eller är påkommen
    // visar inga, och i duschen finns ingen aktivitet att lägga dem på.
    // Nedåtrörelsen hör till pricka: i klä på sig ger en klar rad också en träff, men där
    // räcker rycket för trycket.
    if (nudge) {
      pose = nudged(pose, activity.kind === 'packTrunk' ? nudge : { ...nudge, hit: null });
    }
  } else if (playing && p.moving) {
    // Efter rundans slut står simuleringen still. Då ska ingen springa på stället.
    pose = walkPose(time, p.running);
  } else {
    pose = standPose(time);
  }

  const carry: Carry = {
    // Handduken ligger över axeln från att den hämtats tills duschen är klar.
    shoulderTowel: state.tasks.towel && !state.tasks.shower && activity.kind !== 'towel',
    handTowel:
      activity.kind === 'dryWithTowel' || (activity.kind === 'towel' && activity.progress >= 0.5),
    sock: activity.kind === 'holdUp',
    bag: state.tasks.grabBag || (activity.kind === 'grabBag' && activity.progress >= 0.6),
  };

  return { visible: p.inBooth === null, pose, look, carry, activity };
}
