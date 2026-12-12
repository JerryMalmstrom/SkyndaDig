import { describe, expect, it } from 'vitest';
import { blankNotice, isBlank, samplePoints, type Rgb } from '../src/render/diagnostics';

const BACKGROUND: Rgb = [30, 41, 59];
const FLOOR: Rgb = [220, 226, 236];

describe('isBlank', () => {
  it('är sant när varje provpunkt har bakgrundsfärgen', () => {
    expect(isBlank([BACKGROUND, BACKGROUND, BACKGROUND], BACKGROUND)).toBe(true);
  });

  it('tål små avrundningsskillnader i färgen', () => {
    expect(isBlank([[31, 40, 60], [29, 42, 58]], BACKGROUND)).toBe(true);
  });

  it('är falskt så fort en enda punkt visar något annat', () => {
    expect(isBlank([BACKGROUND, FLOOR, BACKGROUND], BACKGROUND)).toBe(false);
    // En mörk figur mitt i bilden är inte heller bakgrund.
    expect(isBlank([BACKGROUND, [30, 58, 138]], BACKGROUND)).toBe(false);
  });

  it('är falskt utan provpunkter – då vet vi ingenting', () => {
    expect(isBlank([], BACKGROUND)).toBe(false);
  });
});

describe('samplePoints', () => {
  it('ger punkter runt bildens mitt, alla innanför bilden', () => {
    const points = samplePoints(1280, 720);
    expect(points.length).toBeGreaterThanOrEqual(5);
    expect(points).toContainEqual({ x: 640, y: 360 });
    for (const point of points) {
      expect(Number.isInteger(point.x) && Number.isInteger(point.y)).toBe(true);
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThan(1280);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThan(720);
    }
  });

  it('klarar en mycket liten bild', () => {
    for (const point of samplePoints(1, 1)) expect(point).toEqual({ x: 0, y: 0 });
    expect(samplePoints(0, 0)).toEqual([]);
  });
});

describe('blankNotice', () => {
  it('föreslår enkel grafik när den vanliga grafiken ser tom ut', () => {
    const notice = blankNotice('full', '?seed=3&tid=60');
    expect(notice.text).toContain('enkel grafik');
    expect(notice.link).toEqual({ label: 'Prova enkel grafik', href: '?seed=3&tid=60&grafik=enkel' });
  });

  it('behåller inte en gammal grafik-parameter i länken', () => {
    expect(blankNotice('full', '?grafik=banan').link?.href).toBe('?grafik=enkel');
    expect(blankNotice('full', '').link?.href).toBe('?grafik=enkel');
  });

  it('föreslår en annan webbläsare när även enkel grafik ser tom ut', () => {
    const notice = blankNotice('enkel', '?grafik=enkel');
    expect(notice.text).toContain('annan webbläsare');
    expect(notice.link).toBeNull();
  });
});
