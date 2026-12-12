import { describe, expect, it } from 'vitest';
import type { Direction } from '../src/sim/direction';
import { miniProgress } from '../src/sim/minigames';
import {
  BODY_PARTS,
  CORE_PARTS,
  dressLook,
  DRESS_STEPS,
  GARMENTS,
  isCoreClothed,
  JEANS,
  lookFor,
  SKIN,
  TOWEL,
  undressLook,
  UNDRESS_STEPS,
  type Look,
  type Palette,
} from '../src/render/outfits';
import type { Outfit } from '../src/sim/tasks';

const PALETTE: Palette = { jersey: 0x2563eb, hoodie: 0xf59e0b, skin: SKIN };
const OUTFITS: readonly Outfit[] = ['gear', 'baseLayer', 'towel', 'clothes'];

/** Kärnan är påklädd, och har den handdukens färg så syns handduken också. */
function isDecent(look: Look): boolean {
  if (!isCoreClothed(look, PALETTE.skin)) return false;
  const towelWhite = CORE_PARTS.some((part) => look.colors[part] === TOWEL);
  return !towelWhite || look.show.towel;
}

/**
 * Framsteg att pröva i ett ombyte: täta jämna steg och dessutom varje tröskel med ett hårstrå
 * före och efter, så att ett plagg som byts en aning för tidigt eller sent märks.
 */
function progressSteps(thresholds: Readonly<Record<string, number>>): number[] {
  const steps: number[] = [];
  for (let i = 0; i <= 200; i++) steps.push(i / 200);
  for (const at of Object.values(thresholds)) steps.push(at - 0.0001, at, at + 0.0001);
  return steps.sort((a, b) => a - b);
}

describe('klädlägen', () => {
  it.each(OUTFITS)('%s har en färg för varje kroppsdel och ett besked för varje plagg', (outfit) => {
    const look = lookFor(outfit, PALETTE);
    for (const part of BODY_PARTS) expect(typeof look.colors[part], part).toBe('number');
    for (const garment of GARMENTS) expect(typeof look.show[garment], garment).toBe('boolean');
  });

  it.each(OUTFITS)('i %s är kärnan aldrig hudfärgad', (outfit) => {
    expect(isDecent(lookFor(outfit, PALETTE))).toBe(true);
  });

  it('handduken syns bara i handduksläget, och då är kärnan handduksvit', () => {
    for (const outfit of OUTFITS) {
      expect(lookFor(outfit, PALETTE).show.towel, outfit).toBe(outfit === 'towel');
    }
    const towel = lookFor('towel', PALETTE);
    for (const part of CORE_PARTS) expect(towel.colors[part]).toBe(TOWEL);
  });

  it('hjälm och hår syns aldrig samtidigt', () => {
    for (const outfit of OUTFITS) {
      const look = lookFor(outfit, PALETTE);
      expect(look.show.helmet && look.show.hair, outfit).toBe(false);
      expect(look.show.helmet || look.show.hair, outfit).toBe(true);
    }
  });

  it('varje anrop ger ett eget objekt som går att ändra utan att nästa påverkas', () => {
    const first = lookFor('gear', PALETTE);
    first.show.helmet = false;
    first.colors.torso = 0;
    const second = lookFor('gear', PALETTE);
    expect(second.show.helmet).toBe(true);
    expect(second.colors.torso).toBe(PALETTE.jersey);
  });

  it('isCoreClothed säger ifrån om någon del av kärnan är hudfärgad', () => {
    for (const part of CORE_PARTS) {
      const look = lookFor('baseLayer', PALETTE);
      look.colors[part] = PALETTE.skin;
      expect(isCoreClothed(look, PALETTE.skin), part).toBe(false);
    }
  });
});

describe('ta av utrustningen', () => {
  it('börjar i full utrustning och slutar i underställ', () => {
    expect(undressLook(0, PALETTE)).toEqual(lookFor('gear', PALETTE));
    expect(undressLook(1, PALETTE)).toEqual(lookFor('baseLayer', PALETTE));
  });

  it('delarna åker av i ordningen hjälm, axelskydd, handskar', () => {
    const at = (progress: number) => undressLook(progress, PALETTE).show;
    expect(at(UNDRESS_STEPS.helmet - 0.01).helmet).toBe(true);
    expect(at(UNDRESS_STEPS.helmet).helmet).toBe(false);
    expect(at(UNDRESS_STEPS.helmet).hair).toBe(true);
    expect(at(UNDRESS_STEPS.helmet).shoulderPads).toBe(true);
    expect(at(UNDRESS_STEPS.shoulderPads).shoulderPads).toBe(false);
    expect(at(UNDRESS_STEPS.shoulderPads).gloves).toBe(true);
    expect(at(UNDRESS_STEPS.gloves).gloves).toBe(false);
    expect(UNDRESS_STEPS.helmet).toBeLessThan(UNDRESS_STEPS.shoulderPads);
    expect(UNDRESS_STEPS.shoulderPads).toBeLessThan(UNDRESS_STEPS.gloves);
    expect(UNDRESS_STEPS.gloves).toBeLessThan(UNDRESS_STEPS.rest);
  });

  it('varje mellanläge är fullt påklätt', () => {
    for (const progress of progressSteps(UNDRESS_STEPS)) {
      expect(isDecent(undressLook(progress, PALETTE)), progress.toFixed(4)).toBe(true);
    }
  });

  it('varje del sitter kvar ända fram till sin tröskel och är borta strax efter', () => {
    const at = (progress: number) => undressLook(progress, PALETTE).show;
    for (const garment of ['helmet', 'shoulderPads', 'gloves'] as const) {
      const step = UNDRESS_STEPS[garment];
      expect(at(step - 0.0001)[garment], garment).toBe(true);
      expect(at(step)[garment], garment).toBe(false);
      expect(at(step + 0.0001)[garment], garment).toBe(false);
    }
    // Underställets färger kommer först när allt är av; dessförinnan är kärnan utrustning.
    expect(undressLook(UNDRESS_STEPS.rest - 0.0001, PALETTE).colors.torso).toBe(PALETTE.jersey);
    expect(undressLook(UNDRESS_STEPS.rest, PALETTE)).toEqual(lookFor('baseLayer', PALETTE));
  });
});

