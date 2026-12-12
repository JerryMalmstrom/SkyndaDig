import { describe, expect, it } from 'vitest';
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
    for (let progress = 0; progress <= 1.0001; progress += 0.005) {
      expect(isDecent(undressLook(progress, PALETTE)), progress.toFixed(3)).toBe(true);
    }
  });
});

describe('klä på sig', () => {
  it.each(['towel', 'baseLayer'] as const)('från %s: börjar där och slutar i kläder', (from) => {
    expect(dressLook(from, 0, PALETTE)).toEqual(lookFor(from, PALETTE));
    expect(dressLook(from, 1, PALETTE)).toEqual(lookFor('clothes', PALETTE));
  });

  it.each(['towel', 'baseLayer'] as const)('från %s: varje mellanläge är fullt påklätt', (from) => {
    for (let progress = 0; progress <= 1.0001; progress += 0.005) {
      expect(isDecent(dressLook(from, progress, PALETTE)), progress.toFixed(3)).toBe(true);
    }
  });

  it('handduken sitter kvar tills tröjan är på', () => {
    for (let progress = 0; progress < DRESS_STEPS.hoodie; progress += 0.005) {
      expect(dressLook('towel', progress, PALETTE).show.towel, progress.toFixed(3)).toBe(true);
    }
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
});
