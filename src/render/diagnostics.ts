// Felsökning av 3D-vyn. På en del datorer och webbläsare startar WebGL utan fel men
// ritar ändå ingenting. Då ska spelaren få en begriplig rad i stället för en tom ruta.

/**
 * Sätt att visa 3D-bilden (?grafik=…). `full` är vanlig grafik och `enkel` stänger av
 * skuggor och kantutjämning. De tre sista är enkel grafik plus ett annat sätt att lämna
 * bilden till webbläsaren, för datorer där bilden ritas men ändå inte syns:
 * `bevara` behåller bilden mellan bildrutorna, `opak` använder en yta utan genomskinlighet
 * (Three.js ber annars alltid om en genomskinlig) och `kopia` ritar i en dold yta och
 * kopierar bilden till en vanlig 2D-yta.
 */
export const GRAPHICS_MODES = ['full', 'enkel', 'bevara', 'opak', 'kopia'] as const;
export type GraphicsMode = (typeof GRAPHICS_MODES)[number];

const MODE_LABELS: Record<GraphicsMode, string> = {
  full: 'Vanlig grafik',
  enkel: 'Enkel grafik',
  bevara: 'Enkel + bevarad bild',
  opak: 'Enkel + ogenomskinlig yta',
  kopia: 'Enkel + kopia till 2D-yta',
};

/** Tolkar värdet i ?grafik=. Okända värden ger vanlig grafik. */
export function toGraphicsMode(raw: string | null): GraphicsMode {
  const value = raw?.trim().toLowerCase();
  return GRAPHICS_MODES.find((mode) => mode === value) ?? 'full';
}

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
  const allAre = (color: Rgb): boolean =>
    samples.every((sample) =>
      sample.every((value, channel) => Math.abs(value - color[channel]) <= tolerance),
    );
  // Helt svart betyder att ingenting alls har ritats, inte ens bakgrunden.
  return allAre(background) || allAre([0, 0, 0]);
}

/** Det som visas för spelaren när 3D-vyn ser tom ut. `search` är adressens frågedel. */
export function blankNotice(mode: GraphicsMode, search: string): Notice {
  if (mode !== 'full') {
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

export interface VariantLink {
  mode: GraphicsMode;
  label: string;
  href: string;
  current: boolean;
}

/** Länkar till diagnossidan med vart och ett av sätten att visa bilden. */
export function variantLinks(search: string): VariantLink[] {
  const current = toGraphicsMode(new URLSearchParams(search).get('grafik'));
  return GRAPHICS_MODES.map((mode) => {
    const params = new URLSearchParams(search);
    params.delete('grafik');
    params.set('diagnos', '1');
    if (mode !== 'full') params.set('grafik', mode);
    return { mode, label: MODE_LABELS[mode], href: `?${params.toString()}`, current: mode === current };
  });
}

export type ReportValue = string | number | boolean | readonly (readonly number[])[];
export type ReportLine = readonly [label: string, value: ReportValue];

/** Diagnosrapporten som text, en uppgift per rad, lätt att kopiera. */
export function formatReport(lines: readonly ReportLine[]): string {
  return lines
    .map(([label, value]) => {
      const text =
        typeof value === 'object' ? value.map((color) => color.join(',')).join(' | ') : String(value);
      return `${label}: ${text}`;
    })
    .join('\n');
}