describe('klä på sig', () => {
  it.each(['towel', 'baseLayer'] as const)('från %s: börjar där och slutar i kläder', (from) => {
    expect(dressLook(from, 0, PALETTE)).toEqual(lookFor(from, PALETTE));
    expect(dressLook(from, 1, PALETTE)).toEqual(lookFor('clothes', PALETTE));
  });

  it.each(['towel', 'baseLayer'] as const)('från %s: varje mellanläge är fullt påklätt', (from) => {
    for (const progress of progressSteps(DRESS_STEPS)) {
      expect(isDecent(dressLook(from, progress, PALETTE)), progress.toFixed(4)).toBe(true);
    }
  });

  it('handduken sitter kvar tills tröjan är på', () => {
    for (const progress of progressSteps(DRESS_STEPS)) {
      if (progress >= DRESS_STEPS.hoodie) continue;
      const look = dressLook('towel', progress, PALETTE);
      expect(look.show.towel, progress.toFixed(4)).toBe(true);
      // Så länge handduken sitter kvar är kärnan handduksvit under den.
      for (const part of CORE_PARTS) expect(look.colors[part], progress.toFixed(4)).toBe(TOWEL);
    }
    // Ett hårstrå före tröskeln sitter den fortfarande kvar; ett hårstrå efter är den borta.
    expect(dressLook('towel', DRESS_STEPS.hoodie - 0.0001, PALETTE).show.towel).toBe(true);
    expect(dressLook('towel', DRESS_STEPS.hoodie + 0.0001, PALETTE).show.towel).toBe(false);
    const dressed = dressLook('towel', DRESS_STEPS.hoodie, PALETTE);
    expect(dressed.show.towel).toBe(false);
    expect(dressed.colors.torso).toBe(PALETTE.hoodie);
    expect(dressed.colors.thigh).toBe(JEANS);
    expect(dressed.colors.pelvis).toBe(JEANS);
  });

  it('byxorna kommer före tröjan', () => {
    const trousersOn = dressLook('baseLayer', DRESS_STEPS.trousers, PALETTE);
    expect(trousersOn.colors.thigh).toBe(JEANS);
    expect(trousersOn.colors.shin).toBe(JEANS);
    expect(trousersOn.colors.torso).not.toBe(PALETTE.hoodie);
    // Under handduken syns bara underbenen bli byxor; låren är kvar innanför handduken.
    const underTowel = dressLook('towel', DRESS_STEPS.trousers, PALETTE);
    expect(underTowel.colors.shin).toBe(JEANS);
    expect(underTowel.colors.thigh).toBe(TOWEL);
    expect(DRESS_STEPS.trousers).toBeLessThan(DRESS_STEPS.hoodie);
    expect(DRESS_STEPS.hoodie).toBeLessThan(DRESS_STEPS.shoes);
  });

  it('plaggen kommer på när respektive rad i momentet är klar: byxor, tröja, skor', () => {
    expect(DRESS_STEPS).toEqual({ trousers: 1 / 3, hoodie: 2 / 3, shoes: 1 });
    const rows: Direction[][] = [
      ['left', 'up', 'right'],
      ['down', 'left', 'up'],
      ['right', 'down', 'left'],
    ];
    const at = (row: number, index: number): number => miniProgress({ kind: 'sequence', rows, row, index });
    const dressed = (row: number, index: number) => dressLook('towel', at(row, index), PALETTE);

    // Sista pilen i rad 1 saknas: inga byxor. Rad 1 klar: byxor, men handduken sitter kvar.
    expect(dressed(0, 2).colors.shin).not.toBe(JEANS);
    expect(dressed(1, 0).colors.shin).toBe(JEANS);
    expect(dressed(1, 0).show.towel).toBe(true);
    // Rad 2 klar: tröjan på och handduken av, i samma steg.
    expect(dressed(1, 2).show.towel).toBe(true);
    expect(dressed(1, 2).colors.torso).not.toBe(PALETTE.hoodie);
    expect(dressed(2, 0).show.towel).toBe(false);
    expect(dressed(2, 0).colors.torso).toBe(PALETTE.hoodie);
    // Rad 3 klar: helt påklädd.
    expect(dressed(2, 2)).not.toEqual(lookFor('clothes', PALETTE));
    expect(dressed(3, 0)).toEqual(lookFor('clothes', PALETTE));
  });
});
