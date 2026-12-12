// Momentens regler som rena funktioner: tillstånd + inmatning → nytt tillstånd.
// Ingenting här känner till spelet i övrigt; Game startar, uppdaterar och avbryter momenten.
import { CONFIG } from '../config';
import type { Direction } from './direction';
import type { Rng } from './rng';

export type MiniKind = 'alternate' | 'timing' | 'balance' | 'sequence';

/** Kränga (vänster/höger) och gnugga (upp/ned). */
export interface AlternateMini {
  kind: 'alternate';
  axis: 'horizontal' | 'vertical';
  /** Antal tryck som har räknats och hur många som krävs. */
  count: number;
  needed: number;
  /** Riktningen som räknas härnäst. null före första trycket: då räknas båda. */
  next: Direction | null;
}

/** Pricka. */
export interface TimingMini {
  kind: 'timing';
  /** Markörens läge 0–1 och åt vilket håll den rör sig (1 eller −1). */
  marker: number;
  heading: 1 | -1;
  hits: number;
  needed: number;
  /** Sekunder kvar då inget tryck räknas efter en miss. */
  blocked: number;
  /**
   * Sant när ett tryck räknas. Blir falskt vid en träff och sant igen när markören har
   * lämnat fältet, så att en passage genom fältet ger högst en träff.
   */
  armed: boolean;
}

/** Lagom varmt. */
export interface BalanceMini {
  kind: 'balance';
  /** Temperaturen 0 (kallt) – 1 (varmt). Mitten är lagom. */
  level: number;
  /** Åt vilket håll temperaturen glider just nu, och sekunder tills hållet väljs om. */
  drift: 1 | -1;
  driftLeft: number;
  /** Sekunder i det gröna fältet hittills och hur många som krävs. */
  inZone: number;
  needed: number;
}

/** Rätt ordning. */
export interface SequenceMini {
  kind: 'sequence';
  /** Raderna i ordning: byxor, tröja, skor. */
  rows: readonly (readonly Direction[])[];
  row: number;
  /** Antal rätta tryck i den pågående raden. */
  index: number;
}

export type MiniState = AlternateMini | TimingMini | BalanceMini | SequenceMini;

export type MiniEvent = 'step' | 'hit' | 'miss';

const DIRECTIONS: readonly Direction[] = ['left', 'right', 'up', 'down'];

const OPPOSITE: Record<Direction, Direction> = {
  left: 'right',
  right: 'left',
  up: 'down',
  down: 'up',
};

const AXIS: Record<Direction, 'horizontal' | 'vertical'> = {
  left: 'horizontal',
  right: 'horizontal',
  up: 'vertical',
  down: 'vertical',
};

export function createAlternate(axis: 'horizontal' | 'vertical', needed: number): AlternateMini {
  return { kind: 'alternate', axis, count: 0, needed, next: null };
}

export function createTiming(): TimingMini {
  return { kind: 'timing', marker: 0, heading: 1, hits: 0, needed: CONFIG.minigames.timing.hits, blocked: 0, armed: true };
}

export function createBalance(rng: Rng): BalanceMini {
  const mini: BalanceMini = {
    kind: 'balance',
    level: 0.5,
    drift: 1,
    driftLeft: 0,
    inZone: 0,
    needed: CONFIG.minigames.balance.seconds,
  };
  redrawDrift(mini, rng);
  return mini;
}

export function createSequence(rng: Rng): SequenceMini {
  const { rows, length } = CONFIG.minigames.sequence;
  const result: Direction[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: Direction[] = [];
    for (let i = 0; i < length; i++) {
      // Aldrig samma pil två gånger i följd: då skulle man behöva släppa emellan.
      const previous = row[i - 1];
      row.push(rng.pick(DIRECTIONS.filter((direction) => direction !== previous)));
    }
    result.push(row);
  }
  return { kind: 'sequence', rows: result, row: 0, index: 0 };
}

/** Kallt vatten: temperaturen hoppar till den kalla änden. */
export function chill(mini: BalanceMini): void {
  mini.level = 0;
}

/** Framsteget 0–1. 1 betyder klart. */
export function miniProgress(mini: MiniState): number {
  switch (mini.kind) {
    case 'alternate':
      return Math.min(1, mini.count / mini.needed);
    case 'timing':
      return Math.min(1, mini.hits / mini.needed);
    case 'balance':
      return Math.min(1, mini.inZone / mini.needed);
    case 'sequence': {
      if (mini.row >= mini.rows.length) return 1;
      return (mini.row + mini.index / mini.rows[mini.row].length) / mini.rows.length;
    }
  }
}

/**
 * För momentet en bildruta framåt. Ändrar `mini` på plats.
 * @param pressed Riktningen som trycktes den här bildrutan, eller null.
 * @param held Riktningen som hålls in just nu, eller null.
 * @param rng Momentets egen slumpgenerator (bara `balance` använder den).
 * @returns Det som hände, för ljud, bubblor och animation.
 */
