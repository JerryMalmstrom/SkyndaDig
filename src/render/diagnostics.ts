// Felsökning av 3D-vyn. På en del datorer och webbläsare startar WebGL utan fel men
// ritar ändå ingenting. Då ska spelaren få en begriplig rad i stället för en tom ruta.

/** `full` är vanlig grafik. `enkel` stänger av skuggor och kantutjämning (?grafik=enkel). */
export type GraphicsMode = 'full' | 'enkel';

export type Rgb = readonly [number, number, number];

export interface Point {
  x: number;
  y: number;
}

export interface Notice {
  text: string;
  link: { label: string; href: string } | null;
}

/** Andelar av bildens bredd och höjd där färgen kontrolleras. Mitten ligger alltid på golvet. */
const SAMPLE_OFFSETS: readonly (readonly [number, number])[] = [
  [0.5, 0.5],
  [0.42, 0.5],
  [0.58, 0.5],
  [0.5, 0.42],
  [0.5, 0.58],
  [0.44, 0.44],
  [0.56, 0.56],
];

/** Bildpunkter runt mitten av en bild som är `width` × `height`. */
export function samplePoints(width: number, height: number): Point[] {
  if (width < 1 || height < 1) return [];
  return SAMPLE_OFFSETS.map(([fx, fy]) => ({
    x: Math.min(width - 1, Math.floor(width * fx)),
    y: Math.min(height - 1, Math.floor(height * fy)),
  }));
}

/**
 * Sant om alla provpunkter har bakgrundens färg, alltså om ingenting av rummet har ritats.
 * Mitt i bilden finns alltid golv, så en fungerande 3D-vy ger aldrig bara bakgrund.
 */
export function isBlank(samples: readonly Rgb[], background: Rgb, tolerance = 4): boolean {
  if (samples.length === 0) return false;
  return samples.every((sample) =>
    sample.every((value, channel) => Math.abs(value - background[channel]) <= tolerance),
  );
}

/** Det som visas för spelaren när 3D-vyn ser tom ut. `search` är adressens frågedel. */
export function blankNotice(mode: GraphicsMode, search: string): Notice {
  if (mode === 'enkel') {
    return {
      text: 'Spelets 3D-bild går inte att rita här, inte ens med enkel grafik. Prova en annan webbläsare, till exempel Chrome.',
      link: null,
    };
  }
  const params = new URLSearchParams(search);
  params.set('grafik', 'enkel');
  return {
    text: 'Spelets 3D-bild ser tom ut på den här datorn. Det brukar hjälpa med enkel grafik eller en annan webbläsare.',
    link: { label: 'Prova enkel grafik', href: `?${params.toString()}` },
  };
}
