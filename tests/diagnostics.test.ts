import { describe, expect, it } from 'vitest';
import {
  blankNotice,
  formatReport,
  isBlank,
  samplePoints,
  variantLinks,
  type Rgb,
} from '../src/render/diagnostics';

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

  it('räknar en helt svart bild som tom – golvet mitt i bilden är aldrig svart', () => {
    expect(isBlank([[0, 0, 0], [0, 0, 0], [0, 0, 0]], BACKGROUND)).toBe(true);
    // En enstaka svart punkt (t.ex. en mörk byxa) räcker inte.
    expect(isBlank([[0, 0, 0], FLOOR], BACKGROUND)).toBe(false);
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

describe('variantLinks', () => {
  it('ger en länk per sätt att visa bilden och markerar det som används nu', () => {
    const links = variantLinks('?seed=3&diagnos=1&grafik=enkel');
    expect(links.map((link) => link.mode)).toEqual(['full', 'enkel', 'bevara', 'opak', 'kopia']);
    expect(links.filter((link) => link.current).map((link) => link.mode)).toEqual(['enkel']);
    expect(links.find((link) => link.mode === 'kopia')?.href).toBe('?seed=3&diagnos=1&grafik=kopia');
    // Vanlig grafik har ingen grafik-parameter alls.
    expect(links.find((link) => link.mode === 'full')?.href).toBe('?seed=3&diagnos=1');
  });

  it('lägger till diagnos=1 så att man stannar kvar på diagnossidan', () => {
    expect(variantLinks('').find((link) => link.mode === 'bevara')?.href).toBe(
      '?diagnos=1&grafik=bevara',
    );
  });
});

describe('formatReport', () => {
  it('skriver en rad per uppgift, i den ordning de kom', () => {
    expect(formatReport([['Webbläsare', 'Firefox 140'], ['Bildyta', '1146×1279']])).toBe(
      'Webbläsare: Firefox 140\nBildyta: 1146×1279',
    );
  });

  it('skriver färger som r,g,b', () => {
    expect(formatReport([['Färger', [[30, 41, 59], [0, 0, 0]] as Rgb[]]])).toBe(
      'Färger: 30,41,59 | 0,0,0',
    );
  });
});