export function updateMini(
  mini: MiniState,
  dt: number,
  pressed: Direction | null,
  held: Direction | null,
  rng: Rng,
): MiniEvent[] {
  switch (mini.kind) {
    case 'alternate':
      return updateAlternate(mini, pressed);
    case 'timing':
      return updateTiming(mini, dt, pressed);
    case 'balance':
      updateBalance(mini, dt, held, rng);
      return [];
    case 'sequence':
      return updateSequence(mini, pressed);
  }
}

function updateAlternate(mini: AlternateMini, pressed: Direction | null): MiniEvent[] {
  if (pressed === null || mini.count >= mini.needed) return [];
  if (AXIS[pressed] !== mini.axis) return [];
  if (mini.next !== null && pressed !== mini.next) return [];
  mini.count += 1;
  mini.next = OPPOSITE[pressed];
  return ['step'];
}

function updateTiming(mini: TimingMini, dt: number, pressed: Direction | null): MiniEvent[] {
  const c = CONFIG.minigames.timing;
  const events: MiniEvent[] = [];
  mini.blocked = Math.max(0, mini.blocked - dt);

  // Trycket bedöms mot markören så som spelaren såg den, alltså före bildrutans förflyttning.
  // Efter en träff räknas inget tryck (varken träff eller miss) förrän markören har lämnat fältet.
  if (pressed === 'down' && mini.hits < mini.needed && mini.blocked <= 0 && mini.armed) {
    if (Math.abs(mini.marker - 0.5) <= c.zoneWidth / 2) {
      mini.hits += 1;
      mini.armed = false;
      events.push('hit');
    } else {
      mini.blocked = c.missBlock;
      events.push('miss');
    }
  }

  // Markören vänder i ändarna och tar med sig sträckan som sköt över, så att läget inte
  // beror på steglängden. Den rör sig även när momentet är klart eller blockerat.
  const travel = dt / c.sweepSeconds;
  // Fältet ligger en bit in från ändarna, så markören lämnar det innan den vänder: den har
  // varit utanför under bildrutan om den går längre än till fältets kant i färdriktningen.
  const toEdge = mini.heading * (0.5 - mini.marker) + c.zoneWidth / 2;
  if (travel > toEdge || toEdge > c.zoneWidth) mini.armed = true;
  let marker = mini.marker + mini.heading * travel;
  while (marker < 0 || marker > 1) {
    if (marker > 1) {
      marker = 2 - marker;
      mini.heading = -1;
    } else {
      marker = -marker;
      mini.heading = 1;
    }
  }
  mini.marker = marker;
  return events;
}

function redrawDrift(mini: BalanceMini, rng: Rng): void {
  const c = CONFIG.minigames.balance;
  mini.drift = rng.chance(0.5) ? 1 : -1;
  mini.driftLeft = rng.range(c.driftMin, c.driftMax);
}

/** Hur länge av `seconds` en temperatur som går rakt från `level` med farten `speed` är i fältet. */
function secondsInZone(level: number, speed: number, seconds: number): number {
  const half = CONFIG.minigames.balance.zoneWidth / 2;
  const low = 0.5 - half;
  const high = 0.5 + half;
  if (speed === 0) return level >= low && level <= high ? seconds : 0;
  const a = (low - level) / speed;
  const b = (high - level) / speed;
  const enter = Math.max(0, Math.min(a, b));
  const exit = Math.min(seconds, Math.max(a, b));
  return Math.max(0, exit - enter);
}

function updateBalance(mini: BalanceMini, dt: number, held: Direction | null, rng: Rng): void {
  const c = CONFIG.minigames.balance;
  const steer = held === 'left' ? -c.steerSpeed : held === 'right' ? c.steerSpeed : 0;

  // Bildrutan delas vid varje glidbyte, och tiden i fältet räknas exakt inom varje del.
  // Då blir förloppet detsamma oavsett steglängd, och slumpen dras per byte, inte per bildruta.
  let left = dt;
  while (left > 0 && mini.inZone < mini.needed) {
    const step = Math.min(left, mini.driftLeft);
    const speed = mini.drift * c.driftSpeed + steer;
    mini.inZone += secondsInZone(mini.level, speed, step);
    mini.level = Math.min(1, Math.max(0, mini.level + speed * step));
    mini.driftLeft -= step;
    left -= step;
    if (mini.driftLeft <= 0) redrawDrift(mini, rng);
  }
  if (mini.inZone > mini.needed) mini.inZone = mini.needed;
}

function updateSequence(mini: SequenceMini, pressed: Direction | null): MiniEvent[] {
  if (pressed === null || mini.row >= mini.rows.length) return [];
  const row = mini.rows[mini.row];
  if (pressed !== row[mini.index]) {
    mini.index = 0;
    return ['miss'];
  }
  mini.index += 1;
  if (mini.index < row.length) return ['step'];
  mini.row += 1;
  mini.index = 0;
  return ['step', 'hit'];
}
