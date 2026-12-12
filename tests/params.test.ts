import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import {
  parseDiagnose,
  parseGraphics,
  parseRoundSeconds,
  parseSeed,
  pickSeed,
} from '../src/ui/params';

describe('parseSeed', () => {
  it('läser fröet ur adressen', () => {
    expect(parseSeed('?seed=123')).toBe(123);
    expect(parseSeed('?tid=10&seed=7')).toBe(7);
    expect(parseSeed('?seed=0')).toBe(0);
  });

  it('ger null när fröet saknas eller inte är ett tal', () => {
    expect(parseSeed('')).toBeNull();
    expect(parseSeed('?tid=10')).toBeNull();
    expect(parseSeed('?seed=')).toBeNull();
    expect(parseSeed('?seed=%20')).toBeNull();
    expect(parseSeed('?seed=banan')).toBeNull();
    expect(parseSeed('?seed=Infinity')).toBeNull();
  });

  it('gör om fröet till samma heltal som slumpgeneratorn använder', () => {
    // createRng räknar med seed >>> 0. Det som visas på resultatskärmen ska gå att
    // skriva in igen.
    expect(parseSeed('?seed=12.9')).toBe(12);
    expect(parseSeed('?seed=-1')).toBe(4294967295);
  });
});

describe('pickSeed', () => {
  it('tar fröet från adressen om det finns', () => {
    expect(pickSeed('?seed=42', () => 0.5)).toBe(42);
  });

  it('slumpar annars ett heltal mellan 0 och 2^31', () => {
    expect(pickSeed('', () => 0)).toBe(0);
    expect(pickSeed('', () => 0.5)).toBe(2 ** 30);
    const high = pickSeed('?seed=banan', () => 0.999999999);
    expect(Number.isInteger(high)).toBe(true);
    expect(high).toBeLessThan(2 ** 31);
  });
});

describe('parseRoundSeconds', () => {
  it('använder spelets vanliga längd när inget anges', () => {
    expect(parseRoundSeconds('')).toBe(CONFIG.roundSeconds);
    expect(parseRoundSeconds('?seed=1')).toBe(CONFIG.roundSeconds);
  });

  it('läser hela sekunder ur ?tid=', () => {
    expect(parseRoundSeconds('?tid=10')).toBe(10);
    expect(parseRoundSeconds('?seed=1&tid=120')).toBe(120);
    expect(parseRoundSeconds('?tid=%2045%20')).toBe(45);
    expect(parseRoundSeconds('?tid=600')).toBe(600);
  });

  it('håller sig mellan 10 och 600 sekunder', () => {
    expect(parseRoundSeconds('?tid=3')).toBe(10);
    expect(parseRoundSeconds('?tid=0')).toBe(10);
    expect(parseRoundSeconds('?tid=-20')).toBe(10);
    expect(parseRoundSeconds('?tid=601')).toBe(600);
    expect(parseRoundSeconds('?tid=99999999999999999999')).toBe(600);
  });

  it('faller tillbaka på standardvärdet när talet är ogiltigt', () => {
    const invalid = ['?tid=', '?tid=banan', '?tid=12.5', '?tid=1e2', '?tid=0x20', '?tid=30s'];
    for (const search of invalid) {
      expect(parseRoundSeconds(search), search).toBe(CONFIG.roundSeconds);
    }
    expect(parseRoundSeconds('?tid=banan', 45)).toBe(45);
  });
});

describe('parseGraphics', () => {
  it('ger vanlig grafik som standard', () => {
    expect(parseGraphics('')).toBe('full');
    expect(parseGraphics('?seed=3')).toBe('full');
    expect(parseGraphics('?grafik=')).toBe('full');
    expect(parseGraphics('?grafik=banan')).toBe('full');
  });

  it('ger enkel grafik med ?grafik=enkel, oavsett skiftläge', () => {
    expect(parseGraphics('?grafik=enkel')).toBe('enkel');
    expect(parseGraphics('?seed=3&grafik=Enkel')).toBe('enkel');
    expect(parseGraphics('?grafik=%20enkel%20')).toBe('enkel');
  });
});

describe('parseGraphics, sätt att visa bilden för felsökning', () => {
  it.each(['bevara', 'opak', 'kopia'] as const)('känner igen ?grafik=%s', (mode) => {
    expect(parseGraphics(`?grafik=${mode}`)).toBe(mode);
  });
});

describe('parseDiagnose', () => {
  it('är på med ?diagnos=1 och annars av', () => {
    expect(parseDiagnose('?diagnos=1')).toBe(true);
    expect(parseDiagnose('?seed=3&diagnos=1&grafik=kopia')).toBe(true);
    expect(parseDiagnose('')).toBe(false);
    expect(parseDiagnose('?diagnos=0')).toBe(false);
    expect(parseDiagnose('?diagnos=')).toBe(false);
  });
});
