# Skynda dig! – implementationsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Mål:** Bygga första versionen av "Skynda dig!", ett 3D-spel i webbläsaren där en 12-åring ska byta om och duscha efter hockeyträningen innan tiden tar slut.

**Arkitektur:** Simuleringen (`src/sim/`) är ren TypeScript som räknar i 2D på golvplanet och inte känner till Three.js. Renderingen (`src/render/`) och gränssnittet (`src/ui/`) läser simuleringens tillstånd varje bild. Varje hinder är en egen modul med rena funktioner, och `src/sim/game.ts` kopplar ihop dem.

**Teknik:** Three.js 0.187, Vite 8, TypeScript 7, Vitest 5, Playwright 1.63.

**Spec:** `docs/superpowers/specs/2026-12-12-skynda-dig-design.md`

> **Obs (efter genomförandet):** Uppgift 1–24 är genomförda. Koden har därefter rättats efter
> kodgranskning (duschkö oberoende av bildfrekvens, mobil-layout, touch, tangentbord, `?tid=` m.m.),
> så kodblocken nedan visar ursprungsläget och stämmer inte längre rad för rad med `src/`.
> Specen är uppdaterad och gäller. Uppgift 25 (provspelning med en 12-åring) återstår.

---

## Läs detta först

**Koden i planen är provkörd.** All kod nedan har byggts och körts i en tillfällig mapp innan planen skrevs: 120 enhetstester och 2 webbläsartester gick igenom, och skärmbilder på dator och mobil har granskats. Skriv därför av koden som den står. Om ett test ändå faller är det troligast ett avskrivningsfel.

**Arbetssätt.** Uppgifterna görs i ordning. Varje uppgift med spellogik följer samma rytm: skriv testet, se det falla, skriv koden, se testet gå igenom, committa. Hoppa inte över steget där testet faller. Det visar att testet faktiskt testar något.

**Koordinatsystem.** Rummet ses uppifrån. `x` går åt höger (öster), `z` går mot kameran (söder). Origo är mitt i rummet. Rummet är 14 × 10 meter: `x` från −7 till 7, `z` från −5 till 5. Dörren sitter mitt på västra väggen och duschdelen ligger i öster (`x ≥ 4`).

**Språk.** All text som spelaren ser är på svenska. Kommentarer i koden är på svenska. Namn på variabler, funktioner och filer är på engelska.

**Playwright.** `@playwright/test` är låst till 1.63.0 eftersom den versionen matchar den Chromium som finns förinstallerad i Claude Codes molnmiljö. Kör **inte** `npx playwright install` där. På en egen dator kör du `npx playwright install chromium` en gång innan uppgift 16.

**Filöversikt.** Varje fil har ett ansvar och skrivs en gång (undantag: `src/main.ts`, som byts ut två gånger på vägen).

| Fil | Ansvar | Uppgift |
|---|---|---|
| `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore` | Projektgrund | 1 |
| `src/config.ts` | Alla balanseringskonstanter | 2 |
| `src/sim/types.ts` | `Vec2`, `Rect`, `InputState` | 2 |
| `src/sim/geometry.ts` | Avstånd, kollision cirkel mot rektangel | 2 |
| `src/sim/rng.ts` | Slumpgenerator med frö | 3 |
| `src/sim/schedule.ts` | Slumpar tidpunkter med minsta avstånd | 4 |
| `src/sim/layout.ts` | Rummets mått, platser, gömställen | 5 |
| `src/sim/player.ts` | Rörelse, kollision, fastnad/halkad | 6 |
| `src/sim/tasks.ts` | Uppgifternas ordning och regler | 7 |
| `src/sim/scoring.ts` | Poäng och stjärnor | 8 |
| `src/sim/obstacles/showers.ts` | Fulla duschar, kallt vatten | 9 |
| `src/sim/obstacles/sock.ts` | Försvunnen strumpa | 10 |
| `src/sim/obstacles/parent.ts` | Förälder i dörren | 11 |
| `src/sim/obstacles/chatty.ts` | Pratglad lagkamrat | 12 |
| `src/sim/obstacles/puddles.ts` | Halt golv | 13 |
| `src/sim/game.ts`, `src/sim/guide.ts` | Spelmotorn, pil och tips | 14 |
| `src/input/keyboard.ts`, `src/input/input.ts` | Tangentbord, sammanslagning | 15 |
| `src/render/scene.ts`, `src/render/room.ts`, `src/ui/base.css`, `scripts/screenshot.mjs` | Scen, kamera, rum | 16 |
| `src/render/characters.ts`, `src/render/props.ts` | Figurer och föremål | 17 |
| `src/render/view.ts` | Synkar simulering → 3D | 18 |
| `src/ui/hud.ts`, `src/ui/hud.css` | Klocka, checklista, förloppsring | 19 |
| `src/ui/storage.ts`, `src/ui/menu.ts`, `src/ui/result.ts`, `src/ui/screens.css` | Meny, resultat, rekord | 20 |
| `src/audio/sfx.ts` | Ljudeffekter | 21 |
| `src/input/touch.ts`, `src/input/touch.css` | Touchstyrning | 22 |
| `src/main.ts`, `playwright.config.ts`, `e2e/smoke.spec.ts` | Hopkoppling, röktest | 23 |
| `README.md`, `.github/workflows/deploy.yml` | Dokumentation, publicering | 24 |

---

# Milstolpe 1: Spellogik

### Uppgift 1: Projektgrund

**Filer:**
- Skapa: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `src/main.ts`

- [ ] **Steg 1: Skapa `package.json`**

```json
{
  "name": "skynda-dig",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit",
    "e2e": "playwright test --trace off",
    "screenshot": "node scripts/screenshot.mjs"
  },
  "dependencies": {
    "three": "^0.187.0"
  },
  "devDependencies": {
    "@playwright/test": "1.63.0",
    "@types/three": "^0.187.0",
    "typescript": "^7.0.2",
    "vite": "^8.4.2",
    "vitest": "^5.1.2"
  }
}
```

- [ ] **Steg 2: Skapa `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["vite/client"],
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "isolatedModules": true,
    "skipLibCheck": true,
    "noEmit": true
  },
  "include": ["src", "tests"]
}
```

- [ ] **Steg 3: Skapa `vite.config.ts`**

Vitest läser sin konfiguration från samma fil som Vite, därför importeras `defineConfig` från `vitest/config`.

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relativa sökvägar så att spelet fungerar i en undermapp, t.ex. på GitHub Pages.
  base: './',
  build: {
    // Three.js är stort. Höj gränsen så att bygget inte varnar i onödan.
    chunkSizeWarningLimit: 800,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
```

- [ ] **Steg 4: Skapa `index.html`**

```html
<!doctype html>
<html lang="sv">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no"
    />
    <title>Skynda dig!</title>
  </head>
  <body>
    <canvas id="game"></canvas>
    <div id="ui"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Steg 5: Skapa `.gitignore`**

```gitignore
node_modules
dist
test-results
playwright-report
screenshots
```

- [ ] **Steg 6: Skapa en tillfällig `src/main.ts`**

```ts
// Tillfällig startfil. Ersätts när 3D-scenen byggs i uppgift 16.
console.log('Skynda dig!');
```

- [ ] **Steg 7: Installera och kontrollera att allt bygger**

Kör:
```bash
npm install
npm run typecheck
npm run build
```
Förväntat: `npm install` slutar med `found 0 vulnerabilities` (eller liknande) utan fel. `typecheck` skriver ingenting. `build` slutar med `✓ built in …` och skapar mappen `dist`.

- [ ] **Steg 8: Commit**

```bash
git add package.json package-lock.json tsconfig.json vite.config.ts index.html .gitignore src/main.ts
git commit -m "chore: projektgrund med Vite, TypeScript, Vitest och Three.js"
```

---

### Uppgift 2: Konfiguration, typer och geometri

**Filer:**
- Skapa: `src/config.ts`, `src/sim/types.ts`, `src/sim/geometry.ts`
- Test: `tests/geometry.test.ts`

- [ ] **Steg 1: Skapa `src/config.ts`**

Alla tal som påverkar hur spelet känns ligger här. Resten av koden läser härifrån och har inga egna "magiska tal".

```ts
// Alla balanseringsvärden på ett ställe. Tider i sekunder, avstånd i meter.
export const CONFIG = {
  roundSeconds: 90,
  maxDt: 0.1,
  player: {
    radius: 0.35,
    speed: 4,
    walkFactor: 0.5,
    walkThreshold: 0.6,
    interactRange: 1.2,
    exitRange: 0.9,
  },
  tasks: {
    undress: 4,
    packTrunk: 2,
    towel: 1,
    shower: 8,
    dryWithTowel: 2,
    dryWithoutTowel: 6,
    dress: 4,
    grabBag: 1,
  },
  showers: {
    count: 3,
    initialBusyMin: 2,
    initialBusyMax: 3,
    initialTimeMin: 5,
    initialTimeMax: 20,
    freeGrace: 3,
    npcTakeRate: 0.1,
    npcTimeMin: 8,
    npcTimeMax: 15,
    coldChance: 0.4,
    coldPause: 2,
  },
  sock: { searchSeconds: 1 },
  parent: {
    visits: 2,
    earliest: 10,
    latest: 70,
    minGap: 25,
    warning: 2,
    stay: 8,
    stun: 3,
    coneHalfAngleDeg: 35,
    coneRange: 9,
  },
  chatty: {
    visits: 2,
    earliest: 15,
    latest: 75,
    minGap: 20,
    speedFactor: 0.7,
    catchRange: 1,
    stun: 3,
    giveUpAfter: 10,
  },
  puddles: {
    min: 3,
    max: 5,
    radius: 0.6,
    minSpacing: 1.3,
    slipSeconds: 1.5,
    immuneAfter: 1,
  },
  scoring: {
    perSecond: 10,
    towelBonus: 100,
    noSlipBonus: 100,
    noParentBonus: 100,
    twoStarSeconds: 15,
    threeStarSeconds: 30,
  },
} as const;
```

- [ ] **Steg 2: Skapa `src/sim/types.ts`**

```ts
export interface Vec2 {
  x: number;
  z: number;
}

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

// moveX/moveZ är en riktning på golvet med styrka 0–1.
// Styrka under CONFIG.player.walkThreshold betyder "gå försiktigt".
export interface InputState {
  moveX: number;
  moveZ: number;
  action: boolean;
}

export const NO_INPUT: InputState = { moveX: 0, moveZ: 0, action: false };
```

- [ ] **Steg 3: Skriv det fallande testet `tests/geometry.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { circleHitsRect, clamp, dist, pointInRect } from '../src/sim/geometry';

const rect = { minX: 0, maxX: 2, minZ: 0, maxZ: 1 };

describe('geometry', () => {
  it('dist mäter avståndet på golvet', () => {
    expect(dist({ x: 0, z: 0 }, { x: 3, z: 4 })).toBe(5);
  });

  it('clamp håller värdet inom gränserna', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });

  it('pointInRect räknar kanten som inuti', () => {
    expect(pointInRect({ x: 2, z: 1 }, rect)).toBe(true);
    expect(pointInRect({ x: 2.1, z: 1 }, rect)).toBe(false);
  });

  it('circleHitsRect träffar när cirkeln överlappar rektangeln', () => {
    expect(circleHitsRect({ x: 1, z: 0.5 }, 0.3, rect)).toBe(true);
    expect(circleHitsRect({ x: 2.2, z: 0.5 }, 0.3, rect)).toBe(true);
    expect(circleHitsRect({ x: 2.4, z: 0.5 }, 0.3, rect)).toBe(false);
  });

  it('circleHitsRect tar hänsyn till hörn', () => {
    // Hörnet (2, 1) ligger 0,28 från (2.2, 1.2) men 0,42 från (2.3, 1.3).
    expect(circleHitsRect({ x: 2.2, z: 1.2 }, 0.3, rect)).toBe(true);
    expect(circleHitsRect({ x: 2.3, z: 1.3 }, 0.3, rect)).toBe(false);
  });
});
```

- [ ] **Steg 4: Kör testet och se det falla**

Kör: `npx vitest run tests/geometry.test.ts`
Förväntat: FAIL. Filen `../src/sim/geometry` går inte att importera ("Cannot find module" eller "Failed to resolve import").

- [ ] **Steg 5: Skapa `src/sim/geometry.ts`**

```ts
import type { Rect, Vec2 } from './types';

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function pointInRect(p: Vec2, r: Rect): boolean {
  return p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ;
}

export function circleHitsRect(center: Vec2, radius: number, r: Rect): boolean {
  const nearestX = clamp(center.x, r.minX, r.maxX);
  const nearestZ = clamp(center.z, r.minZ, r.maxZ);
  return Math.hypot(center.x - nearestX, center.z - nearestZ) < radius;
}
```

- [ ] **Steg 6: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/geometry.test.ts`
Förväntat: PASS, 5 tester.

- [ ] **Steg 7: Commit**

```bash
git add src/config.ts src/sim/types.ts src/sim/geometry.ts tests/geometry.test.ts
git commit -m "feat: konfiguration, grundtyper och geometrifunktioner"
```

---

### Uppgift 3: Slumpgenerator med frö

Alla hinder slumpas med den här generatorn. Samma frö ger samma runda, vilket gör hindren testbara och låter spelare dela en runda med `?seed=123`.

**Filer:**
- Skapa: `src/sim/rng.ts`
- Test: `tests/rng.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/rng.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/sim/rng';

describe('createRng', () => {
  it('ger samma följd för samma frö', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('ger olika följd för olika frön', () => {
    const a = createRng(1);
    const b = createRng(2);
    expect(Array.from({ length: 5 }, () => a.next())).not.toEqual(
      Array.from({ length: 5 }, () => b.next()),
    );
  });

  it('next ligger i [0, 1)', () => {
    const rng = createRng(7);
    for (let i = 0; i < 1000; i++) {
      const value = rng.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('int ger heltal med båda gränserna inräknade', () => {
    const rng = createRng(3);
    const seen = new Set<number>();
    for (let i = 0; i < 1000; i++) seen.add(rng.int(2, 5));
    expect([...seen].sort()).toEqual([2, 3, 4, 5]);
  });

  it('range håller sig inom gränserna', () => {
    const rng = createRng(9);
    for (let i = 0; i < 1000; i++) {
      const value = rng.range(5, 20);
      expect(value).toBeGreaterThanOrEqual(5);
      expect(value).toBeLessThan(20);
    }
  });

  it('chance följer sannolikheten ungefär', () => {
    const rng = createRng(11);
    let hits = 0;
    for (let i = 0; i < 10000; i++) if (rng.chance(0.4)) hits++;
    expect(hits).toBeGreaterThan(3700);
    expect(hits).toBeLessThan(4300);
  });

  it('pick väljer ett element ur listan', () => {
    const rng = createRng(5);
    const items = ['a', 'b', 'c'];
    for (let i = 0; i < 50; i++) expect(items).toContain(rng.pick(items));
  });

  it('shuffle behåller alla element och ändrar inte originalet', () => {
    const rng = createRng(8);
    const items = [1, 2, 3, 4, 5, 6];
    const shuffled = rng.shuffle(items);
    expect(items).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...shuffled].sort()).toEqual(items);
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/rng.test.ts`
Förväntat: FAIL. `../src/sim/rng` går inte att importera.

- [ ] **Steg 3: Skapa `src/sim/rng.ts`**

```ts
export interface Rng {
  /** Tal i [0, 1). */
  next(): number;
  /** Tal i [min, max). */
  range(min: number, max: number): number;
  /** Heltal i [min, max], båda inräknade. */
  int(min: number, max: number): number;
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
}

// mulberry32: liten, snabb slumpgenerator som ger samma följd för samma frö.
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const range = (min: number, max: number): number => min + next() * (max - min);
  const int = (min: number, max: number): number => Math.floor(range(min, max + 1));
  const chance = (probability: number): boolean => next() < probability;
  const pick = <T>(items: readonly T[]): T => items[int(0, items.length - 1)];
  const shuffle = <T>(items: readonly T[]): T[] => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = int(0, i);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };
  return { next, range, int, chance, pick, shuffle };
}
```

- [ ] **Steg 4: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/rng.test.ts`
Förväntat: PASS, 8 tester.

- [ ] **Steg 5: Commit**

```bash
git add src/sim/rng.ts tests/rng.test.ts
git commit -m "feat: slumpgenerator med frö"
```

---

### Uppgift 4: Slumpade tidpunkter

Föräldern och den pratglada lagkamraten dyker upp vid slumpade tidpunkter som inte får ligga för nära varandra. Den logiken delas av båda.

**Filer:**
- Skapa: `src/sim/schedule.ts`
- Test: `tests/schedule.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/schedule.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { createRng } from '../src/sim/rng';
import { scheduleTimes } from '../src/sim/schedule';

describe('scheduleTimes', () => {
  it('ger sorterade tider inom fönstret med minsta avstånd', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const times = scheduleTimes(createRng(seed), 3, 10, 80, 20);
      expect(times).toHaveLength(3);
      expect(times[0]).toBeGreaterThanOrEqual(10);
      expect(times[2]).toBeLessThanOrEqual(80);
      expect(times[1] - times[0]).toBeGreaterThanOrEqual(20);
      expect(times[2] - times[1]).toBeGreaterThanOrEqual(20);
    }
  });

  it('ger olika tider för olika frön', () => {
    const a = scheduleTimes(createRng(1), 2, 10, 70, 25);
    const b = scheduleTimes(createRng(2), 2, 10, 70, 25);
    expect(a).not.toEqual(b);
  });

  it('kastar fel om fönstret är för litet', () => {
    expect(() => scheduleTimes(createRng(1), 3, 0, 10, 20)).toThrow();
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/schedule.test.ts`
Förväntat: FAIL. `../src/sim/schedule` går inte att importera.

- [ ] **Steg 3: Skapa `src/sim/schedule.ts`**

Knepet: slumpa `count` tal i det utrymme som blir över när minsta avstånden är borträknade, sortera dem, och lägg sedan tillbaka avstånden. Då blir resultatet alltid giltigt utan omförsök.

```ts
import type { Rng } from './rng';

/**
 * Slumpar `count` tidpunkter i [earliest, latest], sorterade,
 * med minst `minGap` sekunder mellan varje.
 */
export function scheduleTimes(
  rng: Rng,
  count: number,
  earliest: number,
  latest: number,
  minGap: number,
): number[] {
  const slack = latest - earliest - minGap * (count - 1);
  if (slack < 0) throw new Error('scheduleTimes: tidsfönstret är för litet');
  const offsets = Array.from({ length: count }, () => rng.next() * slack).sort((a, b) => a - b);
  return offsets.map((offset, i) => earliest + offset + i * minGap);
}
```

- [ ] **Steg 4: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/schedule.test.ts`
Förväntat: PASS, 3 tester.

- [ ] **Steg 5: Commit**

```bash
git add src/sim/schedule.ts tests/schedule.test.ts
git commit -m "feat: slumpade tidpunkter med minsta avstånd"
```

---

### Uppgift 5: Rummets layout

Här bestäms var allt står. Testet kontrollerar att varje plats går att stå på (i rummet, inte inne i en bänk eller vägg) och att platserna inte ligger så nära varandra att spelet blandar ihop dem.

**Filer:**
- Skapa: `src/sim/layout.ts`
- Test: `tests/layout.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/layout.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { circleHitsRect, dist, pointInRect } from '../src/sim/geometry';
import {
  BAG,
  BOOTH_STATIONS,
  CHATTY_HOME,
  COLLIDERS,
  DOOR,
  HIDING_SPOTS,
  NPC_AREA,
  PLAYER_START,
  PUDDLE_ZONES,
  ROOM,
  SHOWER_ZONE_X,
  SPOT,
  TRUNK,
} from '../src/sim/layout';
import type { Vec2 } from '../src/sim/types';

const r = CONFIG.player.radius;

function standable(pos: Vec2): boolean {
  const insideRoom =
    pos.x >= ROOM.minX + r && pos.x <= ROOM.maxX - r && pos.z >= ROOM.minZ + r && pos.z <= ROOM.maxZ - r;
  return insideRoom && !COLLIDERS.some((rect) => circleHitsRect(pos, r, rect));
}

describe('layout', () => {
  it('alla platser går att stå på', () => {
    const places: Vec2[] = [
      SPOT,
      TRUNK,
      BAG,
      DOOR,
      PLAYER_START,
      ...BOOTH_STATIONS,
      ...HIDING_SPOTS.map((spot) => spot.pos),
    ];
    for (const place of places) expect(standable(place), JSON.stringify(place)).toBe(true);
  });

  it('har tre duschbås i duschdelen', () => {
    expect(BOOTH_STATIONS).toHaveLength(CONFIG.showers.count);
    for (const station of BOOTH_STATIONS) expect(station.x).toBeGreaterThanOrEqual(SHOWER_ZONE_X);
  });

  it('har sex gömställen med namn och kommentar', () => {
    expect(HIDING_SPOTS).toHaveLength(6);
    for (const spot of HIDING_SPOTS) {
      expect(spot.name.length).toBeGreaterThan(0);
      expect(spot.emptyLine.length).toBeGreaterThan(0);
    }
  });

  it('platserna ligger tillräckligt långt isär för att inte blandas ihop', () => {
    const stations: Vec2[] = [SPOT, TRUNK, BAG, ...BOOTH_STATIONS, ...HIDING_SPOTS.map((s) => s.pos)];
    for (let i = 0; i < stations.length; i++) {
      for (let j = i + 1; j < stations.length; j++) {
        expect(dist(stations[i], stations[j])).toBeGreaterThanOrEqual(1.1);
      }
    }
  });

  it('den pratglada lagkamraten bor i huvudrummet', () => {
    expect(pointInRect(CHATTY_HOME, NPC_AREA)).toBe(true);
    expect(NPC_AREA.maxX).toBeLessThan(SHOWER_ZONE_X);
  });

  it('pölzonerna ligger i rummet och krockar inte med inredningen', () => {
    for (const zone of PUDDLE_ZONES) {
      const corners: Vec2[] = [
        { x: zone.minX, z: zone.minZ },
        { x: zone.maxX, z: zone.minZ },
        { x: zone.minX, z: zone.maxZ },
        { x: zone.maxX, z: zone.maxZ },
      ];
      for (const corner of corners) expect(standable(corner), JSON.stringify(corner)).toBe(true);
    }
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/layout.test.ts`
Förväntat: FAIL. `../src/sim/layout` går inte att importera.

- [ ] **Steg 3: Skapa `src/sim/layout.ts`**

```ts
import type { Rect, Vec2 } from './types';

// Rummet sett uppifrån. x går åt höger, z går mot kameran. Origo är mitt i rummet.
export const ROOM: Rect = { minX: -7, maxX: 7, minZ: -5, maxZ: 5 };

/** x >= detta är duschdelen, som inte syns från dörren. */
export const SHOWER_ZONE_X = 4;

export const BENCH_NORTH: Rect = { minX: -6, maxX: 3, minZ: -5, maxZ: -4.4 };
export const BENCH_SOUTH: Rect = { minX: -6, maxX: 3, minZ: 4.4, maxZ: 5 };
export const PARTITION: Rect = { minX: 3.9, maxX: 4.1, minZ: -5, maxZ: 1.5 };
export const BOOTH_BLOCK: Rect = { minX: 5.8, maxX: 7, minZ: -4.5, maxZ: 1.5 };
export const COLLIDERS: readonly Rect[] = [BENCH_NORTH, BENCH_SOUTH, PARTITION, BOOTH_BLOCK];

/** Lagkamrater håller sig i huvudrummet och kan inte gå in i duschdelen. */
export const NPC_AREA: Rect = { minX: -6.4, maxX: 3.4, minZ: -3.9, maxZ: 3.9 };

export const BOOTH_Z: readonly number[] = [-3.5, -1.5, 0.5];
export const BOOTH_STATIONS: readonly Vec2[] = BOOTH_Z.map((z) => ({ x: 5.3, z }));

export const SPOT: Vec2 = { x: 0, z: -3.9 };
export const TRUNK: Vec2 = { x: 1.5, z: -3.9 };
export const BAG: Vec2 = { x: -1.5, z: -3.9 };
export const DOOR: Vec2 = { x: -6.6, z: 0 };
export const PARENT_POS: Vec2 = { x: -6.5, z: 0 };
export const PLAYER_START: Vec2 = { x: 0, z: -3 };
export const CHATTY_HOME: Vec2 = { x: -3, z: 3.8 };

export interface HidingSpot {
  pos: Vec2;
  name: string;
  emptyLine: string;
}

export const HIDING_SPOTS: readonly HidingSpot[] = [
  { pos: { x: -4, z: 3.9 }, name: 'under södra bänken', emptyLine: 'Bara en gammal tejprulle.' },
  { pos: { x: -4.5, z: -3.9 }, name: 'i Elias trunk', emptyLine: 'Usch, bara Elias svettiga handskar.' },
  { pos: { x: 3.3, z: 3.9 }, name: 'bakom soptunnan', emptyLine: 'Ett bananskal. Ingen strumpa.' },
  { pos: { x: 2.7, z: -3.9 }, name: 'under norra bänken', emptyLine: 'En puck och lite damm.' },
  { pos: { x: 4.8, z: 4.3 }, name: 'vid duscharna', emptyLine: 'En tom schampoflaska.' },
  { pos: { x: -6.3, z: -3.9 }, name: 'i hörnet vid dörren', emptyLine: 'Någons borttappade vattenflaska.' },
];

/** Här kan vattenpölar hamna: framför skiljeväggen och i duschgången. */
export const PUDDLE_ZONES: readonly Rect[] = [
  { minX: 1, maxX: 3.3, minZ: -3, maxZ: 3.5 },
  { minX: 4.7, maxX: 5.3, minZ: -3.8, maxZ: 4 },
];
```

- [ ] **Steg 4: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/layout.test.ts`
Förväntat: PASS, 6 tester.

- [ ] **Steg 5: Commit**

```bash
git add src/sim/layout.ts tests/layout.test.ts
git commit -m "feat: rummets layout med platser och gömställen"
```

---

### Uppgift 6: Spelaren

Rörelse med två farter (springa och gå försiktigt), kollision mot bänkar och väggar, och "stun" som används när spelaren halkar eller fastnar i ett samtal.

**Filer:**
- Skapa: `src/sim/player.ts`
- Test: `tests/player.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/player.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { BENCH_NORTH, ROOM } from '../src/sim/layout';
import { createPlayer, movePlayer, stunPlayer, tickStun } from '../src/sim/player';
import type { InputState } from '../src/sim/types';

const DT = 1 / 60;
const input = (moveX: number, moveZ: number): InputState => ({ moveX, moveZ, action: false });

function run(player: ReturnType<typeof createPlayer>, inp: InputState, seconds: number): void {
  const frames = Math.round(seconds / DT);
  for (let i = 0; i < frames; i++) movePlayer(player, inp, DT);
}

describe('player', () => {
  it('springer i full fart åt höger', () => {
    const p = createPlayer();
    const startX = p.pos.x;
    run(p, input(1, 0), 0.5);
    expect(p.pos.x - startX).toBeCloseTo(CONFIG.player.speed * 0.5, 1);
    expect(p.moving).toBe(true);
    expect(p.running).toBe(true);
    expect(p.facing).toBeCloseTo(Math.PI / 2);
  });

  it('går försiktigt i halv fart när styrkan är låg', () => {
    const p = createPlayer();
    const startX = p.pos.x;
    run(p, input(0.5, 0), 0.5);
    expect(p.pos.x - startX).toBeCloseTo(CONFIG.player.speed * CONFIG.player.walkFactor * 0.5, 1);
    expect(p.moving).toBe(true);
    expect(p.running).toBe(false);
  });

  it('går inte fortare diagonalt', () => {
    const p = createPlayer();
    const start = { ...p.pos };
    run(p, input(1, 1), 0.5);
    const moved = Math.hypot(p.pos.x - start.x, p.pos.z - start.z);
    expect(moved).toBeCloseTo(CONFIG.player.speed * 0.5, 1);
  });

  it('står still utan inmatning', () => {
    const p = createPlayer();
    const start = { ...p.pos };
    run(p, input(0, 0), 0.5);
    expect(p.pos).toEqual(start);
    expect(p.moving).toBe(false);
  });

  it('stannar mot bänken', () => {
    const p = createPlayer();
    run(p, input(0, -1), 2);
    expect(p.pos.z).toBeGreaterThanOrEqual(BENCH_NORTH.maxZ + CONFIG.player.radius - 0.001);
  });

  it('glider längs bänken när man går snett mot den', () => {
    const p = createPlayer();
    const startX = p.pos.x;
    run(p, input(1, -1), 1);
    expect(p.pos.x).toBeGreaterThan(startX + 1);
  });

  it('stannar vid rummets väggar', () => {
    const p = createPlayer();
    p.pos = { x: 0, z: 0 };
    run(p, input(-1, 0), 5);
    expect(p.pos.x).toBeCloseTo(ROOM.minX + CONFIG.player.radius);
  });

  it('kan inte röra sig när hen har fastnat eller står i duschen', () => {
    const p = createPlayer();
    const start = { ...p.pos };
    stunPlayer(p, 'talk', 3);
    run(p, input(1, 0), 0.5);
    expect(p.pos).toEqual(start);

    const q = createPlayer();
    q.inBooth = 1;
    run(q, input(1, 0), 0.5);
    expect(q.pos).toEqual(start);
  });

  it('stun räknar ner och nollställs', () => {
    const p = createPlayer();
    stunPlayer(p, 'slip', 1.5);
    expect(p.stunKind).toBe('slip');
    tickStun(p, 1);
    expect(p.stunLeft).toBeCloseTo(0.5);
    tickStun(p, 1);
    expect(p.stunLeft).toBe(0);
    expect(p.stunKind).toBe('none');
  });

  it('en kortare stun ersätter inte en längre', () => {
    const p = createPlayer();
    stunPlayer(p, 'talk', 3);
    stunPlayer(p, 'slip', 1.5);
    expect(p.stunLeft).toBe(3);
    expect(p.stunKind).toBe('talk');
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/player.test.ts`
Förväntat: FAIL. `../src/sim/player` går inte att importera.

- [ ] **Steg 3: Skapa `src/sim/player.ts`**

```ts
import { CONFIG } from '../config';
import { circleHitsRect, clamp } from './geometry';
import { COLLIDERS, PLAYER_START, ROOM } from './layout';
import type { InputState, Vec2 } from './types';

export type StunKind = 'none' | 'slip' | 'talk';

export interface PlayerState {
  pos: Vec2;
  /** Riktning i radianer: 0 pekar mot kameran (+z), π/2 åt höger (+x). */
  facing: number;
  moving: boolean;
  /** Sant när spelaren rör sig i full fart (då kan man halka). */
  running: boolean;
  stunLeft: number;
  stunKind: StunKind;
  /** Index för duschbåset spelaren står i, annars null. */
  inBooth: number | null;
}

export function createPlayer(): PlayerState {
  return {
    pos: { ...PLAYER_START },
    facing: 0,
    moving: false,
    running: false,
    stunLeft: 0,
    stunKind: 'none',
    inBooth: null,
  };
}

export function canMove(p: PlayerState): boolean {
  return p.stunLeft <= 0 && p.inBooth === null;
}

function blocked(pos: Vec2): boolean {
  return COLLIDERS.some((rect) => circleHitsRect(pos, CONFIG.player.radius, rect));
}

export function movePlayer(p: PlayerState, input: InputState, dt: number): void {
  p.moving = false;
  p.running = false;
  if (!canMove(p)) return;

  const strength = Math.min(1, Math.hypot(input.moveX, input.moveZ));
  if (strength < 0.05) return;
  const length = Math.hypot(input.moveX, input.moveZ);
  const dirX = input.moveX / length;
  const dirZ = input.moveZ / length;

  const careful = strength < CONFIG.player.walkThreshold;
  const speed = CONFIG.player.speed * (careful ? CONFIG.player.walkFactor : 1);
  const r = CONFIG.player.radius;

  // Flytta en axel i taget så att spelaren glider längs väggar i stället för att fastna.
  const nextX = clamp(p.pos.x + dirX * speed * dt, ROOM.minX + r, ROOM.maxX - r);
  if (!blocked({ x: nextX, z: p.pos.z })) p.pos.x = nextX;
  const nextZ = clamp(p.pos.z + dirZ * speed * dt, ROOM.minZ + r, ROOM.maxZ - r);
  if (!blocked({ x: p.pos.x, z: nextZ })) p.pos.z = nextZ;

  p.facing = Math.atan2(dirX, dirZ);
  p.moving = true;
  p.running = !careful;
}

/** Gör att spelaren fastnar. En pågående längre väntan förkortas aldrig. */
export function stunPlayer(p: PlayerState, kind: Exclude<StunKind, 'none'>, seconds: number): void {
  if (seconds > p.stunLeft) {
    p.stunLeft = seconds;
    p.stunKind = kind;
  }
}

export function tickStun(p: PlayerState, dt: number): void {
  if (p.stunLeft <= 0) return;
  p.stunLeft = Math.max(0, p.stunLeft - dt);
  if (p.stunLeft === 0) p.stunKind = 'none';
}
```

- [ ] **Steg 4: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/player.test.ts`
Förväntat: PASS, 10 tester.

- [ ] **Steg 5: Commit**

```bash
git add src/sim/player.ts tests/player.test.ts
git commit -m "feat: spelarens rörelse, kollision och stun"
```

---

### Uppgift 7: Uppgifterna

Reglerna för vilken uppgift som får göras när, hur lång tid den tar, och vilken klädsel figuren har. Handduken är frivillig men måste hämtas före duschen.

**Filer:**
- Skapa: `src/sim/tasks.ts`
- Test: `tests/tasks.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/tasks.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import {
  canStartTask,
  createTasks,
  nextRequiredTask,
  outfitOf,
  REQUIRED_TASKS,
  TASK_LABELS,
  TASK_ORDER,
  taskDuration,
} from '../src/sim/tasks';

describe('tasks', () => {
  it('börjar med att bara utrustningen och handduken går att göra', () => {
    const t = createTasks();
    const startable = TASK_ORDER.filter((task) => canStartTask(task, t, true));
    expect(startable).toEqual(['undress', 'towel']);
  });

  it('kräver rätt ordning', () => {
    const t = createTasks();
    expect(canStartTask('packTrunk', t, true)).toBe(false);
    t.undress = true;
    expect(canStartTask('packTrunk', t, true)).toBe(true);
    expect(canStartTask('shower', t, true)).toBe(false);
    t.packTrunk = true;
    expect(canStartTask('shower', t, true)).toBe(true);
    expect(canStartTask('dry', t, true)).toBe(false);
    t.shower = true;
    expect(canStartTask('dry', t, true)).toBe(true);
    t.dry = true;
    expect(canStartTask('dress', t, true)).toBe(true);
    t.dress = true;
    expect(canStartTask('grabBag', t, true)).toBe(true);
    expect(canStartTask('exit', t, true)).toBe(false);
    t.grabBag = true;
    expect(canStartTask('exit', t, true)).toBe(true);
  });

  it('en klar uppgift går inte att göra om', () => {
    const t = createTasks();
    t.undress = true;
    expect(canStartTask('undress', t, true)).toBe(false);
  });

  it('handduken är frivillig men måste hämtas före duschen', () => {
    const t = createTasks();
    t.undress = true;
    t.packTrunk = true;
    expect(canStartTask('shower', t, true)).toBe(true);
    t.shower = true;
    expect(canStartTask('towel', t, true)).toBe(false);
  });

  it('det går inte att klä på sig utan båda strumporna', () => {
    const t = createTasks();
    t.undress = t.packTrunk = t.shower = t.dry = true;
    expect(canStartTask('dress', t, false)).toBe(false);
    expect(canStartTask('dress', t, true)).toBe(true);
  });

  it('att torka sig går fortare med handduk', () => {
    const t = createTasks();
    expect(taskDuration('dry', t)).toBe(CONFIG.tasks.dryWithoutTowel);
    t.towel = true;
    expect(taskDuration('dry', t)).toBe(CONFIG.tasks.dryWithTowel);
  });

  it('nextRequiredTask hoppar över handduken', () => {
    const t = createTasks();
    expect(nextRequiredTask(t)).toBe('undress');
    t.undress = true;
    t.packTrunk = true;
    expect(nextRequiredTask(t)).toBe('shower');
    for (const task of REQUIRED_TASKS) t[task] = true;
    expect(nextRequiredTask(t)).toBeNull();
  });

  it('klädseln följer uppgifterna', () => {
    const t = createTasks();
    expect(outfitOf(t)).toBe('gear');
    t.undress = true;
    expect(outfitOf(t)).toBe('baseLayer');
    t.shower = true;
    expect(outfitOf(t)).toBe('baseLayer');
    t.towel = true;
    expect(outfitOf(t)).toBe('towel');
    t.dress = true;
    expect(outfitOf(t)).toBe('clothes');
  });

  it('alla uppgifter har en svensk etikett', () => {
    for (const task of TASK_ORDER) expect(TASK_LABELS[task].length).toBeGreaterThan(0);
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/tasks.test.ts`
Förväntat: FAIL. `../src/sim/tasks` går inte att importera.

- [ ] **Steg 3: Skapa `src/sim/tasks.ts`**

```ts
import { CONFIG } from '../config';

export type TaskId =
  | 'undress'
  | 'packTrunk'
  | 'towel'
  | 'shower'
  | 'dry'
  | 'dress'
  | 'grabBag'
  | 'exit';

/** Ordningen som uppgifterna visas i checklistan. */
export const TASK_ORDER: readonly TaskId[] = [
  'undress',
  'packTrunk',
  'towel',
  'shower',
  'dry',
  'dress',
  'grabBag',
  'exit',
];

/** Allt utom handduken måste göras för att vinna. */
export const REQUIRED_TASKS: readonly TaskId[] = TASK_ORDER.filter((task) => task !== 'towel');

export const TASK_LABELS: Record<TaskId, string> = {
  undress: 'Ta av utrustningen',
  packTrunk: 'Packa trunken',
  towel: 'Hämta handduken',
  shower: 'Duscha',
  dry: 'Torka dig',
  dress: 'Klä på dig',
  grabBag: 'Ta väska och klubba',
  exit: 'Spring ut!',
};

export type TaskState = Record<TaskId, boolean>;

export type Outfit = 'gear' | 'baseLayer' | 'towel' | 'clothes';

export function createTasks(): TaskState {
  return {
    undress: false,
    packTrunk: false,
    towel: false,
    shower: false,
    dry: false,
    dress: false,
    grabBag: false,
    exit: false,
  };
}

export function canStartTask(task: TaskId, t: TaskState, sockFound: boolean): boolean {
  if (t[task]) return false;
  switch (task) {
    case 'undress':
      return true;
    case 'packTrunk':
      return t.undress;
    case 'towel':
      return !t.shower;
    case 'shower':
      return t.packTrunk;
    case 'dry':
      return t.shower;
    case 'dress':
      return t.dry && sockFound;
    case 'grabBag':
      return t.dress;
    case 'exit':
      return t.grabBag;
  }
}

export function taskDuration(task: TaskId, t: TaskState): number {
  switch (task) {
    case 'undress':
      return CONFIG.tasks.undress;
    case 'packTrunk':
      return CONFIG.tasks.packTrunk;
    case 'towel':
      return CONFIG.tasks.towel;
    case 'shower':
      return CONFIG.tasks.shower;
    case 'dry':
      return t.towel ? CONFIG.tasks.dryWithTowel : CONFIG.tasks.dryWithoutTowel;
    case 'dress':
      return CONFIG.tasks.dress;
    case 'grabBag':
      return CONFIG.tasks.grabBag;
    case 'exit':
      return 0;
  }
}

export function nextRequiredTask(t: TaskState): TaskId | null {
  return REQUIRED_TASKS.find((task) => !t[task]) ?? null;
}

export function outfitOf(t: TaskState): Outfit {
  if (!t.undress) return 'gear';
  if (t.dress) return 'clothes';
  if (t.shower && t.towel) return 'towel';
  return 'baseLayer';
}
```

- [ ] **Steg 4: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/tasks.test.ts`
Förväntat: PASS, 9 tester.

- [ ] **Steg 5: Commit**

```bash
git add src/sim/tasks.ts tests/tasks.test.ts
git commit -m "feat: uppgifternas ordning, tider och klädsel"
```

---

### Uppgift 8: Poäng

**Filer:**
- Skapa: `src/sim/scoring.ts`
- Test: `tests/scoring.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/scoring.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { computeScore, type RoundStats } from '../src/sim/scoring';

const base: RoundStats = { won: true, timeLeft: 20.9, usedTowel: false, slips: 1, parentCaught: 1 };

describe('computeScore', () => {
  it('ger noll poäng och noll stjärnor vid förlust', () => {
    expect(computeScore({ ...base, won: false })).toEqual({ points: 0, stars: 0, lines: [] });
  });

  it('ger 10 poäng per hel sekund kvar', () => {
    const result = computeScore(base);
    expect(result.points).toBe(200);
    expect(result.lines).toEqual([{ label: 'Tid kvar (20 s)', points: 200 }]);
  });

  it('lägger till bonusar som spelaren har förtjänat', () => {
    const result = computeScore({ ...base, usedTowel: true, slips: 0, parentCaught: 0 });
    expect(result.points).toBe(500);
    expect(result.lines.map((line) => line.label)).toEqual([
      'Tid kvar (20 s)',
      'Torkade dig med handduk',
      'Halkade aldrig',
      'Slapp föräldern',
    ]);
  });

  it('delar ut stjärnor efter tid kvar', () => {
    expect(computeScore({ ...base, timeLeft: 3 }).stars).toBe(1);
    expect(computeScore({ ...base, timeLeft: 14.9 }).stars).toBe(1);
    expect(computeScore({ ...base, timeLeft: 15 }).stars).toBe(2);
    expect(computeScore({ ...base, timeLeft: 30 }).stars).toBe(3);
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/scoring.test.ts`
Förväntat: FAIL. `../src/sim/scoring` går inte att importera.

- [ ] **Steg 3: Skapa `src/sim/scoring.ts`**

```ts
import { CONFIG } from '../config';

export interface RoundStats {
  won: boolean;
  timeLeft: number;
  usedTowel: boolean;
  slips: number;
  parentCaught: number;
}

export interface ScoreLine {
  label: string;
  points: number;
}

export interface ScoreResult {
  points: number;
  stars: number;
  lines: ScoreLine[];
}

export function computeScore(stats: RoundStats): ScoreResult {
  if (!stats.won) return { points: 0, stars: 0, lines: [] };

  const c = CONFIG.scoring;
  const seconds = Math.floor(stats.timeLeft);
  const lines: ScoreLine[] = [{ label: `Tid kvar (${seconds} s)`, points: seconds * c.perSecond }];
  if (stats.usedTowel) lines.push({ label: 'Torkade dig med handduk', points: c.towelBonus });
  if (stats.slips === 0) lines.push({ label: 'Halkade aldrig', points: c.noSlipBonus });
  if (stats.parentCaught === 0) lines.push({ label: 'Slapp föräldern', points: c.noParentBonus });

  const points = lines.reduce((sum, line) => sum + line.points, 0);
  const stars = seconds >= c.threeStarSeconds ? 3 : seconds >= c.twoStarSeconds ? 2 : 1;
  return { points, stars, lines };
}
```

- [ ] **Steg 4: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/scoring.test.ts`
Förväntat: PASS, 4 tester.

- [ ] **Steg 5: Commit**

```bash
git add src/sim/scoring.ts tests/scoring.test.ts
git commit -m "feat: poäng och stjärnor"
```

---

### Uppgift 9: Hinder – fulla duschar

Tre bås. Lagkamrater tar lediga bås slumpvis, men ett bås som just blivit ledigt står ledigt en stund så att spelaren hinner dit. Vattnet kan bli kallt en gång per runda.

**Filer:**
- Skapa: `src/sim/obstacles/showers.ts`
- Test: `tests/showers.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/showers.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import {
  enterBooth,
  initShowers,
  isBoothFree,
  leaveBooth,
  tickColdWater,
  updateShowers,
  type ShowersState,
} from '../src/sim/obstacles/showers';
import { createRng } from '../src/sim/rng';

const DT = 0.1;

function allFree(): ShowersState {
  return {
    booths: Array.from({ length: 3 }, () => ({ occupant: 'none' as const, busyLeft: 0, freeFor: 0 })),
    coldPlanned: false,
    coldAt: 0.5,
    coldLeft: 0,
    coldDone: false,
  };
}

describe('showers', () => {
  it('börjar med två eller tre upptagna bås', () => {
    const c = CONFIG.showers;
    for (let seed = 1; seed <= 100; seed++) {
      const s = initShowers(createRng(seed));
      expect(s.booths).toHaveLength(c.count);
      const busy = s.booths.filter((b) => b.occupant === 'npc');
      expect(busy.length).toBeGreaterThanOrEqual(c.initialBusyMin);
      expect(busy.length).toBeLessThanOrEqual(c.initialBusyMax);
      for (const booth of busy) {
        expect(booth.busyLeft).toBeGreaterThanOrEqual(c.initialTimeMin);
        expect(booth.busyLeft).toBeLessThanOrEqual(c.initialTimeMax);
      }
    }
  });

  it('ett bås blir ledigt när lagkamraten är klar', () => {
    const s = allFree();
    s.booths[0] = { occupant: 'npc', busyLeft: 1, freeFor: 0 };
    const rng = createRng(1);
    for (let i = 0; i < 9; i++) updateShowers(s, DT, rng);
    expect(isBoothFree(s, 0)).toBe(false);
    for (let i = 0; i < 2; i++) updateShowers(s, DT, rng);
    expect(isBoothFree(s, 0)).toBe(true);
  });

  it('ett ledigt bås står ledigt minst freeGrace sekunder', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const s = allFree();
      const rng = createRng(seed);
      const steps = Math.floor((CONFIG.showers.freeGrace - 0.2) / DT);
      for (let i = 0; i < steps; i++) updateShowers(s, DT, rng);
      expect(s.booths.every((b) => b.occupant === 'none')).toBe(true);
    }
  });

  it('lediga bås tas så småningom av lagkamrater', () => {
    const s = allFree();
    const rng = createRng(4);
    let everTaken = false;
    for (let i = 0; i < 1200; i++) {
      updateShowers(s, DT, rng);
      if (s.booths.some((b) => b.occupant === 'npc')) everTaken = true;
    }
    expect(everTaken).toBe(true);
  });

  it('spelaren kan bara gå in i ett ledigt bås', () => {
    const s = allFree();
    s.booths[1] = { occupant: 'npc', busyLeft: 10, freeFor: 0 };
    expect(enterBooth(s, 1)).toBe(false);
    expect(enterBooth(s, 0)).toBe(true);
    expect(s.booths[0].occupant).toBe('player');
    expect(isBoothFree(s, 0)).toBe(false);
  });

  it('ingen lagkamrat tar spelarens bås', () => {
    const s = allFree();
    enterBooth(s, 0);
    const rng = createRng(2);
    for (let i = 0; i < 1200; i++) updateShowers(s, DT, rng);
    expect(s.booths[0].occupant).toBe('player');
  });

  it('båset blir ledigt när spelaren går ut', () => {
    const s = allFree();
    enterBooth(s, 2);
    leaveBooth(s, 2);
    expect(isBoothFree(s, 2)).toBe(true);
  });

  it('leaveBooth rör inte en lagkamrats bås', () => {
    const s = allFree();
    s.booths[1] = { occupant: 'npc', busyLeft: 10, freeFor: 0 };
    leaveBooth(s, 1);
    expect(s.booths[1].occupant).toBe('npc');
  });

  it('kallt vatten pausar duschen en gång i ungefär coldPause sekunder', () => {
    const s = allFree();
    s.coldPlanned = true;
    s.coldAt = 0.5;

    expect(tickColdWater(s, 0.4, DT)).toEqual({ paused: false, started: false });
    expect(tickColdWater(s, 0.5, DT)).toEqual({ paused: true, started: true });

    let pausedTicks = 1;
    for (let i = 0; i < 100; i++) {
      if (tickColdWater(s, 0.5, DT).paused) pausedTicks++;
    }
    const expected = CONFIG.showers.coldPause / DT;
    expect(pausedTicks).toBeGreaterThanOrEqual(expected);
    expect(pausedTicks).toBeLessThanOrEqual(expected + 2);
    expect(tickColdWater(s, 0.9, DT)).toEqual({ paused: false, started: false });
  });

  it('utan planerat kallvatten pausas duschen aldrig', () => {
    const s = allFree();
    for (let progress = 0; progress <= 1; progress += 0.05) {
      expect(tickColdWater(s, progress, DT).paused).toBe(false);
    }
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/showers.test.ts`
Förväntat: FAIL. `../src/sim/obstacles/showers` går inte att importera.

- [ ] **Steg 3: Skapa `src/sim/obstacles/showers.ts`**

```ts
import { CONFIG } from '../../config';
import type { Rng } from '../rng';

export type Occupant = 'none' | 'npc' | 'player';

export interface Booth {
  occupant: Occupant;
  /** Sekunder kvar för en lagkamrat som duschar. */
  busyLeft: number;
  /** Hur länge båset har stått ledigt. */
  freeFor: number;
}

export interface ShowersState {
  booths: Booth[];
  coldPlanned: boolean;
  /** Andel av duschen (0–1) där vattnet blir kallt. */
  coldAt: number;
  coldLeft: number;
  coldDone: boolean;
}

export function initShowers(rng: Rng): ShowersState {
  const c = CONFIG.showers;
  const busyCount = rng.int(c.initialBusyMin, c.initialBusyMax);
  const indices = Array.from({ length: c.count }, (_, i) => i);
  const busy = new Set(rng.shuffle(indices).slice(0, busyCount));
  const booths: Booth[] = indices.map((i) =>
    busy.has(i)
      ? { occupant: 'npc', busyLeft: rng.range(c.initialTimeMin, c.initialTimeMax), freeFor: 0 }
      : { occupant: 'none', busyLeft: 0, freeFor: 0 },
  );
  return {
    booths,
    coldPlanned: rng.chance(c.coldChance),
    coldAt: rng.range(0.3, 0.7),
    coldLeft: 0,
    coldDone: false,
  };
}

export function updateShowers(s: ShowersState, dt: number, rng: Rng): void {
  const c = CONFIG.showers;
  for (const booth of s.booths) {
    if (booth.occupant === 'npc') {
      booth.busyLeft -= dt;
      if (booth.busyLeft <= 0) {
        booth.occupant = 'none';
        booth.busyLeft = 0;
        booth.freeFor = 0;
      }
    } else if (booth.occupant === 'none') {
      booth.freeFor += dt;
      if (booth.freeFor >= c.freeGrace && rng.chance(c.npcTakeRate * dt)) {
        booth.occupant = 'npc';
        booth.busyLeft = rng.range(c.npcTimeMin, c.npcTimeMax);
      }
    }
  }
}

export function isBoothFree(s: ShowersState, index: number): boolean {
  return s.booths[index].occupant === 'none';
}

export function enterBooth(s: ShowersState, index: number): boolean {
  if (!isBoothFree(s, index)) return false;
  s.booths[index].occupant = 'player';
  return true;
}

export function leaveBooth(s: ShowersState, index: number): void {
  const booth = s.booths[index];
  if (booth.occupant !== 'player') return;
  booth.occupant = 'none';
  booth.freeFor = 0;
}

/**
 * Anropas varje bild medan spelaren duschar. `progress01` är hur långt
 * duschen har kommit (0–1). Vattnet kan bli kallt högst en gång per runda.
 */
export function tickColdWater(
  s: ShowersState,
  progress01: number,
  dt: number,
): { paused: boolean; started: boolean } {
  if (s.coldLeft > 0) {
    s.coldLeft = Math.max(0, s.coldLeft - dt);
    return { paused: true, started: false };
  }
  if (s.coldPlanned && !s.coldDone && progress01 >= s.coldAt) {
    s.coldDone = true;
    s.coldLeft = CONFIG.showers.coldPause;
    return { paused: true, started: true };
  }
  return { paused: false, started: false };
}
```

- [ ] **Steg 4: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/showers.test.ts`
Förväntat: PASS, 10 tester.

- [ ] **Steg 5: Commit**

```bash
git add src/sim/obstacles/showers.ts tests/showers.test.ts
git commit -m "feat: hinder – fulla duschar och kallt vatten"
```

---

### Uppgift 10: Hinder – försvunnen strumpa

**Filer:**
- Skapa: `src/sim/obstacles/sock.ts`
- Test: `tests/sock.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/sock.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { initSock, searchSpot } from '../src/sim/obstacles/sock';
import { createRng } from '../src/sim/rng';

describe('sock', () => {
  it('gömmer strumpan på ett giltigt ställe och varierar mellan frön', () => {
    const places = new Set<number>();
    for (let seed = 1; seed <= 100; seed++) {
      const s = initSock(createRng(seed), 6);
      expect(s.hiddenAt).toBeGreaterThanOrEqual(0);
      expect(s.hiddenAt).toBeLessThan(6);
      expect(s.searched).toEqual([false, false, false, false, false, false]);
      expect(s.found).toBe(false);
      places.add(s.hiddenAt);
    }
    expect(places.size).toBe(6);
  });

  it('fel ställe är tomt och går inte att söka igen', () => {
    const s = initSock(createRng(1), 6);
    const wrong = (s.hiddenAt + 1) % 6;
    expect(searchSpot(s, wrong)).toBe('empty');
    expect(s.found).toBe(false);
    expect(searchSpot(s, wrong)).toBe('already');
  });

  it('rätt ställe hittar strumpan', () => {
    const s = initSock(createRng(1), 6);
    expect(searchSpot(s, s.hiddenAt)).toBe('found');
    expect(s.found).toBe(true);
  });

  it('efter att strumpan är hittad finns inget mer att leta efter', () => {
    const s = initSock(createRng(1), 6);
    searchSpot(s, s.hiddenAt);
    expect(searchSpot(s, (s.hiddenAt + 1) % 6)).toBe('already');
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/sock.test.ts`
Förväntat: FAIL. `../src/sim/obstacles/sock` går inte att importera.

- [ ] **Steg 3: Skapa `src/sim/obstacles/sock.ts`**

```ts
import type { Rng } from '../rng';

export interface SockState {
  /** Index i HIDING_SPOTS där den borttappade strumpan ligger. */
  hiddenAt: number;
  searched: boolean[];
  found: boolean;
}

export type SearchResult = 'found' | 'empty' | 'already';

export function initSock(rng: Rng, spotCount: number): SockState {
  return {
    hiddenAt: rng.int(0, spotCount - 1),
    searched: Array.from({ length: spotCount }, () => false),
    found: false,
  };
}

export function searchSpot(s: SockState, index: number): SearchResult {
  if (s.found || s.searched[index]) return 'already';
  s.searched[index] = true;
  if (index === s.hiddenAt) {
    s.found = true;
    return 'found';
  }
  return 'empty';
}
```

- [ ] **Steg 4: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/sock.test.ts`
Förväntat: PASS, 4 tester.

- [ ] **Steg 5: Commit**

```bash
git add src/sim/obstacles/sock.ts tests/sock.test.ts
git commit -m "feat: hinder – försvunnen strumpa"
```

---

### Uppgift 11: Hinder – förälder i dörren

Föräldern går igenom fyra faser: borta → knackar (varning) → tittar → pratar (om spelaren syns) → borta. Synfältet är en kon från dörren in i rummet. Duschdelen syns aldrig, och den som står precis vid dörren syns alltid.

**Filer:**
- Skapa: `src/sim/obstacles/parent.ts`
- Test: `tests/parent.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/parent.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { DOOR, SPOT } from '../src/sim/layout';
import {
  initParent,
  PARENT_LINES,
  parentBlocksDoor,
  parentSees,
  updateParent,
  type ParentEvent,
  type ParentState,
} from '../src/sim/obstacles/parent';
import { createRng } from '../src/sim/rng';
import type { Vec2 } from '../src/sim/types';

const DT = 0.1;
const HIDDEN: Vec2 = { x: 5, z: 3 };
const VISIBLE: Vec2 = { x: 0, z: 0 };

function parentWith(schedule: number[]): ParentState {
  return { schedule, nextVisit: 0, phase: 'away', phaseLeft: 0, line: '' };
}

/** Kör föräldern från `from` till `to` sekunder och samlar händelserna. */
function run(s: ParentState, from: number, to: number, playerPos: Vec2): ParentEvent[] {
  const rng = createRng(1);
  const events: ParentEvent[] = [];
  for (let t = from; t < to; t += DT) {
    const event = updateParent(s, DT, t, playerPos, rng);
    if (event) events.push(event);
  }
  return events;
}

describe('parentSees', () => {
  it('ser mitt i rummet och spelarens plats', () => {
    expect(parentSees(VISIBLE)).toBe(true);
    expect(parentSees(SPOT)).toBe(true);
  });

  it('ser alltid den som står precis vid dörren', () => {
    expect(parentSees(DOOR)).toBe(true);
    expect(parentSees({ x: -6.5, z: 1 })).toBe(true);
  });

  it('ser inte hörnet bredvid dörren', () => {
    expect(parentSees({ x: -6, z: -4 })).toBe(false);
    expect(parentSees({ x: -6, z: 4 })).toBe(false);
  });

  it('ser inte in i duschdelen eller längre än räckvidden', () => {
    expect(parentSees({ x: 5, z: 0 })).toBe(false);
    expect(parentSees({ x: 3.5, z: 0 })).toBe(false);
  });
});

describe('parent', () => {
  it('planerar besök enligt konfigurationen', () => {
    const c = CONFIG.parent;
    for (let seed = 1; seed <= 50; seed++) {
      const s = initParent(createRng(seed));
      expect(s.schedule).toHaveLength(c.visits);
      expect(s.schedule[0]).toBeGreaterThanOrEqual(c.earliest);
      expect(s.schedule[1]).toBeLessThanOrEqual(c.latest);
      expect(s.schedule[1] - s.schedule[0]).toBeGreaterThanOrEqual(c.minGap);
      expect(s.phase).toBe('away');
    }
  });

  it('knackar först, tittar sedan och går om ingen syns', () => {
    const s = parentWith([10]);
    expect(run(s, 0, 9.9, HIDDEN)).toEqual([]);
    expect(s.phase).toBe('away');

    expect(run(s, 10, 10.1, HIDDEN)).toEqual([{ type: 'knock' }]);
    expect(s.phase).toBe('warning');
    expect(parentBlocksDoor(s)).toBe(false);

    run(s, 10.1, 10.1 + CONFIG.parent.warning + 0.2, HIDDEN);
    expect(s.phase).toBe('watching');
    expect(parentBlocksDoor(s)).toBe(true);

    const events = run(s, 13, 13 + CONFIG.parent.stay + 0.5, HIDDEN);
    expect(events).toEqual([]);
    expect(s.phase).toBe('away');
  });

  it('fångar en spelare som syns och går sedan', () => {
    const s = parentWith([1]);
    const events = run(s, 0, 4, VISIBLE);
    expect(events[0]).toEqual({ type: 'knock' });
    expect(events[1]?.type).toBe('caught');
    const caught = events[1] as { type: 'caught'; line: string };
    expect(PARENT_LINES).toContain(caught.line);
    expect(events).toHaveLength(2);
    expect(s.phase).toBe('talking');
    expect(parentBlocksDoor(s)).toBe(true);

    run(s, 4, 4 + CONFIG.parent.stun + 0.5, VISIBLE);
    expect(s.phase).toBe('away');
    expect(parentBlocksDoor(s)).toBe(false);
  });

  it('kommer tillbaka för nästa besök', () => {
    const s = parentWith([1, 30]);
    run(s, 0, 20, HIDDEN);
    expect(s.phase).toBe('away');
    const events = run(s, 20, 31, HIDDEN);
    expect(events).toEqual([{ type: 'knock' }]);
    expect(s.nextVisit).toBe(2);
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/parent.test.ts`
Förväntat: FAIL. `../src/sim/obstacles/parent` går inte att importera.

- [ ] **Steg 3: Skapa `src/sim/obstacles/parent.ts`**

```ts
import { CONFIG } from '../../config';
import { PARENT_POS, SHOWER_ZONE_X } from '../layout';
import type { Rng } from '../rng';
import { scheduleTimes } from '../schedule';
import type { Vec2 } from '../types';

export type ParentPhase = 'away' | 'warning' | 'watching' | 'talking';

export interface ParentState {
  /** Tidpunkter (sekunder in i rundan) då det knackar på dörren. */
  schedule: number[];
  nextVisit: number;
  phase: ParentPhase;
  phaseLeft: number;
  line: string;
}

export type ParentEvent = { type: 'knock' } | { type: 'caught'; line: string } | null;

export const PARENT_LINES: readonly string[] = [
  'Har du druckit vatten?',
  'Glöm inte mössan!',
  'Får jag ta en bild?',
  'Har du packat skridskoskydden?',
  'Kom ihåg att tacka tränaren!',
];

export function initParent(rng: Rng): ParentState {
  const c = CONFIG.parent;
  return {
    schedule: scheduleTimes(rng, c.visits, c.earliest, c.latest, c.minGap),
    nextVisit: 0,
    phase: 'away',
    phaseLeft: 0,
    line: '',
  };
}

/** Den som står så här nära föräldern syns alltid, oavsett riktning. */
const CLOSE_RANGE = 1.2;

/** Föräldern står i dörren och tittar in i rummet (+x). Duschdelen syns inte. */
export function parentSees(pos: Vec2): boolean {
  if (pos.x >= SHOWER_ZONE_X) return false;
  const dx = pos.x - PARENT_POS.x;
  const dz = pos.z - PARENT_POS.z;
  const distance = Math.hypot(dx, dz);
  if (distance > CONFIG.parent.coneRange) return false;
  if (distance < CLOSE_RANGE) return true;
  const angle = Math.atan2(Math.abs(dz), dx);
  return angle <= (CONFIG.parent.coneHalfAngleDeg * Math.PI) / 180;
}

export function parentBlocksDoor(s: ParentState): boolean {
  return s.phase === 'watching' || s.phase === 'talking';
}

export function updateParent(
  s: ParentState,
  dt: number,
  elapsed: number,
  playerPos: Vec2,
  rng: Rng,
): ParentEvent {
  const c = CONFIG.parent;
  switch (s.phase) {
    case 'away':
      if (s.nextVisit < s.schedule.length && elapsed >= s.schedule[s.nextVisit]) {
        s.nextVisit++;
        s.phase = 'warning';
        s.phaseLeft = c.warning;
        return { type: 'knock' };
      }
      return null;
    case 'warning':
      s.phaseLeft -= dt;
      if (s.phaseLeft <= 0) {
        s.phase = 'watching';
        s.phaseLeft = c.stay;
      }
      return null;
    case 'watching':
      if (parentSees(playerPos)) {
        s.phase = 'talking';
        s.phaseLeft = c.stun;
        s.line = rng.pick(PARENT_LINES);
        return { type: 'caught', line: s.line };
      }
      s.phaseLeft -= dt;
      if (s.phaseLeft <= 0) s.phase = 'away';
      return null;
    case 'talking':
      s.phaseLeft -= dt;
      if (s.phaseLeft <= 0) s.phase = 'away';
      return null;
  }
}
```

- [ ] **Steg 4: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/parent.test.ts`
Förväntat: PASS, 8 tester.

- [ ] **Steg 5: Commit**

```bash
git add src/sim/obstacles/parent.ts tests/parent.test.ts
git commit -m "feat: hinder – förälder i dörren"
```

---

### Uppgift 12: Hinder – pratglad lagkamrat

Lagkamraten går rakt mot spelaren men är långsammare och får inte lämna huvudrummet. Spelaren kan alltså springa ifrån eller gömma sig i duschdelen.

**Filer:**
- Skapa: `src/sim/obstacles/chatty.ts`
- Test: `tests/chatty.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/chatty.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { dist, pointInRect } from '../src/sim/geometry';
import { CHATTY_HOME, NPC_AREA } from '../src/sim/layout';
import {
  CHATTY_LINES,
  initChatty,
  updateChatty,
  type ChattyEvent,
  type ChattyState,
} from '../src/sim/obstacles/chatty';
import { createRng } from '../src/sim/rng';
import type { Vec2 } from '../src/sim/types';

const DT = 0.1;

function chattyWith(schedule: number[]): ChattyState {
  return { ...initChatty(createRng(1)), schedule };
}

function run(
  s: ChattyState,
  from: number,
  to: number,
  playerPos: Vec2,
  playerInBooth = false,
): ChattyEvent[] {
  const rng = createRng(1);
  const events: ChattyEvent[] = [];
  for (let t = from; t < to; t += DT) {
    const event = updateChatty(s, DT, t, playerPos, playerInBooth, rng);
    if (event) events.push(event);
    expect(pointInRect(s.pos, NPC_AREA)).toBe(true);
  }
  return events;
}

describe('chatty', () => {
  it('planerar två pratstunder och börjar hemma', () => {
    const c = CONFIG.chatty;
    const s = initChatty(createRng(3));
    expect(s.schedule).toHaveLength(c.visits);
    expect(s.schedule[0]).toBeGreaterThanOrEqual(c.earliest);
    expect(s.schedule[1] - s.schedule[0]).toBeGreaterThanOrEqual(c.minGap);
    expect(s.pos).toEqual(CHATTY_HOME);
    expect(s.phase).toBe('idle');
  });

  it('står still tills det är dags', () => {
    const s = chattyWith([5]);
    run(s, 0, 4.9, { x: 0, z: 0 });
    expect(s.pos).toEqual(CHATTY_HOME);
    expect(s.phase).toBe('idle');
  });

  it('går mot spelaren i 70 % av spelarens fart', () => {
    const s = chattyWith([0]);
    const player = { x: 3, z: -3 };
    const before = dist(s.pos, player);
    run(s, 0, 1.1, player);
    const speed = CONFIG.player.speed * CONFIG.chatty.speedFactor;
    expect(before - dist(s.pos, player)).toBeCloseTo(speed * 1, 0);
    expect(s.moving).toBe(true);
  });

  it('fångar en spelare som står still och går sedan hem', () => {
    const s = chattyWith([0]);
    const player = { x: -3, z: 1 };
    const events = run(s, 0, 3, player);
    expect(events).toHaveLength(1);
    const caught = events[0] as { type: 'caught'; line: string };
    expect(caught.type).toBe('caught');
    expect(CHATTY_LINES).toContain(caught.line);
    expect(s.phase).toBe('talking');

    run(s, 3, 3 + CONFIG.chatty.stun + 3, player);
    expect(s.phase).toBe('idle');
    expect(s.pos).toEqual(CHATTY_HOME);
  });

  it('ger upp om spelaren håller sig i duschdelen', () => {
    const s = chattyWith([0]);
    const events = run(s, 0, CONFIG.chatty.giveUpAfter + 6, { x: 5, z: 2 });
    expect(events).toEqual([]);
    expect(s.phase).toBe('idle');
  });

  it('fångar inte en spelare som står i duschen', () => {
    const s = chattyWith([0]);
    const events = run(s, 0, 5, { x: -3, z: 3 }, true);
    expect(events).toEqual([]);
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/chatty.test.ts`
Förväntat: FAIL. `../src/sim/obstacles/chatty` går inte att importera.

- [ ] **Steg 3: Skapa `src/sim/obstacles/chatty.ts`**

```ts
import { CONFIG } from '../../config';
import { clamp, dist } from '../geometry';
import { CHATTY_HOME, NPC_AREA } from '../layout';
import type { Rng } from '../rng';
import { scheduleTimes } from '../schedule';
import type { Vec2 } from '../types';

export type ChattyPhase = 'idle' | 'chasing' | 'talking' | 'returning';

export interface ChattyState {
  /** Tidpunkter (sekunder in i rundan) då lagkamraten får lust att prata. */
  schedule: number[];
  nextVisit: number;
  phase: ChattyPhase;
  phaseLeft: number;
  pos: Vec2;
  home: Vec2;
  facing: number;
  moving: boolean;
  line: string;
}

export type ChattyEvent = { type: 'caught'; line: string } | null;

export const CHATTY_LINES: readonly string[] = [
  'Såg du mitt mål?!',
  'Vilken räddning du gjorde!',
  'Ska du med och spela i morgon?',
  'Kolla min nya klubba!',
];

export function initChatty(rng: Rng): ChattyState {
  const c = CONFIG.chatty;
  return {
    schedule: scheduleTimes(rng, c.visits, c.earliest, c.latest, c.minGap),
    nextVisit: 0,
    phase: 'idle',
    phaseLeft: 0,
    pos: { ...CHATTY_HOME },
    home: { ...CHATTY_HOME },
    facing: Math.PI,
    moving: false,
    line: '',
  };
}

function stepToward(s: ChattyState, target: Vec2, step: number): void {
  const dx = target.x - s.pos.x;
  const dz = target.z - s.pos.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 1e-6) return;
  const k = Math.min(1, step / distance);
  s.pos.x = clamp(s.pos.x + dx * k, NPC_AREA.minX, NPC_AREA.maxX);
  s.pos.z = clamp(s.pos.z + dz * k, NPC_AREA.minZ, NPC_AREA.maxZ);
  s.facing = Math.atan2(dx, dz);
  s.moving = true;
}

export function updateChatty(
  s: ChattyState,
  dt: number,
  elapsed: number,
  playerPos: Vec2,
  playerInBooth: boolean,
  rng: Rng,
): ChattyEvent {
  const c = CONFIG.chatty;
  const step = CONFIG.player.speed * c.speedFactor * dt;
  s.moving = false;
  switch (s.phase) {
    case 'idle':
      if (s.nextVisit < s.schedule.length && elapsed >= s.schedule[s.nextVisit]) {
        s.nextVisit++;
        s.phase = 'chasing';
        s.phaseLeft = c.giveUpAfter;
      }
      return null;
    case 'chasing':
      stepToward(s, playerPos, step);
      if (!playerInBooth && dist(s.pos, playerPos) <= c.catchRange) {
        s.phase = 'talking';
        s.phaseLeft = c.stun;
        s.line = rng.pick(CHATTY_LINES);
        return { type: 'caught', line: s.line };
      }
      s.phaseLeft -= dt;
      if (s.phaseLeft <= 0) s.phase = 'returning';
      return null;
    case 'talking':
      s.phaseLeft -= dt;
      if (s.phaseLeft <= 0) s.phase = 'returning';
      return null;
    case 'returning':
      stepToward(s, s.home, step);
      if (dist(s.pos, s.home) < 0.05) {
        s.pos = { ...s.home };
        s.facing = Math.PI;
        s.phase = 'idle';
      }
      return null;
  }
}
```

- [ ] **Steg 4: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/chatty.test.ts`
Förväntat: PASS, 6 tester.

- [ ] **Steg 5: Commit**

```bash
git add src/sim/obstacles/chatty.ts tests/chatty.test.ts
git commit -m "feat: hinder – pratglad lagkamrat"
```

---

### Uppgift 13: Hinder – halt golv

Den här modulen lägger bara ut pölarna och svarar på om en punkt ligger i en pöl. Själva halkningen (stun, räknare, kort immunitet efteråt) kopplas in i spelmotorn i nästa uppgift.

**Filer:**
- Skapa: `src/sim/obstacles/puddles.ts`
- Test: `tests/puddles.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/puddles.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { dist, pointInRect } from '../src/sim/geometry';
import { PUDDLE_ZONES } from '../src/sim/layout';
import { initPuddles, onPuddle } from '../src/sim/obstacles/puddles';
import { createRng } from '../src/sim/rng';

describe('puddles', () => {
  it('lägger ut tre till fem pölar i zonerna, med avstånd emellan', () => {
    const c = CONFIG.puddles;
    for (let seed = 1; seed <= 100; seed++) {
      const { puddles } = initPuddles(createRng(seed));
      expect(puddles.length).toBeGreaterThanOrEqual(c.min);
      expect(puddles.length).toBeLessThanOrEqual(c.max);
      for (const puddle of puddles) {
        expect(PUDDLE_ZONES.some((zone) => pointInRect(puddle, zone))).toBe(true);
      }
      for (let i = 0; i < puddles.length; i++) {
        for (let j = i + 1; j < puddles.length; j++) {
          expect(dist(puddles[i], puddles[j])).toBeGreaterThanOrEqual(c.minSpacing);
        }
      }
    }
  });

  it('samma frö ger samma pölar', () => {
    expect(initPuddles(createRng(9))).toEqual(initPuddles(createRng(9)));
  });

  it('onPuddle känner av om man står i en pöl', () => {
    const s = { puddles: [{ x: 2, z: 0 }] };
    expect(onPuddle(s, { x: 2.3, z: 0.2 })).toBe(true);
    expect(onPuddle(s, { x: 2.7, z: 0 })).toBe(false);
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/puddles.test.ts`
Förväntat: FAIL. `../src/sim/obstacles/puddles` går inte att importera.

- [ ] **Steg 3: Skapa `src/sim/obstacles/puddles.ts`**

```ts
import { CONFIG } from '../../config';
import { dist } from '../geometry';
import { PUDDLE_ZONES } from '../layout';
import type { Rng } from '../rng';
import type { Vec2 } from '../types';

export interface PuddlesState {
  puddles: Vec2[];
}

export function initPuddles(rng: Rng): PuddlesState {
  const c = CONFIG.puddles;
  const wanted = rng.int(c.min, c.max);
  const puddles: Vec2[] = [];
  for (let attempt = 0; attempt < 200 && puddles.length < wanted; attempt++) {
    const zone = rng.pick(PUDDLE_ZONES);
    const candidate = { x: rng.range(zone.minX, zone.maxX), z: rng.range(zone.minZ, zone.maxZ) };
    if (puddles.every((p) => dist(p, candidate) >= c.minSpacing)) puddles.push(candidate);
  }
  return { puddles };
}

export function onPuddle(s: PuddlesState, pos: Vec2): boolean {
  return s.puddles.some((p) => dist(p, pos) < CONFIG.puddles.radius);
}
```

- [ ] **Steg 4: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/puddles.test.ts`
Förväntat: PASS, 3 tester.

- [ ] **Steg 5: Commit**

```bash
git add src/sim/obstacles/puddles.ts tests/puddles.test.ts
git commit -m "feat: hinder – vattenpölar på golvet"
```

---

### Uppgift 14: Spelmotorn

`Game` knyter ihop spelare, uppgifter och hinder. `update(dt, input)` för spelet en bild framåt och fyller `state.events` med det som hände. `guide.ts` räknar ut var pilen ska peka och vilket tips som ska visas.

Testerna använder en hjälpfunktion, `calmGame()`, som startar en runda och sedan tar bort alla slumpade hinder. Varje test lägger sedan tillbaka precis det hinder det vill pröva. Så blir testerna oberoende av frö.

**Filer:**
- Skapa: `src/sim/game.ts`, `src/sim/guide.ts`
- Test: `tests/game.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/game.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { Game, findAction, type GameEvent } from '../src/sim/game';
import { guideHint, guideTarget } from '../src/sim/guide';
import { BAG, BOOTH_STATIONS, DOOR, HIDING_SPOTS, SPOT, TRUNK } from '../src/sim/layout';
import { NO_INPUT, type Vec2 } from '../src/sim/types';

const DT = 1 / 60;

/** Startar en runda och tar bort alla slumpade hinder så att testet styr själv. */
function calmGame(): Game {
  const game = new Game();
  game.start(1);
  const s = game.state;
  s.puddles.puddles = [];
  s.parent.schedule = [];
  s.chatty.schedule = [];
  s.showers.coldPlanned = false;
  for (const booth of s.showers.booths) {
    booth.occupant = 'none';
    booth.busyLeft = 0;
    booth.freeFor = -1e9; // ingen lagkamrat hinner ta båset under testet
  }
  s.sock.found = true;
  return game;
}

function step(game: Game, seconds: number, action: boolean): GameEvent[] {
  const events: GameEvent[] = [];
  const frames = Math.ceil(seconds / DT) + 2;
  for (let i = 0; i < frames; i++) {
    game.update(DT, { moveX: 0, moveZ: 0, action });
    events.push(...game.state.events);
  }
  return events;
}

const hold = (game: Game, seconds: number): GameEvent[] => step(game, seconds, true);
const idle = (game: Game, seconds: number): GameEvent[] => step(game, seconds, false);

function walkTo(game: Game, target: Vec2, careful = false): void {
  const strength = careful ? 0.5 : 1;
  for (let i = 0; i < 3000; i++) {
    const p = game.state.player.pos;
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.15 || game.state.phase !== 'playing') return;
    game.update(DT, { moveX: (dx / d) * strength, moveZ: (dz / d) * strength, action: false });
  }
  throw new Error(`walkTo: kom aldrig fram till ${JSON.stringify(target)}`);
}

function doneUntilDressed(game: Game): void {
  const t = game.state.tasks;
  t.undress = t.packTrunk = t.shower = t.dry = t.dress = t.grabBag = true;
}

describe('Game: start och klocka', () => {
  it('står i menyn tills rundan startas', () => {
    const game = new Game();
    game.update(1, NO_INPUT);
    expect(game.state.phase).toBe('menu');
    expect(game.state.timeLeft).toBe(CONFIG.roundSeconds);
  });

  it('start ger en ny runda och en started-händelse', () => {
    const game = new Game();
    game.start(7);
    expect(game.state.phase).toBe('playing');
    expect(game.state.seed).toBe(7);
    expect(game.state.events).toEqual([{ type: 'started' }]);
  });

  it('samma frö ger samma hinder', () => {
    const a = new Game();
    const b = new Game();
    a.start(42);
    b.start(42);
    expect(a.state.puddles).toEqual(b.state.puddles);
    expect(a.state.parent.schedule).toEqual(b.state.parent.schedule);
    expect(a.state.sock.hiddenAt).toBe(b.state.sock.hiddenAt);
    expect(a.state.showers).toEqual(b.state.showers);
  });

  it('begränsar långa bilder till maxDt', () => {
    const game = calmGame();
    game.update(5, NO_INPUT);
    expect(game.state.timeLeft).toBeCloseTo(CONFIG.roundSeconds - CONFIG.maxDt);
  });

  it('förlorar när tiden tar slut', () => {
    const game = calmGame();
    const events = idle(game, CONFIG.roundSeconds + 1);
    expect(game.state.phase).toBe('lost');
    expect(events.filter((e) => e.type === 'lost')).toHaveLength(1);
    expect(game.stats().won).toBe(false);
  });
});

describe('Game: uppgifter', () => {
  it('en lugn runda går att vinna från start till dörr', () => {
    const game = calmGame();
    hold(game, CONFIG.tasks.undress);
    expect(game.state.tasks.undress).toBe(true);

    walkTo(game, TRUNK);
    hold(game, CONFIG.tasks.packTrunk);
    expect(game.state.tasks.packTrunk).toBe(true);

    walkTo(game, BAG);
    hold(game, CONFIG.tasks.towel);
    expect(game.state.tasks.towel).toBe(true);

    walkTo(game, { x: 3, z: 2.5 });
    walkTo(game, { x: 5, z: 2.5 });
    walkTo(game, BOOTH_STATIONS[2]);
    hold(game, CONFIG.tasks.shower);
    expect(game.state.tasks.shower).toBe(true);
    expect(game.state.player.inBooth).toBeNull();

    walkTo(game, { x: 5, z: 2.5 });
    walkTo(game, { x: 3, z: 2.5 });
    walkTo(game, SPOT);
    hold(game, CONFIG.tasks.dryWithTowel);
    expect(game.state.tasks.dry).toBe(true);
    hold(game, CONFIG.tasks.dress);
    expect(game.state.tasks.dress).toBe(true);
    hold(game, CONFIG.tasks.grabBag);
    expect(game.state.tasks.grabBag).toBe(true);

    walkTo(game, DOOR);
    expect(game.state.phase).toBe('won');
    expect(game.state.tasks.exit).toBe(true);

    const stats = game.stats();
    expect(stats).toMatchObject({ won: true, usedTowel: true, slips: 0, parentCaught: 0 });
    expect(stats.timeLeft).toBeGreaterThan(40);
  });

  it('släpper man knappen nollställs förloppet', () => {
    const game = calmGame();
    hold(game, 2);
    expect(game.state.action.progress).toBeGreaterThan(1.9);
    expect(game.state.action.label).toBe('Ta av utrustningen');
    game.update(DT, NO_INPUT);
    expect(game.state.action.progress).toBe(0);
    expect(game.state.action.key).toBeNull();
    expect(game.state.tasks.undress).toBe(false);
  });

  it('det går inte att göra något för långt från platsen', () => {
    const game = calmGame();
    game.state.player.pos = { x: -5, z: 0 };
    expect(findAction(game.state)).toBeNull();
    hold(game, 5);
    expect(game.state.tasks.undress).toBe(false);
  });

  it('utan handduk tar det längre tid att torka sig', () => {
    const game = calmGame();
    const t = game.state.tasks;
    t.undress = t.packTrunk = t.shower = true;
    game.state.player.pos = { ...SPOT };
    hold(game, CONFIG.tasks.dryWithTowel);
    expect(t.dry).toBe(false);
    hold(game, CONFIG.tasks.dryWithoutTowel - CONFIG.tasks.dryWithTowel);
    expect(t.dry).toBe(true);
  });

  it('det går inte att vinna utan väska och klubba', () => {
    const game = calmGame();
    game.state.player.pos = { ...DOOR };
    idle(game, 1);
    expect(game.state.phase).toBe('playing');
  });
});

describe('Game: strumpan', () => {
  it('det går inte att klä på sig förrän strumpan är hittad', () => {
    const game = calmGame();
    const s = game.state;
    s.sock.found = false;
    s.sock.hiddenAt = 0;
    s.tasks.undress = s.tasks.packTrunk = s.tasks.shower = s.tasks.dry = true;
    s.player.pos = { ...SPOT };
    hold(game, CONFIG.tasks.dress + 1);
    expect(s.tasks.dress).toBe(false);
    expect(guideTarget(s)).toBeNull();
    expect(guideHint(s)).toContain('strumpa');

    s.sock.found = true;
    hold(game, CONFIG.tasks.dress);
    expect(s.tasks.dress).toBe(true);
  });

  it('rätt gömställe ger strumpan, fel ställe ger en kommentar', () => {
    const game = calmGame();
    const s = game.state;
    s.sock.found = false;
    s.sock.hiddenAt = 3;

    s.player.pos = { ...HIDING_SPOTS[0].pos };
    const wrong = hold(game, CONFIG.sock.searchSeconds);
    expect(wrong).toContainEqual({ type: 'searchedEmpty', line: HIDING_SPOTS[0].emptyLine });
    expect(s.sock.found).toBe(false);

    s.player.pos = { ...HIDING_SPOTS[3].pos };
    const right = hold(game, CONFIG.sock.searchSeconds);
    expect(right).toContainEqual({ type: 'sockFound' });
    expect(s.sock.found).toBe(true);
  });
});

describe('Game: halt golv', () => {
  it('den som springer genom en pöl halkar en gång', () => {
    const game = calmGame();
    const s = game.state;
    s.puddles.puddles = [{ x: 2, z: 0 }];
    s.player.pos = { x: 0, z: 0 };
    walkTo(game, { x: 3.4, z: 0 });
    expect(s.slips).toBe(1);
    expect(game.stats().slips).toBe(1);
  });

  it('den som går försiktigt halkar inte', () => {
    const game = calmGame();
    const s = game.state;
    s.puddles.puddles = [{ x: 2, z: 0 }];
    s.player.pos = { x: 0, z: 0 };
    walkTo(game, { x: 3.4, z: 0 }, true);
    expect(s.slips).toBe(0);
  });

  it('den som halkar ligger still en stund', () => {
    const game = calmGame();
    const s = game.state;
    s.puddles.puddles = [{ x: 1, z: 0 }];
    s.player.pos = { x: 0, z: 0 };
    let events: GameEvent[] = [];
    for (let i = 0; i < 30 && s.slips === 0; i++) {
      game.update(DT, { moveX: 1, moveZ: 0, action: false });
      events = game.state.events;
    }
    expect(events).toContainEqual({ type: 'slipped' });
    expect(s.player.stunKind).toBe('slip');
    const x = s.player.pos.x;
    game.update(DT, { moveX: 1, moveZ: 0, action: false });
    expect(s.player.pos.x).toBe(x);
  });
});

describe('Game: föräldern', () => {
  it('fångar spelaren mitt i rummet', () => {
    const game = calmGame();
    const s = game.state;
    s.parent.schedule = [1];
    s.player.pos = { x: 0, z: 0 };
    const events = idle(game, 1 + CONFIG.parent.warning + 0.5);
    expect(events).toContainEqual({ type: 'parentKnock' });
    expect(events.some((e) => e.type === 'caught' && e.by === 'parent')).toBe(true);
    expect(s.parentCaught).toBe(1);
    expect(s.player.stunKind).toBe('talk');
  });

  it('ser inte spelaren i duschdelen', () => {
    const game = calmGame();
    const s = game.state;
    s.parent.schedule = [1];
    s.player.pos = { x: 5, z: 3 };
    idle(game, 15);
    expect(s.parentCaught).toBe(0);
    expect(s.parent.phase).toBe('away');
  });

  it('blockerar dörren tills hen har gått', () => {
    const game = calmGame();
    const s = game.state;
    doneUntilDressed(game);
    s.parent.phase = 'watching';
    s.parent.phaseLeft = CONFIG.parent.stay;
    s.player.pos = { ...DOOR };

    game.update(DT, NO_INPUT);
    expect(s.phase).toBe('playing');
    expect(guideHint(s)).toContain('dörren');

    idle(game, CONFIG.parent.stun + 0.5);
    expect(s.phase).toBe('won');
    expect(s.parentCaught).toBe(1);
  });
});

describe('Game: pratglad lagkamrat', () => {
  it('fångar spelaren som står kvar', () => {
    const game = calmGame();
    const s = game.state;
    s.chatty.schedule = [0.5];
    s.player.pos = { x: -3, z: 2 };
    const events = idle(game, 3);
    expect(events.some((e) => e.type === 'caught' && e.by === 'chatty')).toBe(true);
    expect(s.player.stunLeft).toBeGreaterThan(0);
    expect(s.parentCaught).toBe(0);
  });
});

describe('Game: duscharna', () => {
  function readyToShower(): Game {
    const game = calmGame();
    game.state.tasks.undress = true;
    game.state.tasks.packTrunk = true;
    game.state.player.pos = { ...BOOTH_STATIONS[2] };
    return game;
  }

  it('ett upptaget bås går inte att använda', () => {
    const game = readyToShower();
    const s = game.state;
    s.showers.booths[2] = { occupant: 'npc', busyLeft: 100, freeFor: 0 };
    hold(game, CONFIG.tasks.shower + 1);
    expect(s.tasks.shower).toBe(false);
    expect(s.player.inBooth).toBeNull();
  });

  it('spelaren står i båset medan hen duschar och lämnar det om knappen släpps', () => {
    const game = readyToShower();
    const s = game.state;
    hold(game, 1);
    expect(s.player.inBooth).toBe(2);
    expect(s.showers.booths[2].occupant).toBe('player');

    game.update(DT, { moveX: 1, moveZ: 0, action: true });
    expect(s.player.pos).toEqual(BOOTH_STATIONS[2]);

    game.update(DT, NO_INPUT);
    expect(s.player.inBooth).toBeNull();
    expect(s.showers.booths[2].occupant).toBe('none');
    expect(s.tasks.shower).toBe(false);
  });

  it('det går inte att duscha innan trunken är packad', () => {
    const game = readyToShower();
    game.state.tasks.packTrunk = false;
    hold(game, CONFIG.tasks.shower + 1);
    expect(game.state.tasks.shower).toBe(false);
  });

  it('kallt vatten förlänger duschen', () => {
    const game = readyToShower();
    const s = game.state;
    s.showers.coldPlanned = true;
    s.showers.coldAt = 0.5;
    const events = hold(game, CONFIG.tasks.shower);
    expect(events).toContainEqual({ type: 'coldWater' });
    expect(s.tasks.shower).toBe(false);
    hold(game, CONFIG.showers.coldPause);
    expect(s.tasks.shower).toBe(true);
  });
});

describe('guideTarget', () => {
  it('pekar på rätt plats för nästa uppgift', () => {
    const game = calmGame();
    const s = game.state;
    expect(guideTarget(s)).toEqual(SPOT);
    s.tasks.undress = true;
    expect(guideTarget(s)).toEqual(TRUNK);
    s.tasks.packTrunk = true;
    s.player.pos = { x: 5, z: 2.5 };
    expect(guideTarget(s)).toEqual(BOOTH_STATIONS[2]);
    s.tasks.shower = true;
    expect(guideTarget(s)).toEqual(SPOT);
    s.tasks.dry = s.tasks.dress = s.tasks.grabBag = true;
    expect(guideTarget(s)).toEqual(DOOR);
  });

  it('visar ingen pil när alla duschar är upptagna', () => {
    const game = calmGame();
    const s = game.state;
    s.tasks.undress = s.tasks.packTrunk = true;
    for (const booth of s.showers.booths) {
      booth.occupant = 'npc';
      booth.busyLeft = 100;
    }
    expect(guideTarget(s)).toBeNull();
    expect(guideHint(s)).toContain('upptagna');
  });

  it('visar ingenting utanför en pågående runda', () => {
    const game = new Game();
    expect(guideTarget(game.state)).toBeNull();
    expect(guideHint(game.state)).toBeNull();
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/game.test.ts`
Förväntat: FAIL. `../src/sim/game` går inte att importera.

- [ ] **Steg 3: Skapa `src/sim/game.ts`**

Ordningen i `update` spelar roll: klockan först (förlust), sedan rörelse, halkning, hinder, pågående handling och sist vinst.

```ts
import { CONFIG } from '../config';
import { dist } from './geometry';
import { BAG, BOOTH_STATIONS, DOOR, HIDING_SPOTS, SPOT, TRUNK } from './layout';
import { initChatty, updateChatty, type ChattyState } from './obstacles/chatty';
import { initParent, parentBlocksDoor, updateParent, type ParentState } from './obstacles/parent';
import { initPuddles, onPuddle, type PuddlesState } from './obstacles/puddles';
import {
  enterBooth,
  initShowers,
  isBoothFree,
  leaveBooth,
  tickColdWater,
  updateShowers,
  type ShowersState,
} from './obstacles/showers';
import { initSock, searchSpot, type SockState } from './obstacles/sock';
import { createPlayer, movePlayer, stunPlayer, tickStun, type PlayerState } from './player';
import { createRng, type Rng } from './rng';
import type { RoundStats } from './scoring';
import {
  canStartTask,
  createTasks,
  TASK_LABELS,
  taskDuration,
  type TaskId,
  type TaskState,
} from './tasks';
import type { InputState, Vec2 } from './types';

export type Phase = 'menu' | 'playing' | 'won' | 'lost';

export type ActionTarget =
  | { kind: 'task'; task: TaskId; pos: Vec2; booth: number | null }
  | { kind: 'search'; spot: number; pos: Vec2 };

export type GameEvent =
  | { type: 'started' }
  | { type: 'taskDone'; task: TaskId }
  | { type: 'slipped' }
  | { type: 'caught'; by: 'parent' | 'chatty'; line: string }
  | { type: 'parentKnock' }
  | { type: 'coldWater' }
  | { type: 'sockFound' }
  | { type: 'searchedEmpty'; line: string }
  | { type: 'won' }
  | { type: 'lost' };

/** Det spelaren håller på med just nu (håller in handlingsknappen). */
export interface ActionState {
  key: string | null;
  label: string;
  progress: number;
  duration: number;
}

export interface GameState {
  phase: Phase;
  seed: number;
  timeLeft: number;
  elapsed: number;
  player: PlayerState;
  tasks: TaskState;
  action: ActionState;
  showers: ShowersState;
  sock: SockState;
  parent: ParentState;
  chatty: ChattyState;
  puddles: PuddlesState;
  slips: number;
  parentCaught: number;
  slipImmune: number;
  /** Det som hände under den senaste uppdateringen. Töms varje bild. */
  events: GameEvent[];
}

const SPOT_TASKS: readonly TaskId[] = ['undress', 'dry', 'dress', 'grabBag'];
const IDLE_ACTION: ActionState = { key: null, label: '', progress: 0, duration: 0 };

export function targetKey(target: ActionTarget): string {
  return target.kind === 'task'
    ? `task:${target.task}:${target.booth ?? '-'}`
    : `search:${target.spot}`;
}

export function targetLabel(target: ActionTarget): string {
  return target.kind === 'task'
    ? TASK_LABELS[target.task]
    : `Leta ${HIDING_SPOTS[target.spot].name}`;
}

/** Det närmaste som spelaren kan göra där hen står, eller null. */
export function findAction(s: GameState): ActionTarget | null {
  const can = (task: TaskId): boolean => canStartTask(task, s.tasks, s.sock.found);
  const candidates: ActionTarget[] = [];

  const spotTask = SPOT_TASKS.find(can);
  if (spotTask) candidates.push({ kind: 'task', task: spotTask, pos: SPOT, booth: null });
  if (can('packTrunk')) candidates.push({ kind: 'task', task: 'packTrunk', pos: TRUNK, booth: null });
  if (can('towel')) candidates.push({ kind: 'task', task: 'towel', pos: BAG, booth: null });
  if (can('shower')) {
    BOOTH_STATIONS.forEach((pos, i) => {
      if (isBoothFree(s.showers, i) || s.player.inBooth === i) {
        candidates.push({ kind: 'task', task: 'shower', pos, booth: i });
      }
    });
  }
  if (!s.sock.found) {
    HIDING_SPOTS.forEach((spot, i) => {
      if (!s.sock.searched[i]) candidates.push({ kind: 'search', spot: i, pos: spot.pos });
    });
  }

  let best: ActionTarget | null = null;
  let bestDistance: number = CONFIG.player.interactRange;
  for (const candidate of candidates) {
    const d = dist(s.player.pos, candidate.pos);
    if (d <= bestDistance) {
      best = candidate;
      bestDistance = d;
    }
  }
  return best;
}

function buildState(seed: number, phase: Phase, rng: Rng): GameState {
  return {
    phase,
    seed,
    timeLeft: CONFIG.roundSeconds,
    elapsed: 0,
    player: createPlayer(),
    tasks: createTasks(),
    action: { ...IDLE_ACTION },
    showers: initShowers(rng),
    sock: initSock(rng, HIDING_SPOTS.length),
    parent: initParent(rng),
    chatty: initChatty(rng),
    puddles: initPuddles(rng),
    slips: 0,
    parentCaught: 0,
    slipImmune: 0,
    events: [],
  };
}

export class Game {
  state: GameState;
  private rng: Rng;

  constructor() {
    this.rng = createRng(1);
    this.state = buildState(1, 'menu', this.rng);
  }

  /** Startar en ny runda. Samma frö ger samma hinder. */
  start(seed: number): void {
    this.rng = createRng(seed);
    this.state = buildState(seed, 'playing', this.rng);
    this.state.events.push({ type: 'started' });
  }

  update(rawDt: number, input: InputState): void {
    const s = this.state;
    s.events = [];
    if (s.phase !== 'playing') return;

    const dt = Math.min(rawDt, CONFIG.maxDt);
    s.elapsed += dt;
    s.timeLeft = Math.max(0, s.timeLeft - dt);
    if (s.timeLeft <= 0) {
      this.cancelAction();
      s.phase = 'lost';
      s.events.push({ type: 'lost' });
      return;
    }

    const p = s.player;
    tickStun(p, dt);
    s.slipImmune = Math.max(0, s.slipImmune - dt);
    movePlayer(p, input, dt);

    if (p.running && s.slipImmune <= 0 && onPuddle(s.puddles, p.pos)) {
      stunPlayer(p, 'slip', CONFIG.puddles.slipSeconds);
      s.slipImmune = CONFIG.puddles.slipSeconds + CONFIG.puddles.immuneAfter;
      s.slips++;
      s.events.push({ type: 'slipped' });
    }

    updateShowers(s.showers, dt, this.rng);

    const parentEvent = updateParent(s.parent, dt, s.elapsed, p.pos, this.rng);
    if (parentEvent?.type === 'knock') s.events.push({ type: 'parentKnock' });
    if (parentEvent?.type === 'caught') {
      stunPlayer(p, 'talk', CONFIG.parent.stun);
      s.parentCaught++;
      s.events.push({ type: 'caught', by: 'parent', line: parentEvent.line });
    }

    const chattyEvent = updateChatty(s.chatty, dt, s.elapsed, p.pos, p.inBooth !== null, this.rng);
    if (chattyEvent) {
      stunPlayer(p, 'talk', CONFIG.chatty.stun);
      s.events.push({ type: 'caught', by: 'chatty', line: chattyEvent.line });
    }

    this.updateAction(dt, input);

    if (
      s.tasks.grabBag &&
      !parentBlocksDoor(s.parent) &&
      dist(p.pos, DOOR) <= CONFIG.player.exitRange
    ) {
      s.tasks.exit = true;
      s.phase = 'won';
      s.events.push({ type: 'taskDone', task: 'exit' }, { type: 'won' });
    }
  }

  stats(): RoundStats {
    const s = this.state;
    return {
      won: s.phase === 'won',
      timeLeft: s.timeLeft,
      usedTowel: s.tasks.towel,
      slips: s.slips,
      parentCaught: s.parentCaught,
    };
  }

  private updateAction(dt: number, input: InputState): void {
    const s = this.state;
    const p = s.player;
    const target = input.action && p.stunLeft <= 0 ? findAction(s) : null;
    if (!target) {
      this.cancelAction();
      return;
    }

    const key = targetKey(target);
    if (s.action.key !== key) {
      this.cancelAction();
      s.action = {
        key,
        label: targetLabel(target),
        progress: 0,
        duration:
          target.kind === 'task' ? taskDuration(target.task, s.tasks) : CONFIG.sock.searchSeconds,
      };
      if (target.kind === 'task' && target.booth !== null) {
        enterBooth(s.showers, target.booth);
        p.inBooth = target.booth;
      }
    }

    if (target.kind === 'task' && target.task === 'shower') {
      const cold = tickColdWater(s.showers, s.action.progress / s.action.duration, dt);
      if (cold.started) s.events.push({ type: 'coldWater' });
      if (cold.paused) return;
    }

    s.action.progress += dt;
    if (s.action.progress >= s.action.duration) this.completeAction(target);
  }

  private completeAction(target: ActionTarget): void {
    const s = this.state;
    if (target.kind === 'task') {
      s.tasks[target.task] = true;
      s.events.push({ type: 'taskDone', task: target.task });
    } else {
      const result = searchSpot(s.sock, target.spot);
      if (result === 'found') s.events.push({ type: 'sockFound' });
      if (result === 'empty') {
        s.events.push({ type: 'searchedEmpty', line: HIDING_SPOTS[target.spot].emptyLine });
      }
    }
    this.cancelAction();
  }

  /** Avbryter det spelaren håller på med och lämnar duschbåset om hen står i ett. */
  private cancelAction(): void {
    const s = this.state;
    if (s.player.inBooth !== null) {
      leaveBooth(s.showers, s.player.inBooth);
      s.player.inBooth = null;
    }
    s.action = { ...IDLE_ACTION };
  }
}
```

- [ ] **Steg 4: Skapa `src/sim/guide.ts`**

```ts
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
      let best: Vec2 | null = null;
      BOOTH_STATIONS.forEach((pos, i) => {
        const usable = isBoothFree(s.showers, i) || s.player.inBooth === i;
        if (usable && (best === null || dist(s.player.pos, pos) < dist(s.player.pos, best))) {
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
```

- [ ] **Steg 5: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/game.test.ts`
Förväntat: PASS, 26 tester.

- [ ] **Steg 6: Kör hela testsviten och typkontrollen**

Kör:
```bash
npm test
npm run typecheck
```
Förväntat: `Test Files  13 passed (13)` och `Tests  102 passed (102)`. `typecheck` skriver ingenting.

- [ ] **Steg 7: Commit**

```bash
git add src/sim/game.ts src/sim/guide.ts tests/game.test.ts
git commit -m "feat: spelmotor som kopplar ihop uppgifter och hinder"
```

**Milstolpe 1 är klar:** hela spelet går att spela i testerna, från start till dörr.

---

# Milstolpe 2: 3D och styrning

### Uppgift 15: Tangentbord

`keysToInput` är en ren funktion (nedtryckta tangenter → inmatning) så att den går att testa utan webbläsare. Klassen `Keyboard` lyssnar bara på tangenthändelser och anropar den.

**Filer:**
- Skapa: `src/input/keyboard.ts`, `src/input/input.ts`
- Test: `tests/input.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/input.test.ts`**

```ts
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { combineInputs } from '../src/input/input';
import { keysToInput } from '../src/input/keyboard';

const keys = (...codes: string[]): Set<string> => new Set(codes);

describe('keysToInput', () => {
  it('ger ingen rörelse utan tangenter', () => {
    expect(keysToInput(keys())).toEqual({ moveX: 0, moveZ: 0, action: false });
  });

  it('WASD och piltangenter styr åt samma håll', () => {
    expect(keysToInput(keys('KeyD'))).toMatchObject({ moveX: 1, moveZ: 0 });
    expect(keysToInput(keys('ArrowRight'))).toMatchObject({ moveX: 1, moveZ: 0 });
    expect(keysToInput(keys('KeyA'))).toMatchObject({ moveX: -1, moveZ: 0 });
    expect(keysToInput(keys('KeyW'))).toMatchObject({ moveX: 0, moveZ: -1 });
    expect(keysToInput(keys('ArrowDown'))).toMatchObject({ moveX: 0, moveZ: 1 });
  });

  it('diagonal rörelse har styrka 1', () => {
    const input = keysToInput(keys('KeyD', 'KeyS'));
    expect(Math.hypot(input.moveX, input.moveZ)).toBeCloseTo(1);
  });

  it('motsatta tangenter tar ut varandra', () => {
    expect(keysToInput(keys('KeyA', 'KeyD'))).toMatchObject({ moveX: 0, moveZ: 0 });
  });

  it('Shift ger försiktig gång', () => {
    const input = keysToInput(keys('KeyD', 'ShiftLeft'));
    const strength = Math.hypot(input.moveX, input.moveZ);
    expect(strength).toBeGreaterThan(0);
    expect(strength).toBeLessThan(CONFIG.player.walkThreshold);
  });

  it('mellanslag och E är handlingsknapp', () => {
    expect(keysToInput(keys('Space')).action).toBe(true);
    expect(keysToInput(keys('KeyE')).action).toBe(true);
    expect(keysToInput(keys('KeyD')).action).toBe(false);
  });
});

describe('combineInputs', () => {
  it('den starkaste rörelsen vinner och handlingsknappen räcker från en källa', () => {
    const keyboard = { moveX: 0, moveZ: 0, action: true };
    const touch = { moveX: 0.3, moveZ: -0.4, action: false };
    expect(combineInputs(keyboard, touch)).toEqual({ moveX: 0.3, moveZ: -0.4, action: true });
    expect(combineInputs(touch, keyboard)).toEqual({ moveX: 0.3, moveZ: -0.4, action: true });
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/input.test.ts`
Förväntat: FAIL. `../src/input/input` går inte att importera.

- [ ] **Steg 3: Skapa `src/input/keyboard.ts`**

```ts
import type { InputState } from '../sim/types';

/** Styrka som skickas när Shift hålls in. Måste ligga under CONFIG.player.walkThreshold. */
const CAREFUL_STRENGTH = 0.5;

const PREVENT_DEFAULT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

/** Ren funktion: vilka tangenter som är nedtryckta → inmatning till spelet. */
export function keysToInput(keys: ReadonlySet<string>): InputState {
  let x = 0;
  let z = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1;

  const length = Math.hypot(x, z);
  if (length > 0) {
    const careful = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const strength = careful ? CAREFUL_STRENGTH : 1;
    x = (x / length) * strength;
    z = (z / length) * strength;
  }
  return { moveX: x, moveZ: z, action: keys.has('Space') || keys.has('KeyE') };
}

export class Keyboard {
  private readonly keys = new Set<string>();

  constructor(target: Window) {
    target.addEventListener('keydown', (event) => {
      if (PREVENT_DEFAULT.has(event.code)) event.preventDefault();
      this.keys.add(event.code);
    });
    target.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    target.addEventListener('blur', () => this.keys.clear());
  }

  read(): InputState {
    return keysToInput(this.keys);
  }
}
```

- [ ] **Steg 4: Skapa `src/input/input.ts`**

```ts
import type { InputState } from '../sim/types';

/** Slår ihop två inmatningskällor: starkast rörelse vinner, handlingsknappen räcker från en. */
export function combineInputs(a: InputState, b: InputState): InputState {
  const useB = Math.hypot(b.moveX, b.moveZ) > Math.hypot(a.moveX, a.moveZ);
  return {
    moveX: useB ? b.moveX : a.moveX,
    moveZ: useB ? b.moveZ : a.moveZ,
    action: a.action || b.action,
  };
}
```

- [ ] **Steg 5: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/input.test.ts`
Förväntat: PASS, 7 tester.

- [ ] **Steg 6: Commit**

```bash
git add src/input/keyboard.ts src/input/input.ts tests/input.test.ts
git commit -m "feat: tangentbordsstyrning"
```

---

### Uppgift 16: Scen, kamera och rum

Här syns spelet för första gången. Kameran står snett ovanför rummets södra sida och backar automatiskt så att hela rummet alltid ryms, även på en smal mobilskärm. Södra väggen ritas inte, eftersom kameran tittar in därifrån.

3D-koden har inga enhetstester. Den kontrolleras med typkontroll, bygge och en skärmbild.

**Filer:**
- Skapa: `src/render/scene.ts`, `src/render/room.ts`, `src/ui/base.css`, `scripts/screenshot.mjs`
- Ändra: `src/main.ts` (ersätt hela filen)

- [ ] **Steg 1: Skapa `src/render/scene.ts`**

```ts
import * as THREE from 'three';

export interface SceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  resize(): void;
  render(): void;
}

const FOV = 30;
/** Punkten i rummet som kameran tittar på. */
const TARGET = new THREE.Vector3(0, 0.6, 0);
/** Riktning från målet upp mot kameran: snett ovanifrån, från sydsidan. */
const VIEW_DIRECTION = new THREE.Vector3(0, 1, 0.72).normalize();
/** Halva bredden och det synliga djupet som alltid ska rymmas i bild. */
const FIT_HALF_WIDTH = 8.6;
const FIT_HALF_DEPTH = 5.9;

export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return canvas.getContext('webgl2') !== null || canvas.getContext('webgl') !== null;
  } catch {
    return false;
  }
}

/** Avstånd som krävs för att hela rummet ska synas vid ett visst bildformat. */
export function cameraDistance(aspect: number): number {
  const halfV = THREE.MathUtils.degToRad(FOV / 2);
  const halfH = Math.atan(Math.tan(halfV) * aspect);
  return Math.max(FIT_HALF_WIDTH / Math.tan(halfH), FIT_HALF_DEPTH / Math.tan(halfV));
}

export function createScene(canvas: HTMLCanvasElement): SceneContext {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1e293b);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x94a3b8, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(-4, 12, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -10;
  sun.shadow.camera.right = 10;
  sun.shadow.camera.top = 8;
  sun.shadow.camera.bottom = -8;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 30;
  scene.add(sun);

  const resize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.position.copy(TARGET).addScaledVector(VIEW_DIRECTION, cameraDistance(camera.aspect));
    camera.lookAt(TARGET);
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  return { scene, camera, renderer, resize, render: () => renderer.render(scene, camera) };
}
```

- [ ] **Steg 2: Skapa `src/render/room.ts`**

```ts
import * as THREE from 'three';
import {
  BENCH_NORTH,
  BENCH_SOUTH,
  BOOTH_Z,
  DOOR,
  PARTITION,
  ROOM,
  SHOWER_ZONE_X,
  SPOT,
} from '../sim/layout';
import type { Rect } from '../sim/types';

export interface BoothView {
  lamp: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  steam: THREE.Group;
}

export interface RoomView {
  group: THREE.Group;
  booths: BoothView[];
}

const WALL_HEIGHT = 2.6;
const WALL_THICKNESS = 0.2;
const DOOR_HALF_WIDTH = 0.7;

const COLORS = {
  floor: 0xdbe4ee,
  showerFloor: 0xb6dff0,
  wall: 0xf1f5f9,
  tile: 0x7dd3fc,
  wood: 0xb45309,
  benchBase: 0x475569,
  mySpot: 0xf59e0b,
  booth: 0x0e7490,
  boothDoor: 0x155e75,
  doorway: 0x0f172a,
  exitSign: 0x16a34a,
  hooks: 0x64748b,
};

export function box(width: number, height: number, depth: number, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** En låda som täcker en rektangel på golvet, från y0 och `height` uppåt. */
function boxOnRect(rect: Rect, y0: number, height: number, color: number): THREE.Mesh {
  const mesh = box(rect.maxX - rect.minX, height, rect.maxZ - rect.minZ, color);
  mesh.position.set((rect.minX + rect.maxX) / 2, y0 + height / 2, (rect.minZ + rect.maxZ) / 2);
  return mesh;
}

function floorPlane(rect: Rect, y: number, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(rect.maxX - rect.minX, rect.maxZ - rect.minZ),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((rect.minX + rect.maxX) / 2, y, (rect.minZ + rect.maxZ) / 2);
  mesh.receiveShadow = true;
  return mesh;
}

function buildBench(rect: Rect): THREE.Group {
  const group = new THREE.Group();
  group.add(boxOnRect(rect, 0.41, 0.08, COLORS.wood));
  const inset: Rect = {
    minX: rect.minX + 0.15,
    maxX: rect.maxX - 0.15,
    minZ: rect.minZ + 0.2,
    maxZ: rect.maxZ - 0.2,
  };
  group.add(boxOnRect(inset, 0, 0.41, COLORS.benchBase));
  return group;
}

function buildWalls(): THREE.Group {
  const group = new THREE.Group();
  const width = ROOM.maxX - ROOM.minX;
  const depth = ROOM.maxZ - ROOM.minZ;

  const north = box(width + WALL_THICKNESS * 2, WALL_HEIGHT, WALL_THICKNESS, COLORS.wall);
  north.position.set(0, WALL_HEIGHT / 2, ROOM.minZ - WALL_THICKNESS / 2);
  group.add(north);

  const east = box(WALL_THICKNESS, WALL_HEIGHT, depth, COLORS.tile);
  east.position.set(ROOM.maxX + WALL_THICKNESS / 2, WALL_HEIGHT / 2, 0);
  group.add(east);

  // Västra väggen har en dörröppning mitt på.
  const westX = ROOM.minX - WALL_THICKNESS / 2;
  const segmentLength = depth / 2 - DOOR_HALF_WIDTH;
  for (const side of [-1, 1]) {
    const segment = box(WALL_THICKNESS, WALL_HEIGHT, segmentLength, COLORS.wall);
    segment.position.set(westX, WALL_HEIGHT / 2, side * (DOOR_HALF_WIDTH + segmentLength / 2));
    group.add(segment);
  }
  const lintel = box(WALL_THICKNESS, 0.5, DOOR_HALF_WIDTH * 2, COLORS.wall);
  lintel.position.set(westX, WALL_HEIGHT - 0.25, DOOR.z);
  group.add(lintel);
  const doorway = box(0.05, WALL_HEIGHT - 0.5, DOOR_HALF_WIDTH * 2, COLORS.doorway);
  doorway.position.set(westX - 0.1, (WALL_HEIGHT - 0.5) / 2, DOOR.z);
  group.add(doorway);
  const exitSign = box(0.06, 0.22, 0.6, COLORS.exitSign);
  exitSign.position.set(ROOM.minX + 0.04, WALL_HEIGHT - 0.25, DOOR.z);
  group.add(exitSign);

  return group;
}

function buildBooth(z: number): { group: THREE.Group; view: BoothView } {
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const wall = box(1.2, 2.2, 0.08, COLORS.booth);
    wall.position.set(6.4, 1.1, z + side * 0.85);
    group.add(wall);
  }
  const door = box(0.08, 1.9, 1.62, COLORS.boothDoor);
  door.position.set(5.84, 1.05, z);
  group.add(door);

  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0x22c55e }),
  );
  lamp.position.set(5.8, 2.2, z);
  group.add(lamp);

  const steam = new THREE.Group();
  const steamMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.65,
  });
  const puffs: Array<[number, number, number, number]> = [
    [6.2, 2.5, -0.3, 0.3],
    [6.5, 2.7, 0.2, 0.36],
    [6.3, 2.95, 0.05, 0.28],
    [6.65, 2.45, -0.1, 0.24],
  ];
  for (const [x, y, dz, radius] of puffs) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), steamMaterial);
    puff.position.set(x, y, z + dz);
    puff.userData.baseY = y;
    steam.add(puff);
  }
  steam.visible = false;
  group.add(steam);

  return { group, view: { lamp, steam } };
}

export function buildRoom(): RoomView {
  const group = new THREE.Group();

  group.add(floorPlane(ROOM, 0, COLORS.floor));
  group.add(floorPlane({ ...ROOM, minX: SHOWER_ZONE_X }, 0.005, COLORS.showerFloor));
  group.add(buildWalls());
  group.add(boxOnRect(PARTITION, 0, 2.0, COLORS.tile));
  group.add(buildBench(BENCH_NORTH));
  group.add(buildBench(BENCH_SOUTH));

  // Krokar ovanför norra bänken.
  const rail = box(BENCH_NORTH.maxX - BENCH_NORTH.minX, 0.08, 0.06, COLORS.hooks);
  rail.position.set((BENCH_NORTH.minX + BENCH_NORTH.maxX) / 2, 1.7, ROOM.minZ + 0.03);
  group.add(rail);

  // Spelarens egen plats: en färgad dyna på bänken och en skylt på väggen.
  const cushion = box(1.1, 0.04, 0.6, COLORS.mySpot);
  cushion.position.set(SPOT.x, 0.51, (BENCH_NORTH.minZ + BENCH_NORTH.maxZ) / 2);
  group.add(cushion);
  const sign = box(0.5, 0.3, 0.04, COLORS.mySpot);
  sign.position.set(SPOT.x, 2.05, ROOM.minZ + 0.02);
  group.add(sign);

  const booths: BoothView[] = [];
  for (const z of BOOTH_Z) {
    const booth = buildBooth(z);
    group.add(booth.group);
    booths.push(booth.view);
  }

  return { group, booths };
}
```

- [ ] **Steg 3: Skapa `src/ui/base.css`**

```css
html,
body {
  margin: 0;
  height: 100%;
  overflow: hidden;
  background: #1e293b;
  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  color: #0f172a;
  overscroll-behavior: none;
}

#game {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  touch-action: none;
}

/* Gränssnittet ligger ovanpå 3D-vyn. Bara knappar och paneler fångar klick. */
#ui {
  position: fixed;
  inset: 0;
  pointer-events: none;
  user-select: none;
  -webkit-user-select: none;
}

.fatal {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 24px;
  text-align: center;
  font-size: 20px;
  color: #f8fafc;
}
```

- [ ] **Steg 4: Ersätt hela `src/main.ts` med en tillfällig version som visar rummet**

```ts
// Tillfällig startfil som bara visar det tomma rummet. Byts ut i uppgift 18 och 23.
import { buildRoom } from './render/room';
import { createScene, hasWebGL } from './render/scene';
import './ui/base.css';

const canvas = document.getElementById('game') as HTMLCanvasElement;

if (hasWebGL()) {
  const context = createScene(canvas);
  context.scene.add(buildRoom().group);
  const frame = (): void => {
    context.render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
```

- [ ] **Steg 5: Skapa `scripts/screenshot.mjs`**

Skriptet används här och i flera senare uppgifter. Det hoppar själv över de bilder som kräver menyn tills menyn finns.

```js
// Tar skärmbilder av spelet så att utseendet går att granska.
// Kräver att spelet är byggt och att förhandsvisningen körs samtidigt:
//   npm run build
//   node node_modules/vite/bin/vite.js preview --port 4173 --strictPort
// Användning: npm run screenshot
import { mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const URL = process.env.GAME_URL ?? 'http://localhost:4173/?seed=3';
await mkdir('screenshots', { recursive: true });

const browser = await chromium.launch({
  // Programvaru-WebGL så att det fungerar utan grafikkort.
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

/** Klickar på Spela. Returnerar false om menyn inte är byggd ännu. */
async function startRound(page) {
  const play = page.getByRole('button', { name: 'Spela' });
  if ((await play.count()) === 0) return false;
  await play.click();
  await page.waitForTimeout(600);
  return true;
}

async function capture(name, viewport, prepare) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => console.error(`[${name}] ${error.message}`));
  await page.goto(URL);
  await page.waitForTimeout(800);
  if (prepare && !(await prepare(page))) {
    console.log(`hoppar över ${name}: menyn finns inte ännu`);
  } else {
    await page.screenshot({ path: `screenshots/${name}.png` });
    console.log(`screenshots/${name}.png`);
  }
  await page.close();
}

const desktop = { width: 1280, height: 720 };

await capture('1-start', desktop);
await capture('2-spel', desktop, startRound);
await capture('3-hinder', desktop, async (page) => {
  if (!(await startRound(page))) return false;
  // Tvinga fram föräldern och flytta figurerna så att allt syns på en bild.
  await page.evaluate(() => {
    const s = window.__game.state;
    s.parent.phase = 'watching';
    s.parent.phaseLeft = 8;
    s.player.pos = { x: 5, z: 3 };
    s.tasks.undress = true;
    s.tasks.packTrunk = true;
    s.chatty.pos = { x: 0, z: 1 };
  });
  await page.waitForTimeout(300);
  return true;
});
await capture('4-mobil', { width: 390, height: 844 }, startRound);

await browser.close();
```

- [ ] **Steg 6: Typkontrollera**

Kör: `npm run typecheck`
Förväntat: ingen utskrift.

- [ ] **Steg 7: Bygg, ta en skärmbild och granska den**

Kör hela blocket som ett kommando. Det bygger spelet, startar förhandsvisningen i bakgrunden, tar bilderna och stänger förhandsvisningen igen:
```bash
npm run build
node node_modules/vite/bin/vite.js preview --port 4173 --strictPort > /dev/null 2>&1 &
PREVIEW_PID=$!
sleep 2
npm run screenshot
kill $PREVIEW_PID
```
Förväntat: bygget slutar med `✓ built in …`, sedan skrivs `screenshots/1-start.png` och tre rader som börjar med `hoppar över`.

Öppna `screenshots/1-start.png`. Du ska se hela rummet snett ovanifrån mot mörkblå bakgrund: ljust golv, ljusblått golv i duschdelen till höger, bruna bänkar längs övre och nedre kanten, en ljusblå skiljevägg, tre mörkt turkosa duschbås med gröna lampor längs högra väggen och en mörk dörröppning i vänstra väggen. Ingenting ska vara avklippt i kanterna.

- [ ] **Steg 8: Commit**

```bash
git add src/render/scene.ts src/render/room.ts src/ui/base.css src/main.ts scripts/screenshot.mjs
git commit -m "feat: 3D-scen med kamera och omklädningsrum"
```

---

### Uppgift 17: Figurer och föremål

Figurerna byggs av lådor. Armar och ben hänger i en "led" (en tom `Group` vid axeln eller höften) så att de kan svänga när figuren går. Figuren har fyra klädslar och är alltid påklädd, se avsnitt 3 i specen.

**Filer:**
- Skapa: `src/render/characters.ts`, `src/render/props.ts`

- [ ] **Steg 1: Skapa `src/render/characters.ts`**

```ts
import * as THREE from 'three';
import type { Outfit } from '../sim/tasks';

export type Pose = 'stand' | 'slip' | 'sit';

export interface CharacterOptions {
  /** Färg på matchtröja och hjälm. */
  jersey: number;
  hair: number;
  /** Färg på tröjan i vardagskläder. */
  hoodie?: number;
  skin?: number;
  /** 1 = barn. Vuxna är lite större. */
  scale?: number;
}

export interface CharacterView {
  group: THREE.Group;
  setOutfit(outfit: Outfit): void;
  setPose(pose: Pose): void;
  animate(time: number, moving: boolean): void;
}

const SKIN = 0xf2c9a0;
const HOCKEY_PANTS = 0x1f2937;
const BASE_LAYER = 0x4b5563;
const TOWEL = 0xfafafa;
const JEANS = 0x1e3a8a;
const DEFAULT_HOODIE = 0x2563eb;

type Part = THREE.Mesh<THREE.BoxGeometry, THREE.MeshLambertMaterial>;

function part(width: number, height: number, depth: number, color: number): Part {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.castShadow = true;
  return mesh;
}

/**
 * En klossig, tecknad figur. Figuren är alltid påklädd: hockeyutrustning,
 * underställ, handduk från bröstet till knäna, eller vardagskläder.
 */
export function createCharacter(options: CharacterOptions): CharacterView {
  const skin = options.skin ?? SKIN;
  const hoodie = options.hoodie ?? DEFAULT_HOODIE;

  // `group` flyttas och vrids av spelet. `body` används för poser (ligga, sitta).
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  if (options.scale) group.scale.setScalar(options.scale);

  const torso = part(0.5, 0.55, 0.3, options.jersey);
  torso.position.y = 0.875;
  const head = part(0.34, 0.34, 0.32, skin);
  head.position.y = 1.34;
  const hair = part(0.36, 0.12, 0.34, options.hair);
  hair.position.y = 1.53;
  const helmet = part(0.42, 0.3, 0.4, options.jersey);
  helmet.position.y = 1.46;
  const pads = part(0.74, 0.18, 0.36, options.jersey);
  pads.position.y = 1.1;
  const towel = part(0.56, 0.72, 0.36, TOWEL);
  towel.position.y = 0.8;
  body.add(torso, head, hair, helmet, pads, towel);

  for (const x of [-0.08, 0.08]) {
    const eye = part(0.05, 0.05, 0.02, 0x111827);
    eye.castShadow = false;
    eye.position.set(x, 1.37, 0.165);
    body.add(eye);
  }

  // Armar och ben hänger i en led (pivot) så att de kan svänga när figuren går.
  const limb = (x: number, y: number, w: number, h: number, d: number, color: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const mesh = part(w, h, d, color);
    mesh.position.y = -h / 2;
    pivot.add(mesh);
    body.add(pivot);
    return { pivot, mesh };
  };
  const legL = limb(-0.13, 0.6, 0.2, 0.6, 0.22, HOCKEY_PANTS);
  const legR = limb(0.13, 0.6, 0.2, 0.6, 0.22, HOCKEY_PANTS);
  const armL = limb(-0.33, 1.12, 0.14, 0.5, 0.16, options.jersey);
  const armR = limb(0.33, 1.12, 0.14, 0.5, 0.16, options.jersey);

  const gloves = [armL, armR].map((arm) => {
    const glove = part(0.2, 0.18, 0.22, HOCKEY_PANTS);
    glove.position.y = -0.5;
    arm.pivot.add(glove);
    return glove;
  });

  const paint = (mesh: Part, color: number): void => {
    mesh.material.color.setHex(color);
  };
  const paintLimbs = (arms: number, legs: number): void => {
    paint(armL.mesh, arms);
    paint(armR.mesh, arms);
    paint(legL.mesh, legs);
    paint(legR.mesh, legs);
  };

  let pose: Pose = 'stand';

  const setOutfit = (outfit: Outfit): void => {
    const gear = outfit === 'gear';
    helmet.visible = gear;
    pads.visible = gear;
    for (const glove of gloves) glove.visible = gear;
    hair.visible = !gear;
    towel.visible = outfit === 'towel';
    switch (outfit) {
      case 'gear':
        paint(torso, options.jersey);
        paintLimbs(options.jersey, HOCKEY_PANTS);
        break;
      case 'baseLayer':
        paint(torso, BASE_LAYER);
        paintLimbs(BASE_LAYER, BASE_LAYER);
        break;
      case 'towel':
        paint(torso, TOWEL);
        paintLimbs(skin, skin);
        break;
      case 'clothes':
        paint(torso, hoodie);
        paintLimbs(hoodie, JEANS);
        break;
    }
  };

  const setPose = (next: Pose): void => {
    if (next === pose) return;
    pose = next;
    body.rotation.set(0, 0, 0);
    body.position.set(0, 0, 0);
    for (const l of [legL, legR, armL, armR]) l.pivot.rotation.x = 0;
    if (next === 'slip') {
      // Ligger på rygg med ansiktet uppåt.
      body.rotation.x = -Math.PI / 2;
      body.position.set(0, 0.2, 0.7);
    }
    if (next === 'sit') {
      legL.pivot.rotation.x = -Math.PI / 2;
      legR.pivot.rotation.x = -Math.PI / 2;
      body.position.y = -0.12;
    }
  };

  const animate = (time: number, moving: boolean): void => {
    if (pose !== 'stand') return;
    const swing = moving ? Math.sin(time * 11) * 0.7 : 0;
    legL.pivot.rotation.x = swing;
    legR.pivot.rotation.x = -swing;
    armL.pivot.rotation.x = -swing * 0.8;
    armR.pivot.rotation.x = swing * 0.8;
  };

  setOutfit('gear');
  return { group, setOutfit, setPose, animate };
}
```

- [ ] **Steg 2: Skapa `src/render/props.ts`**

`HIDING_DECOR` måste ha samma antal poster och samma ordning som `HIDING_SPOTS` i `src/sim/layout.ts`: post 0 hör till gömställe 0, och så vidare.

```ts
import * as THREE from 'three';
import type { Vec2 } from '../sim/types';
import { box } from './room';

function basic(color: number, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity });
}

function cylinder(radius: number, height: number, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height, 16),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.position.y = height / 2;
  mesh.castShadow = true;
  return mesh;
}

/** Hockeytrunk: stor väska på golvet. */
export function createTrunk(color: number): THREE.Group {
  const group = new THREE.Group();
  const body = box(0.95, 0.4, 0.45, color);
  body.position.y = 0.2;
  const lid = box(0.97, 0.06, 0.47, 0x111827);
  lid.position.y = 0.42;
  group.add(body, lid);
  return group;
}

/** Liten sportväska. */
export function createBag(color: number): THREE.Group {
  const group = new THREE.Group();
  const body = box(0.6, 0.32, 0.34, color);
  body.position.y = 0.16;
  const strap = box(0.5, 0.04, 0.08, 0x111827);
  strap.position.y = 0.34;
  group.add(body, strap);
  return group;
}

/** Hockeyklubba som står lutad mot väggen. */
export function createStick(): THREE.Group {
  const group = new THREE.Group();
  const shaft = box(0.05, 1.5, 0.05, 0xfbbf24);
  shaft.position.y = 0.75;
  const blade = box(0.32, 0.08, 0.05, 0x111827);
  blade.position.set(0.14, 0.04, 0);
  group.add(shaft, blade);
  group.rotation.x = -0.18;
  return group;
}

export function createPuddle(radius: number): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 24), basic(0x38bdf8, 0.55));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  return mesh;
}

/** Studsande pil som pekar ner på nästa plats. */
export function createArrow(): THREE.Group {
  const group = new THREE.Group();
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 4), basic(0xfacc15));
  head.rotation.x = Math.PI;
  head.position.y = 0.25;
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.16), basic(0xfacc15));
  shaft.position.y = 0.7;
  group.add(head, shaft);
  return group;
}

/** Utropstecken som visas vid dörren när det knackar. */
export function createExclamation(): THREE.Group {
  const group = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.18), basic(0xef4444));
  bar.position.y = 0.5;
  const dot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), basic(0xef4444));
  dot.position.y = 0.05;
  group.add(bar, dot);
  return group;
}

/** Förälderns synfält: en tårtbit på golvet som pekar in i rummet (+x). */
export function createVisionCone(range: number, halfAngle: number): THREE.Mesh {
  const geometry = new THREE.CircleGeometry(range, 32, -halfAngle, halfAngle * 2);
  const mesh = new THREE.Mesh(geometry, basic(0xfde047, 0.22));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
}

/** Den borttappade strumpan. Bara tån sticker fram. */
export function createSock(): THREE.Mesh {
  const mesh = box(0.16, 0.08, 0.3, 0xffffff);
  mesh.position.y = 0.04;
  return mesh;
}

export interface HidingDecor {
  /** Var föremålet står. */
  prop: Vec2;
  /** Var strumptån sticker fram om strumpan ligger här. */
  sock: Vec2;
  build(): THREE.Object3D;
}

/** Ett föremål per gömställe, i samma ordning som HIDING_SPOTS i sim/layout.ts. */
export const HIDING_DECOR: readonly HidingDecor[] = [
  {
    prop: { x: -4, z: 4.7 },
    sock: { x: -3.6, z: 4.32 },
    build: () => {
      const shoebox = box(0.5, 0.25, 0.3, 0x9ca3af);
      shoebox.position.y = 0.125;
      return shoebox;
    },
  },
  {
    prop: { x: -4.5, z: -4.15 },
    sock: { x: -3.85, z: -4.1 },
    build: () => createTrunk(0xdc2626),
  },
  {
    prop: { x: 3.5, z: 4.55 },
    sock: { x: 3.12, z: 4.4 },
    build: () => cylinder(0.28, 0.7, 0x6b7280),
  },
  {
    prop: { x: 2.7, z: -4.7 },
    sock: { x: 2.35, z: -4.32 },
    build: () => {
      const crate = box(0.5, 0.25, 0.3, 0x92400e);
      crate.position.y = 0.125;
      return crate;
    },
  },
  {
    prop: { x: 4.8, z: 4.72 },
    sock: { x: 5.2, z: 4.62 },
    build: () => cylinder(0.22, 0.35, 0x2563eb),
  },
  {
    prop: { x: -6.55, z: -4.6 },
    sock: { x: -6.15, z: -4.5 },
    build: () => {
      const crate = box(0.6, 0.5, 0.5, 0x65a30d);
      crate.position.y = 0.25;
      return crate;
    },
  },
];
```

- [ ] **Steg 3: Typkontrollera**

Kör: `npm run typecheck`
Förväntat: ingen utskrift. (Figurerna syns först i nästa uppgift.)

- [ ] **Steg 4: Commit**

```bash
git add src/render/characters.ts src/render/props.ts
git commit -m "feat: klossiga figurer med fyra klädslar samt föremål"
```

---

### Uppgift 18: Vyn som ritar spelets tillstånd

`GameView` skapar alla 3D-objekt en gång. `reset` bygger om det som slumpas per runda (pölar, strumpans plats). `sync` anropas varje bild och flyttar objekten efter simuleringen. Vyn ändrar aldrig simuleringen.

**Filer:**
- Skapa: `src/render/view.ts`
- Ändra: `src/main.ts` (ersätt hela filen)

- [ ] **Steg 1: Skapa `src/render/view.ts`**

```ts
import * as THREE from 'three';
import { CONFIG } from '../config';
import type { GameState } from '../sim/game';
import { guideTarget } from '../sim/guide';
import { BAG, BENCH_NORTH, BENCH_SOUTH, DOOR, PARENT_POS, SPOT, TRUNK } from '../sim/layout';
import { outfitOf, type Outfit } from '../sim/tasks';
import { createCharacter, type CharacterView } from './characters';
import {
  createArrow,
  createBag,
  createExclamation,
  createPuddle,
  createSock,
  createStick,
  createTrunk,
  createVisionCone,
  HIDING_DECOR,
} from './props';
import { buildRoom, type RoomView } from './room';

const LAMP_FREE = 0x22c55e;
const LAMP_BUSY = 0xef4444;

/** Lagkamrater som bara sitter på bänkarna som dekoration. */
const SEATED: ReadonlyArray<{ x: number; north: boolean; outfit: Outfit; jersey: number; hair: number }> = [
  { x: -3, north: true, outfit: 'gear', jersey: 0x16a34a, hair: 0x78350f },
  { x: 1, north: false, outfit: 'clothes', jersey: 0x16a34a, hair: 0x111827 },
  { x: -5, north: false, outfit: 'baseLayer', jersey: 0x16a34a, hair: 0xfcd34d },
];

/** Ritar spelets tillstånd i 3D. Läser bara simuleringen, ändrar den aldrig. */
export class GameView {
  private readonly room: RoomView;
  private readonly player: CharacterView;
  private readonly chatty: CharacterView;
  private readonly parent: CharacterView;
  private readonly arrow: THREE.Group;
  private readonly exclamation: THREE.Group;
  private readonly cone: THREE.Mesh;
  private readonly sock: THREE.Mesh;
  private readonly bag: THREE.Group;
  private readonly stick: THREE.Group;
  private readonly puddles = new THREE.Group();

  constructor(scene: THREE.Scene) {
    this.room = buildRoom();
    scene.add(this.room.group, this.puddles);

    this.player = createCharacter({ jersey: 0x2563eb, hair: 0x92400e, hoodie: 0xf59e0b });
    this.chatty = createCharacter({ jersey: 0x16a34a, hair: 0xdc2626, hoodie: 0x16a34a });
    this.chatty.setOutfit('clothes');
    this.parent = createCharacter({ jersey: 0x7c3aed, hair: 0x374151, hoodie: 0x7c3aed, scale: 1.25 });
    this.parent.setOutfit('clothes');
    this.parent.group.position.set(PARENT_POS.x, 0, PARENT_POS.z);
    this.parent.group.rotation.y = Math.PI / 2;
    scene.add(this.player.group, this.chatty.group, this.parent.group);

    for (const mate of SEATED) {
      const character = createCharacter({ jersey: mate.jersey, hair: mate.hair, hoodie: 0x0891b2 });
      character.setOutfit(mate.outfit);
      character.setPose('sit');
      const bench = mate.north ? BENCH_NORTH : BENCH_SOUTH;
      character.group.position.set(mate.x, 0, (bench.minZ + bench.maxZ) / 2);
      character.group.rotation.y = mate.north ? 0 : Math.PI;
      scene.add(character.group);
    }

    const trunk = createTrunk(0x1d4ed8);
    trunk.position.set(TRUNK.x, 0, TRUNK.z - 0.25);
    this.bag = createBag(0xf59e0b);
    this.bag.position.set(BAG.x, 0, BAG.z - 0.25);
    this.stick = createStick();
    this.stick.position.set(SPOT.x + 0.7, 0, BENCH_NORTH.maxZ + 0.05);
    scene.add(trunk, this.bag, this.stick);

    for (const decor of HIDING_DECOR) {
      const prop = decor.build();
      prop.position.x = decor.prop.x;
      prop.position.z = decor.prop.z;
      scene.add(prop);
    }

    this.sock = createSock();
    this.arrow = createArrow();
    this.exclamation = createExclamation();
    this.exclamation.position.set(DOOR.x + 0.2, 2.5, DOOR.z);
    const halfAngle = (CONFIG.parent.coneHalfAngleDeg * Math.PI) / 180;
    this.cone = createVisionCone(CONFIG.parent.coneRange, halfAngle);
    this.cone.position.x = PARENT_POS.x;
    this.cone.position.z = PARENT_POS.z;
    scene.add(this.sock, this.arrow, this.exclamation, this.cone);
  }

  /** Bygger om det som slumpas per runda. Anropas när en runda startar. */
  reset(state: GameState): void {
    this.puddles.clear();
    for (const puddle of state.puddles.puddles) {
      const mesh = createPuddle(CONFIG.puddles.radius);
      mesh.position.x = puddle.x;
      mesh.position.z = puddle.z;
      this.puddles.add(mesh);
    }
    const hiding = HIDING_DECOR[state.sock.hiddenAt];
    this.sock.position.x = hiding.sock.x;
    this.sock.position.z = hiding.sock.z;
  }

  sync(state: GameState, time: number): void {
    const playing = state.phase === 'playing';

    const p = state.player;
    this.player.group.visible = p.inBooth === null;
    this.player.group.position.set(p.pos.x, 0, p.pos.z);
    this.player.group.rotation.y = p.facing;
    this.player.setOutfit(outfitOf(state.tasks));
    this.player.setPose(p.stunKind === 'slip' ? 'slip' : 'stand');
    this.player.animate(time, p.moving);

    const c = state.chatty;
    this.chatty.group.position.set(c.pos.x, 0, c.pos.z);
    this.chatty.group.rotation.y = c.facing;
    this.chatty.animate(time, c.moving);

    const parentPhase = state.parent.phase;
    this.parent.group.visible = playing && (parentPhase === 'watching' || parentPhase === 'talking');
    this.cone.visible = playing && parentPhase === 'watching';
    this.exclamation.visible = playing && parentPhase === 'warning';
    this.exclamation.position.y = 2.5 + Math.sin(time * 12) * 0.12;

    state.showers.booths.forEach((booth, i) => {
      const view = this.room.booths[i];
      const busy = booth.occupant !== 'none';
      view.lamp.material.color.setHex(busy ? LAMP_BUSY : LAMP_FREE);
      view.steam.visible = busy;
      view.steam.children.forEach((puff, j) => {
        puff.position.y = (puff.userData.baseY as number) + Math.sin(time * 2 + j * 1.7) * 0.12;
      });
    });

    this.sock.visible = !state.sock.found;
    this.bag.visible = !state.tasks.grabBag;
    this.stick.visible = !state.tasks.grabBag;

    const target = guideTarget(state);
    this.arrow.visible = target !== null;
    if (target) {
      this.arrow.position.set(target.x, 2.1 + Math.sin(time * 5) * 0.18, target.z);
      this.arrow.rotation.y = time * 2;
    }
  }
}
```

- [ ] **Steg 2: Ersätt hela `src/main.ts` med en tillfällig version som visar vyn**

```ts
// Tillfällig startfil som visar rummet med figurer och föremål. Byts ut i uppgift 23.
import { createScene, hasWebGL } from './render/scene';
import { GameView } from './render/view';
import { Game } from './sim/game';
import './ui/base.css';

const canvas = document.getElementById('game') as HTMLCanvasElement;

if (hasWebGL()) {
  const context = createScene(canvas);
  const game = new Game();
  const view = new GameView(context.scene);
  view.reset(game.state);
  const frame = (now: number): void => {
    view.sync(game.state, now / 1000);
    context.render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
```

- [ ] **Steg 3: Typkontrollera, bygg och ta en ny skärmbild**

Kör:
```bash
npm run typecheck
```
Förväntat: ingen utskrift. Kör sedan hela blocket som ett kommando:
```bash
npm run build
node node_modules/vite/bin/vite.js preview --port 4173 --strictPort > /dev/null 2>&1 &
PREVIEW_PID=$!
sleep 2
npm run screenshot
kill $PREVIEW_PID
```
Förväntat: `screenshots/1-start.png` och tre rader som börjar med `hoppar över`.

Öppna `screenshots/1-start.png`. Utöver rummet ska du nu se: en figur i blå hockeyutrustning med hjälm framför den orange dynan på övre bänken, en blå trunk och en orange väska intill, en gul klubba mot väggen, tre sittande lagkamrater på bänkarna, en stående lagkamrat i grönt nere till vänster, ljusblå vattenpölar nära skiljeväggen och ånga över de duschbås som har röd lampa.

- [ ] **Steg 4: Commit**

```bash
git add src/render/view.ts src/main.ts
git commit -m "feat: vy som ritar spelets tillstånd i 3D"
```

---

# Milstolpe 3: Ram

### Uppgift 19: Klocka, checklista och förloppsring

HUD:en är vanlig HTML ovanpå 3D-vyn. Två små rena funktioner, `formatTime` och `bubbleFor`, innehåller logiken och enhetstestas. Resten är DOM-kod som kontrolleras i röktestet i uppgift 23.

Testet stubbar bort CSS-importen med `vi.mock`, eftersom Vitest kör i Node där CSS-filer inte kan laddas. Därför importeras `hud.ts` med `await import` efter `vi.mock`.

**Filer:**
- Skapa: `src/ui/hud.ts`, `src/ui/hud.css`
- Test: `tests/hud.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/hud.test.ts`**

```ts
import { describe, expect, it, vi } from 'vitest';

// hud.ts importerar en CSS-fil, vilket bara fungerar i webbläsaren.
vi.mock('../src/ui/hud.css', () => ({}));

const { bubbleFor, formatTime } = await import('../src/ui/hud');

describe('formatTime', () => {
  it('visar minuter och sekunder', () => {
    expect(formatTime(90)).toBe('1:30');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(9)).toBe('0:09');
  });

  it('avrundar uppåt så att 0:00 bara visas när tiden är slut', () => {
    expect(formatTime(0.2)).toBe('0:01');
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(-1)).toBe('0:00');
  });
});

describe('bubbleFor', () => {
  it('visar vem som pratar', () => {
    expect(bubbleFor({ type: 'caught', by: 'parent', line: 'Har du druckit vatten?' })).toEqual({
      speaker: 'Förälder',
      text: 'Har du druckit vatten?',
    });
    expect(bubbleFor({ type: 'caught', by: 'chatty', line: 'Såg du mitt mål?!' })?.speaker).toBe(
      'Lagkamrat',
    );
  });

  it('visar kommentaren från ett tomt gömställe', () => {
    expect(bubbleFor({ type: 'searchedEmpty', line: 'Bara en gammal tejprulle.' })?.text).toBe(
      'Bara en gammal tejprulle.',
    );
  });

  it('visar ingen bubbla för händelser utan text', () => {
    expect(bubbleFor({ type: 'started' })).toBeNull();
    expect(bubbleFor({ type: 'taskDone', task: 'undress' })).toBeNull();
    expect(bubbleFor({ type: 'won' })).toBeNull();
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/hud.test.ts`
Förväntat: FAIL. `../src/ui/hud` går inte att importera.

- [ ] **Steg 3: Skapa `src/ui/hud.css`**

```css
.hud[hidden] {
  display: none;
}

.hud-timer {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 18px;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.8);
  color: #f8fafc;
  font-size: 30px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.hud-timer.is-low {
  background: #dc2626;
  animation: hud-pulse 0.5s infinite alternate;
}

@keyframes hud-pulse {
  to {
    transform: translateX(-50%) scale(1.08);
  }
}

.hud-list {
  position: absolute;
  top: 12px;
  left: 12px;
  margin: 0;
  padding: 10px 14px;
  list-style: none;
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.9);
  font-size: 15px;
  line-height: 1.5;
}

.hud-list li::before {
  content: '○ ';
}

.hud-list li.is-done {
  color: #64748b;
  text-decoration: line-through;
}

.hud-list li.is-done::before {
  content: '✔ ';
}

.hud-list li.is-next {
  font-weight: 800;
  color: #b45309;
}

.hud-list li.is-next::before {
  content: '➤ ';
}

.hud-list li.hud-sock {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid #cbd5e1;
}

.hud-list li.hud-sock::before {
  content: '';
}

.hud-bubble {
  position: absolute;
  top: 70px;
  left: 50%;
  transform: translateX(-50%);
  max-width: min(80vw, 520px);
  padding: 10px 18px;
  border-radius: 18px;
  background: #ffffff;
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.35);
  font-size: 20px;
  font-weight: 700;
  text-align: center;
}

.hud-bubble[hidden],
.hud-hint[hidden],
.hud-prompt[hidden] {
  display: none;
}

.hud-bubble small {
  display: block;
  font-size: 13px;
  font-weight: 600;
  color: #64748b;
}

.hud-hint {
  position: absolute;
  bottom: 150px;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 14px;
  border-radius: 12px;
  background: rgba(254, 243, 199, 0.95);
  font-size: 16px;
  font-weight: 700;
  white-space: nowrap;
}

.hud-prompt {
  position: absolute;
  bottom: 60px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 18px 8px 8px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.85);
  color: #f8fafc;
  font-size: 18px;
  font-weight: 700;
  white-space: nowrap;
}

/* Förloppsringen fylls medurs. --progress går från 0 till 100. */
.hud-ring {
  --progress: 0;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background:
    radial-gradient(circle, #0f172a 55%, transparent 57%),
    conic-gradient(#facc15 calc(var(--progress) * 1%), rgba(255, 255, 255, 0.25) 0);
}

.hud-prompt small {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: #cbd5e1;
}

/* Smala skärmar (mobil på höjden): checklistan flyttar ner under klockan. */
@media (max-width: 640px) {
  .hud-list {
    top: 64px;
    padding: 8px 10px;
    font-size: 13px;
    line-height: 1.35;
  }

  .hud-bubble {
    top: auto;
    bottom: 220px;
    font-size: 17px;
  }

  .hud-hint {
    bottom: 180px;
    white-space: normal;
    text-align: center;
  }
}

/* Låga skärmar (mobil på bredden): mindre checklista. */
@media (max-height: 480px) {
  .hud-list {
    padding: 6px 10px;
    font-size: 12px;
    line-height: 1.3;
  }
}
```

- [ ] **Steg 4: Skapa `src/ui/hud.ts`**

Text från spelet sätts alltid med `textContent`, aldrig med `innerHTML`.

```ts
import type { ActionTarget, GameEvent, GameState } from '../sim/game';
import { targetLabel } from '../sim/game';
import { guideHint } from '../sim/guide';
import { nextRequiredTask, TASK_LABELS, TASK_ORDER, type TaskId } from '../sim/tasks';
import './hud.css';

const BUBBLE_SECONDS = 3;
const LOW_TIME_SECONDS = 15;

export function formatTime(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(whole / 60);
  return `${minutes}:${String(whole % 60).padStart(2, '0')}`;
}

/** Text och avsändare för pratbubblan, eller null om händelsen inte ska visas. */
export function bubbleFor(event: GameEvent): { speaker: string; text: string } | null {
  switch (event.type) {
    case 'caught':
      return { speaker: event.by === 'parent' ? 'Förälder' : 'Lagkamrat', text: event.line };
    case 'coldWater':
      return { speaker: 'Du', text: 'Brr! Kallt!' };
    case 'slipped':
      return { speaker: 'Du', text: 'Hoppsan! Halt golv!' };
    case 'sockFound':
      return { speaker: 'Du', text: 'Där är strumpan!' };
    case 'searchedEmpty':
      return { speaker: 'Du', text: event.line };
    case 'parentKnock':
      return { speaker: 'Dörren', text: 'Knack, knack!' };
    default:
      return null;
  }
}

/** Klocka, checklista, förloppsring, tips och pratbubblor ovanpå 3D-vyn. */
export class Hud {
  private readonly root: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly items = new Map<TaskId, HTMLElement>();
  private readonly sock: HTMLElement;
  private readonly bubble: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly prompt: HTMLElement;
  private readonly ring: HTMLElement;
  private readonly promptLabel: HTMLElement;
  private bubbleUntil = 0;

  constructor(parent: HTMLElement, touch: boolean) {
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="hud-timer">0:00</div>
      <ul class="hud-list"></ul>
      <div class="hud-bubble" hidden></div>
      <div class="hud-hint" hidden></div>
      <div class="hud-prompt" hidden>
        <div class="hud-ring"></div>
        <div><span class="hud-prompt-label"></span>
        <small>${touch ? 'Håll in knappen' : 'Håll in MELLANSLAG'}</small></div>
      </div>
    `;
    parent.appendChild(this.root);

    this.timer = this.root.querySelector('.hud-timer')!;
    this.bubble = this.root.querySelector('.hud-bubble')!;
    this.hint = this.root.querySelector('.hud-hint')!;
    this.prompt = this.root.querySelector('.hud-prompt')!;
    this.ring = this.root.querySelector('.hud-ring')!;
    this.promptLabel = this.root.querySelector('.hud-prompt-label')!;

    const list = this.root.querySelector('.hud-list')!;
    for (const task of TASK_ORDER) {
      const item = document.createElement('li');
      item.textContent = task === 'towel' ? `${TASK_LABELS[task]} (frivillig)` : TASK_LABELS[task];
      list.appendChild(item);
      this.items.set(task, item);
    }
    this.sock = document.createElement('li');
    this.sock.className = 'hud-sock';
    list.appendChild(this.sock);
  }

  show(visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) this.bubble.hidden = true;
  }

  /** `prompt` är det spelaren kan göra just nu, `now` är klockan i sekunder. */
  update(state: GameState, prompt: ActionTarget | null, now: number): void {
    this.timer.textContent = formatTime(state.timeLeft);
    this.timer.classList.toggle('is-low', state.timeLeft <= LOW_TIME_SECONDS);

    const next = nextRequiredTask(state.tasks);
    for (const [task, item] of this.items) {
      item.classList.toggle('is-done', state.tasks[task]);
      item.classList.toggle('is-next', task === next);
    }
    this.sock.textContent = `Strumpor: ${state.sock.found ? 2 : 1}/2`;

    for (const event of state.events) {
      const bubble = bubbleFor(event);
      if (!bubble) continue;
      this.bubble.replaceChildren();
      const speaker = document.createElement('small');
      speaker.textContent = bubble.speaker;
      this.bubble.append(speaker, bubble.text);
      this.bubble.hidden = false;
      this.bubbleUntil = now + BUBBLE_SECONDS;
    }
    if (now > this.bubbleUntil) this.bubble.hidden = true;

    const hint = guideHint(state);
    this.hint.hidden = hint === null;
    if (hint) this.hint.textContent = hint;

    const stunned = state.player.stunLeft > 0;
    this.prompt.hidden = prompt === null || stunned;
    if (prompt) {
      this.promptLabel.textContent = targetLabel(prompt);
      const progress =
        state.action.duration > 0 ? (state.action.progress / state.action.duration) * 100 : 0;
      this.ring.style.setProperty('--progress', progress.toFixed(1));
    }
  }
}
```

- [ ] **Steg 5: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/hud.test.ts`
Förväntat: PASS, 5 tester.

- [ ] **Steg 6: Commit**

```bash
git add src/ui/hud.ts src/ui/hud.css tests/hud.test.ts
git commit -m "feat: HUD med klocka, checklista, förloppsring och pratbubblor"
```

---

### Uppgift 20: Rekord, startmeny och resultatskärm

**Filer:**
- Skapa: `src/ui/storage.ts`, `src/ui/screens.css`, `src/ui/menu.ts`, `src/ui/result.ts`
- Test: `tests/storage.test.ts`

- [ ] **Steg 1: Skriv det fallande testet `tests/storage.test.ts`**

Lagringen testas med en låtsaslagring, så att testet inte behöver någon webbläsare. Testet täcker också fallet att lagringen kastar fel, vilket händer i privat läge i vissa webbläsare.

```ts
import { describe, expect, it } from 'vitest';
import { loadBest, saveBest, type KeyValueStore } from '../src/ui/storage';

function fakeStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

const brokenStore: KeyValueStore = {
  getItem: () => {
    throw new Error('nekad');
  },
  setItem: () => {
    throw new Error('nekad');
  },
};

describe('storage', () => {
  it('har inget rekord från början', () => {
    expect(loadBest(fakeStore())).toBeNull();
  });

  it('sparar ett första rekord och läser det igen', () => {
    const store = fakeStore();
    expect(saveBest(store, 420)).toBe(true);
    expect(loadBest(store)).toBe(420);
  });

  it('skriver bara över med högre poäng', () => {
    const store = fakeStore();
    saveBest(store, 420);
    expect(saveBest(store, 300)).toBe(false);
    expect(loadBest(store)).toBe(420);
    expect(saveBest(store, 500)).toBe(true);
    expect(loadBest(store)).toBe(500);
  });

  it('noll poäng blir aldrig rekord', () => {
    const store = fakeStore();
    expect(saveBest(store, 0)).toBe(false);
    expect(loadBest(store)).toBeNull();
  });

  it('struntar i trasiga värden', () => {
    const store = fakeStore();
    store.data.set('skynda-dig:best', 'banan');
    expect(loadBest(store)).toBeNull();
  });

  it('fungerar utan lagring och med lagring som kastar fel', () => {
    expect(loadBest(null)).toBeNull();
    expect(saveBest(null, 100)).toBe(true);
    expect(loadBest(brokenStore)).toBeNull();
    expect(saveBest(brokenStore, 100)).toBe(true);
  });
});
```

- [ ] **Steg 2: Kör testet och se det falla**

Kör: `npx vitest run tests/storage.test.ts`
Förväntat: FAIL. `../src/ui/storage` går inte att importera.

- [ ] **Steg 3: Skapa `src/ui/storage.ts`**

```ts
/** Det minsta vi behöver av localStorage, så att det går att testa utan webbläsare. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const BEST_KEY = 'skynda-dig:best';

/** localStorage om det går att använda, annars null (t.ex. i privat läge). */
export function safeLocalStorage(): KeyValueStore | null {
  try {
    const store = window.localStorage;
    store.setItem('skynda-dig:test', '1');
    return store;
  } catch {
    return null;
  }
}

export function loadBest(store: KeyValueStore | null): number | null {
  if (!store) return null;
  try {
    const raw = store.getItem(BEST_KEY);
    if (raw === null) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}

/** Sparar poängen om den är ett nytt rekord. Returnerar true vid nytt rekord. */
export function saveBest(store: KeyValueStore | null, points: number): boolean {
  if (points <= 0) return false;
  const best = loadBest(store);
  if (best !== null && points <= best) return false;
  try {
    store?.setItem(BEST_KEY, String(points));
  } catch {
    // Går det inte att spara spelar vi vidare utan rekord.
  }
  return true;
}
```

- [ ] **Steg 4: Kör testet och se det gå igenom**

Kör: `npx vitest run tests/storage.test.ts`
Förväntat: PASS, 6 tester.

- [ ] **Steg 5: Skapa `src/ui/screens.css`**

```css
.screen {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(15, 23, 42, 0.6);
  pointer-events: auto;
}

.screen[hidden] {
  display: none;
}

.screen-card {
  width: min(92vw, 460px);
  max-height: 92vh;
  overflow: auto;
  padding: 24px 28px;
  border-radius: 24px;
  background: #ffffff;
  box-shadow: 0 16px 40px rgba(15, 23, 42, 0.45);
  text-align: center;
}

.screen-card h1,
.screen-card h2 {
  margin: 0 0 8px;
  font-size: 40px;
  color: #1d4ed8;
}

.screen-card p {
  margin: 8px 0;
  font-size: 17px;
  line-height: 1.4;
}

.screen-help {
  margin: 14px 0;
  padding: 10px 14px;
  border-radius: 14px;
  background: #f1f5f9;
  font-size: 15px;
  text-align: left;
}

.screen-help li {
  margin: 4px 0 4px 18px;
}

.screen-button {
  margin-top: 12px;
  padding: 14px 44px;
  border: 0;
  border-radius: 999px;
  background: #f59e0b;
  color: #1f2937;
  font: 800 24px/1 inherit;
  cursor: pointer;
}

.screen-button:hover,
.screen-button:focus-visible {
  background: #fbbf24;
}

.screen-link {
  display: block;
  margin: 14px auto 0;
  border: 0;
  background: none;
  color: #475569;
  font: 600 15px/1 inherit;
  cursor: pointer;
}

.screen-best {
  font-weight: 700;
  color: #475569;
}

.result-stars {
  font-size: 44px;
  letter-spacing: 6px;
}

.result-lines {
  margin: 12px 0;
  padding: 0;
  list-style: none;
  font-size: 17px;
}

.result-lines li {
  display: flex;
  justify-content: space-between;
  padding: 4px 0;
  border-bottom: 1px solid #e2e8f0;
}

.result-total {
  font-size: 26px;
  font-weight: 800;
}

.result-record {
  color: #16a34a;
  font-weight: 800;
}
```

- [ ] **Steg 6: Skapa `src/ui/menu.ts`**

```ts
import { CONFIG } from '../config';
import './screens.css';

export interface MenuOptions {
  touch: boolean;
  onStart(): void;
  onToggleSound(enabled: boolean): void;
}

/** Startmenyn: titel, kort förklaring, styrning, rekord och ljudknapp. */
export class Menu {
  private readonly root: HTMLElement;
  private readonly best: HTMLElement;
  private soundOn = true;

  constructor(parent: HTMLElement, options: MenuOptions) {
    const controls = options.touch
      ? `<li>Styr med spaken till vänster</li>
         <li>Dra spaken lite grann för att gå försiktigt över vattenpölar</li>
         <li>Håll in knappen till höger för att göra saker</li>`
      : `<li><b>WASD</b> eller <b>piltangenter</b>: spring</li>
         <li><b>Shift</b>: gå försiktigt över vattenpölar</li>
         <li>Håll in <b>mellanslag</b> för att göra saker</li>`;

    this.root = document.createElement('div');
    this.root.className = 'screen';
    this.root.innerHTML = `
      <div class="screen-card">
        <h1>Skynda dig!</h1>
        <p>Träningen är slut och bilen går om ${CONFIG.roundSeconds} sekunder.
        Byt om, duscha och hinn ut i tid!</p>
        <ul class="screen-help">
          ${controls}
          <li>Göm dig i duschdelen eller i hörnet när det knackar på dörren</li>
        </ul>
        <p class="screen-best" hidden></p>
        <button class="screen-button" type="button">Spela</button>
        <button class="screen-link" type="button">Ljud: på</button>
      </div>
    `;
    parent.appendChild(this.root);

    this.best = this.root.querySelector('.screen-best')!;
    this.root.querySelector('.screen-button')!.addEventListener('click', () => options.onStart());

    const sound = this.root.querySelector<HTMLElement>('.screen-link')!;
    sound.addEventListener('click', () => {
      this.soundOn = !this.soundOn;
      sound.textContent = `Ljud: ${this.soundOn ? 'på' : 'av'}`;
      options.onToggleSound(this.soundOn);
    });
  }

  show(best: number | null): void {
    this.best.hidden = best === null;
    if (best !== null) this.best.textContent = `Bästa poäng: ${best}`;
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }
}
```

- [ ] **Steg 7: Skapa `src/ui/result.ts`**

```ts
import type { ScoreResult } from '../sim/scoring';
import './screens.css';

export interface RoundResult {
  won: boolean;
  score: ScoreResult;
  best: number | null;
  newBest: boolean;
  tasksDone: number;
  tasksTotal: number;
}

function element(tag: string, className: string, text: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

/** Resultatskärmen efter en runda: stjärnor, poängrader och "Spela igen". */
export class ResultScreen {
  private readonly root: HTMLElement;
  private readonly body: HTMLElement;

  constructor(parent: HTMLElement, onAgain: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'screen';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="screen-card">
        <div class="result-body"></div>
        <button class="screen-button" type="button">Spela igen</button>
      </div>
    `;
    parent.appendChild(this.root);
    this.body = this.root.querySelector('.result-body')!;
    this.root.querySelector('.screen-button')!.addEventListener('click', onAgain);
  }

  show(result: RoundResult): void {
    const nodes: HTMLElement[] = [];
    if (result.won) {
      nodes.push(element('h2', '', 'Du hann!'));
      nodes.push(
        element('div', 'result-stars', '★'.repeat(result.score.stars) + '☆'.repeat(3 - result.score.stars)),
      );
      const lines = document.createElement('ul');
      lines.className = 'result-lines';
      for (const line of result.score.lines) {
        const item = document.createElement('li');
        item.append(element('span', '', line.label), element('span', '', `+${line.points}`));
        lines.appendChild(item);
      }
      nodes.push(lines);
      nodes.push(element('p', 'result-total', `${result.score.points} poäng`));
      if (result.newBest) nodes.push(element('p', 'result-record', 'Nytt rekord!'));
    } else {
      nodes.push(element('h2', '', 'Bilen åkte utan dig!'));
      nodes.push(
        element('p', '', `Du hann med ${result.tasksDone} av ${result.tasksTotal} uppgifter. Försök igen!`),
      );
    }
    if (result.best !== null && !result.newBest) {
      nodes.push(element('p', 'screen-best', `Bästa poäng: ${result.best}`));
    }
    this.body.replaceChildren(...nodes);
    this.root.hidden = false;
  }

  hide(): void {
    this.root.hidden = true;
  }
}
```

- [ ] **Steg 8: Typkontrollera**

Kör: `npm run typecheck`
Förväntat: ingen utskrift.

- [ ] **Steg 9: Commit**

```bash
git add src/ui/storage.ts src/ui/screens.css src/ui/menu.ts src/ui/result.ts tests/storage.test.ts
git commit -m "feat: startmeny, resultatskärm och sparat rekord"
```

---

### Uppgift 21: Ljud

Ljuden är korta tonföljder som skapas i kod med Web Audio, så inga ljudfiler behövs. Tabellen `MELODIES` har en post per händelsetyp. Lägger du till en ny händelse i `GameEvent` klagar TypeScript tills den har fått ett ljud.

Webbläsare tillåter ljud först efter att användaren har klickat. Därför anropas `unlock()` från Spela-knappen.

**Filer:**
- Skapa: `src/audio/sfx.ts`

- [ ] **Steg 1: Skapa `src/audio/sfx.ts`**

```ts
import type { GameEvent } from '../sim/game';

type Wave = OscillatorType;

/** En ton: frekvens (Hz), start (s efter nu), längd (s). */
type Note = [frequency: number, start: number, duration: number];

const MELODIES: Record<GameEvent['type'], { wave: Wave; notes: Note[] }> = {
  started: { wave: 'square', notes: [[1800, 0, 0.12], [1800, 0.18, 0.3]] },
  taskDone: { wave: 'triangle', notes: [[660, 0, 0.08], [990, 0.08, 0.14]] },
  slipped: { wave: 'sawtooth', notes: [[500, 0, 0.1], [350, 0.1, 0.1], [200, 0.2, 0.2]] },
  caught: { wave: 'square', notes: [[220, 0, 0.15], [180, 0.18, 0.25]] },
  parentKnock: { wave: 'square', notes: [[120, 0, 0.07], [120, 0.16, 0.07], [120, 0.32, 0.07]] },
  coldWater: { wave: 'sine', notes: [[1400, 0, 0.06], [1700, 0.07, 0.06], [1400, 0.14, 0.06], [1700, 0.21, 0.06]] },
  sockFound: { wave: 'triangle', notes: [[523, 0, 0.1], [659, 0.1, 0.1], [784, 0.2, 0.2]] },
  searchedEmpty: { wave: 'triangle', notes: [[300, 0, 0.12], [250, 0.12, 0.18]] },
  won: { wave: 'triangle', notes: [[523, 0, 0.12], [659, 0.12, 0.12], [784, 0.24, 0.12], [1047, 0.36, 0.4]] },
  lost: { wave: 'sawtooth', notes: [[400, 0, 0.2], [300, 0.2, 0.2], [200, 0.4, 0.5]] },
};

const VOLUME = 0.12;

/** Enkla ljudeffekter som skapas i kod med Web Audio. Inga ljudfiler behövs. */
export class Sfx {
  enabled = true;
  private context: AudioContext | null = null;

  /** Webbläsare tillåter ljud först efter ett klick. Anropa från en klickhanterare. */
  unlock(): void {
    if (this.context === null) {
      try {
        this.context = new AudioContext();
      } catch {
        this.context = null;
      }
    }
    void this.context?.resume();
  }

  play(events: readonly GameEvent[]): void {
    const context = this.context;
    if (!this.enabled || context === null) return;
    for (const event of events) {
      const melody = MELODIES[event.type];
      for (const [frequency, start, duration] of melody.notes) {
        const begin = context.currentTime + start;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = melody.wave;
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(VOLUME, begin);
        gain.gain.exponentialRampToValueAtTime(0.001, begin + duration);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(begin);
        oscillator.stop(begin + duration + 0.02);
      }
    }
  }
}
```

- [ ] **Steg 2: Typkontrollera**

Kör: `npm run typecheck`
Förväntat: ingen utskrift.

- [ ] **Steg 3: Commit**

```bash
git add src/audio/sfx.ts
git commit -m "feat: ljudeffekter med Web Audio"
```

---

### Uppgift 22: Touchstyrning

En virtuell spak till vänster och en knapp till höger. Spaken ger en styrka mellan 0 och 1: dras den mindre än 60 % går figuren försiktigt, precis som med Shift på tangentbordet.

`setPointerCapture` gör att spaken fortsätter följa fingret även om det glider utanför spaken.

**Filer:**
- Skapa: `src/input/touch.ts`, `src/input/touch.css`

- [ ] **Steg 1: Skapa `src/input/touch.css`**

```css
.touch {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.touch[hidden] {
  display: none;
}

.touch-stick,
.touch-action {
  position: absolute;
  bottom: 28px;
  border-radius: 50%;
  pointer-events: auto;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.touch-stick {
  left: 28px;
  width: 130px;
  height: 130px;
  background: rgba(15, 23, 42, 0.35);
  border: 3px solid rgba(255, 255, 255, 0.6);
}

.touch-knob {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 56px;
  height: 56px;
  margin: -28px 0 0 -28px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.85);
}

.touch-action {
  right: 28px;
  width: 104px;
  height: 104px;
  border: 3px solid rgba(255, 255, 255, 0.8);
  background: rgba(245, 158, 11, 0.85);
  color: #1f2937;
  font: 700 18px/1 system-ui, sans-serif;
}

.touch-action.is-down {
  background: rgba(217, 119, 6, 0.95);
}
```

- [ ] **Steg 2: Skapa `src/input/touch.ts`**

```ts
import type { InputState } from '../sim/types';
import './touch.css';

/** Så långt (i pixlar) spaken kan dras från mitten. */
const STICK_RADIUS = 50;

export function isTouchDevice(): boolean {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

/** Virtuell joystick (vänster) och handlingsknapp (höger) för pekskärm. */
export class TouchControls {
  private readonly root: HTMLElement;
  private moveX = 0;
  private moveZ = 0;
  private action = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'touch';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="touch-stick"><div class="touch-knob"></div></div>
      <button class="touch-action" type="button">GÖR</button>
    `;
    parent.appendChild(this.root);

    const stick = this.root.querySelector<HTMLElement>('.touch-stick')!;
    const knob = this.root.querySelector<HTMLElement>('.touch-knob')!;
    const button = this.root.querySelector<HTMLElement>('.touch-action')!;

    const moveStick = (event: PointerEvent): void => {
      const rect = stick.getBoundingClientRect();
      let dx = event.clientX - (rect.left + rect.width / 2);
      let dy = event.clientY - (rect.top + rect.height / 2);
      const length = Math.hypot(dx, dy);
      if (length > STICK_RADIUS) {
        dx = (dx / length) * STICK_RADIUS;
        dy = (dy / length) * STICK_RADIUS;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.moveX = dx / STICK_RADIUS;
      this.moveZ = dy / STICK_RADIUS;
    };
    const releaseStick = (): void => {
      knob.style.transform = '';
      this.moveX = 0;
      this.moveZ = 0;
    };

    stick.addEventListener('pointerdown', (event) => {
      stick.setPointerCapture(event.pointerId);
      moveStick(event);
    });
    stick.addEventListener('pointermove', (event) => {
      if (stick.hasPointerCapture(event.pointerId)) moveStick(event);
    });
    stick.addEventListener('pointerup', releaseStick);
    stick.addEventListener('pointercancel', releaseStick);

    const setAction = (down: boolean): void => {
      this.action = down;
      button.classList.toggle('is-down', down);
    };
    button.addEventListener('pointerdown', (event) => {
      button.setPointerCapture(event.pointerId);
      setAction(true);
    });
    button.addEventListener('pointerup', () => setAction(false));
    button.addEventListener('pointercancel', () => setAction(false));
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  show(visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) {
      this.moveX = 0;
      this.moveZ = 0;
      this.action = false;
    }
  }

  read(): InputState {
    return { moveX: this.moveX, moveZ: this.moveZ, action: this.action };
  }
}
```

- [ ] **Steg 3: Typkontrollera**

Kör: `npm run typecheck`
Förväntat: ingen utskrift.

- [ ] **Steg 4: Commit**

```bash
git add src/input/touch.ts src/input/touch.css
git commit -m "feat: touchstyrning med virtuell spak och knapp"
```

---

### Uppgift 23: Koppla ihop allt och röktesta

Nu ersätts den tillfälliga startfilen med den riktiga. Efter den här uppgiften är spelet spelbart från meny till resultatskärm.

**Filer:**
- Ändra: `src/main.ts` (ersätt hela filen)
- Skapa: `playwright.config.ts`, `e2e/smoke.spec.ts`

- [ ] **Steg 1: Skriv röktestet `e2e/smoke.spec.ts`**

```ts
import { expect, test } from '@playwright/test';

test('spelet laddar, startar och figuren går att styra', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/?seed=1');
  await expect(page.getByRole('heading', { name: 'Skynda dig!' })).toBeVisible();

  await page.getByRole('button', { name: 'Spela' }).click();
  await expect(page.locator('.hud-timer')).toBeVisible();
  await expect(page.locator('.hud-list li.is-next')).toHaveText('Ta av utrustningen');

  const xBefore = await page.evaluate(() => (window as any).__game.state.player.pos.x);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(600);
  await page.keyboard.up('KeyD');
  const xAfter = await page.evaluate(() => (window as any).__game.state.player.pos.x);
  expect(xAfter).toBeGreaterThan(xBefore + 0.5);

  expect(errors).toEqual([]);
});

test('en uppgift går att utföra med mellanslag', async ({ page }) => {
  await page.goto('/?seed=1');
  await page.getByRole('button', { name: 'Spela' }).click();

  await expect(page.locator('.hud-prompt')).toBeVisible();
  await page.keyboard.down('Space');
  await expect(page.locator('.hud-list li').first()).toHaveClass(/is-done/, { timeout: 8000 });
  await page.keyboard.up('Space');
  await expect(page.locator('.hud-list li.is-next')).toHaveText('Packa trunken');
});
```

- [ ] **Steg 2: Skapa `playwright.config.ts`**

Flaggorna `--use-angle=swiftshader` och `--enable-unsafe-swiftshader` gör att Chromium ritar WebGL med processorn, så att testet fungerar på maskiner utan grafikkort.

```ts
import { defineConfig } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 720 },
    // Programvaru-WebGL så att testet fungerar utan grafikkort.
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
```

- [ ] **Steg 3: Kör röktestet och se det falla**

Kommandot bygger spelet och startar en egen förhandsvisning på port 4173. Ingen annan förhandsvisning får köra på den porten samtidigt.

Kör: `npm run e2e`
Förväntat: FAIL i båda testerna. Rubriken "Skynda dig!" hittas inte, eftersom den tillfälliga startfilen inte har någon meny.

- [ ] **Steg 4: Ersätt hela `src/main.ts` med den riktiga startfilen**

```ts
import { Sfx } from './audio/sfx';
import { combineInputs } from './input/input';
import { Keyboard } from './input/keyboard';
import { isTouchDevice, TouchControls } from './input/touch';
import { createScene, hasWebGL } from './render/scene';
import { GameView } from './render/view';
import { findAction, Game } from './sim/game';
import { computeScore } from './sim/scoring';
import { REQUIRED_TASKS } from './sim/tasks';
import './ui/base.css';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';
import { ResultScreen } from './ui/result';
import { loadBest, safeLocalStorage, saveBest } from './ui/storage';

declare global {
  interface Window {
    /** Åtkomst till spelet för felsökning och röktestet. */
    __game?: Game;
  }
}

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;

/** Fröet från adressen (?seed=123) eller ett slumpat. */
function pickSeed(): number {
  const raw = new URLSearchParams(window.location.search).get('seed');
  const fromUrl = raw === null || raw.trim() === '' ? NaN : Number(raw);
  return Number.isFinite(fromUrl) ? fromUrl : Math.floor(Math.random() * 2 ** 31);
}

function boot(): void {
  const context = createScene(canvas);
  const game = new Game();
  window.__game = game;

  const view = new GameView(context.scene);
  const keyboard = new Keyboard(window);
  const touch = isTouchDevice() ? new TouchControls(ui) : null;
  const hud = new Hud(ui, touch !== null);
  const sfx = new Sfx();
  const store = safeLocalStorage();

  const startRound = (): void => {
    sfx.unlock();
    game.start(pickSeed());
    view.reset(game.state);
    menu.hide();
    result.hide();
    hud.show(true);
    touch?.show(true);
    sfx.play(game.state.events);
  };

  const endRound = (): void => {
    const score = computeScore(game.stats());
    const newBest = saveBest(store, score.points);
    hud.show(false);
    touch?.show(false);
    result.show({
      won: game.state.phase === 'won',
      score,
      best: loadBest(store),
      newBest,
      tasksDone: REQUIRED_TASKS.filter((task) => game.state.tasks[task]).length,
      tasksTotal: REQUIRED_TASKS.length,
    });
  };

  const menu = new Menu(ui, {
    touch: touch !== null,
    onStart: startRound,
    onToggleSound: (enabled) => {
      sfx.enabled = enabled;
    },
  });
  const result = new ResultScreen(ui, startRound);
  menu.show(loadBest(store));
  view.reset(game.state);

  let last = performance.now();
  const frame = (now: number): void => {
    // Webbläsaren pausar bildrutorna när fliken är dold. Game.update begränsar
    // dessutom dt, så klockan hoppar aldrig fram när man kommer tillbaka.
    const dt = (now - last) / 1000;
    last = now;
    const seconds = now / 1000;

    if (game.state.phase === 'playing') {
      const keys = keyboard.read();
      game.update(dt, touch ? combineInputs(keys, touch.read()) : keys);
      sfx.play(game.state.events);
      hud.update(game.state, findAction(game.state), seconds);
      if (game.state.events.some((event) => event.type === 'won' || event.type === 'lost')) {
        endRound();
      }
    }

    view.sync(game.state, seconds);
    context.render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

if (hasWebGL()) {
  boot();
} else {
  const message = document.createElement('div');
  message.className = 'fatal';
  message.textContent =
    'Din webbläsare kan tyvärr inte visa 3D-grafik (WebGL saknas). Prova en annan webbläsare.';
  ui.appendChild(message);
}
```

- [ ] **Steg 5: Kör röktestet och se det gå igenom**

Kör: `npm run e2e`
Förväntat: `2 passed`.

- [ ] **Steg 6: Kör allt**

Kör:
```bash
npm test
npm run typecheck
```
Förväntat: `Test Files  16 passed (16)` och `Tests  120 passed (120)`. `typecheck` skriver ingenting.

- [ ] **Steg 7: Ta skärmbilder och granska dem**

Kör hela blocket som ett kommando:
```bash
npm run build
node node_modules/vite/bin/vite.js preview --port 4173 --strictPort > /dev/null 2>&1 &
PREVIEW_PID=$!
sleep 2
npm run screenshot
kill $PREVIEW_PID
```
Förväntat: fyra rader, `screenshots/1-start.png` till `screenshots/4-mobil.png`.

Granska bilderna:
- `1-start.png`: startmenyn med rubriken "Skynda dig!", styrningstips och knappen "Spela" över ett nedtonat rum.
- `2-spel.png`: klockan `1:30` överst, checklistan uppe till vänster med "Ta av utrustningen" markerad, en gul pil över spelarens plats och rutan "Ta av utrustningen – Håll in MELLANSLAG" längst ner.
- `3-hinder.png`: en förälder i lila i dörröppningen, en gul ljuskon över golvet, spelaren i grått underställ i duschdelen (utanför konen), "Duscha" markerad i checklistan.
- `4-mobil.png`: på en smal skärm ligger checklistan under klockan och hela rummet syns.

- [ ] **Steg 8: Spela en runda själv**

Kör `npm run dev`, öppna adressen som visas och spela en hel runda. Kontrollera att du kan vinna, att resultatskärmen visar stjärnor och poäng, och att "Spela igen" startar en ny runda med andra pölar.

- [ ] **Steg 9: Commit**

```bash
git add src/main.ts playwright.config.ts e2e/smoke.spec.ts
git commit -m "feat: koppla ihop spel, vy, gränssnitt och ljud samt röktest"
```

**Milstolpe 3 är klar:** spelet är spelbart från start till mål på dator och pekskärm.

---

# Milstolpe 4: Finslip

### Uppgift 24: Dokumentation och publicering

**Filer:**
- Skapa: `README.md`, `.github/workflows/deploy.yml`

- [ ] **Steg 1: Skapa `README.md`**

````markdown
# Skynda dig!

Ett 3D-spel för webbläsaren. Hockeyträningen är slut och bilen går om 90 sekunder:
byt om, duscha och hinn ut ur omklädningsrummet i tid, trots fulla duschar,
försvunna strumpor, föräldrar i dörren, pratglada lagkamrater och halt golv.

## Kom igång

```bash
npm install
npm run dev
```

Öppna adressen som visas (vanligtvis http://localhost:5173).

## Styrning

| Handling | Tangentbord | Pekskärm |
|---|---|---|
| Springa | WASD eller piltangenter | Spaken till vänster |
| Gå försiktigt | Håll Shift | Dra spaken lite grann |
| Göra saker | Håll mellanslag eller E | Håll knappen till höger |

Lägg till `?seed=123` i adressen för att spela samma runda igen.

## Kommandon

| Kommando | Vad det gör |
|---|---|
| `npm run dev` | Startar spelet lokalt med automatisk omladdning |
| `npm test` | Kör enhetstesterna för spellogiken |
| `npm run typecheck` | Kontrollerar typerna |
| `npm run build` | Bygger spelet till mappen `dist` |
| `npm run e2e` | Bygger och kör röktestet i en riktig webbläsare |
| `npm run screenshot` | Tar skärmbilder till mappen `screenshots` (kräver att `npm run preview -- --port 4173` körs samtidigt) |

## Så är koden uppdelad

- `src/sim/` – spellogiken. Ren TypeScript utan 3D, täckt av enhetstester.
- `src/render/` – 3D-vyn i Three.js. Läser bara simuleringens tillstånd.
- `src/input/` – tangentbord och pekskärm.
- `src/ui/` – meny, klocka, checklista och resultatskärm i HTML och CSS.
- `src/audio/` – ljudeffekter som skapas i kod.
- `src/config.ts` – alla tider, poäng och gränser. Ändra här för att balansera spelet.

Designen beskrivs i `docs/superpowers/specs/2026-12-12-skynda-dig-design.md`.
````

- [ ] **Steg 2: Skapa `.github/workflows/deploy.yml`**

Arbetsflödet kör enhetstesterna, bygger spelet och publicerar mappen `dist` på GitHub Pages varje gång något hamnar på `main`. `base: './'` i `vite.config.ts` gör att spelet fungerar i undermappen som Pages använder.

```yaml
name: Publicera på GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm test
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

- [ ] **Steg 3: Commit**

```bash
git add README.md .github/workflows/deploy.yml
git commit -m "docs: README och publicering på GitHub Pages"
```

- [ ] **Steg 4: Be repots ägare slå på GitHub Pages**

Det här kan bara ägaren göra, och det behövs en gång: **Settings → Pages → Build and deployment → Source: GitHub Actions**. För ett privat repo kräver GitHub Pages ett betalt GitHub-konto. Arbetsflödet är inte provkört (det går bara att köra på GitHub). Om ett steg faller på grund av en föråldrad version av en `actions/…`-åtgärd, höj versionsnumret till det som GitHub föreslår i felmeddelandet.

---

### Uppgift 25: Speltest och balansering

Tiderna i `src/config.ts` är rimliga utgångsvärden, framräknade ur en skriptad runda (en runda utan hinder tar ungefär 30 sekunder). Hur spelet *känns* går bara att avgöra genom att spela.

- [ ] **Steg 1: Spela fem rundor med fasta frön**

Kör `npm run dev` och spela `?seed=1` till `?seed=5`. Anteckna för varje runda: vann du, sekunder kvar, antal halkningar, antal gånger föräldern eller lagkamraten fångade dig.

- [ ] **Steg 2: Jämför med målen**

| Mål | Om det inte stämmer |
|---|---|
| En van spelare vinner med 15–35 sekunder kvar | Mer än 35 kvar i snitt: sänk `roundSeconds` med 10. Mindre än 15: höj med 10. |
| Minst ett hinder märks i varje runda | Höj `parent.visits` eller `chatty.visits` till 3. Kontrollera då att `latest − earliest ≥ minGap × (visits − 1)`, annars kastar `scheduleTimes` ett fel. |
| Man får ibland vänta på en dusch, men sällan mer än 10 sekunder | Vänta för länge: sänk `showers.npcTakeRate` eller `npcTimeMax`. Aldrig vänta: höj `showers.initialTimeMin`. |
| Strumpan går att hitta på första försöket om man tittar noga | Gör strumpan större i `createSock` i `src/render/props.ts`. |
| Det går att fly från lagkamraten men det kräver att man reagerar | Justera `chatty.speedFactor` (högre = svårare). |

- [ ] **Steg 3: Låt en 12-åring prova om det går**

Titta på utan att förklara. Notera var hen kör fast eller inte förstår vad som ska göras. Förstår hen inte ett hinder är det texten i tipset (`guideHint` i `src/sim/guide.ts`) eller i menyn (`src/ui/menu.ts`) som ska ändras, inte reglerna.

- [ ] **Steg 4: Kör testerna efter varje ändring i `config.ts`**

Kör: `npm test`

De flesta tester läser värdena från `CONFIG` och klarar ändringar. Tre saker är hårdkodade i testerna och måste ändras för hand om du rör dem:
- `tests/scoring.test.ts` räknar med 10 poäng per sekund, bonusar på 100 och stjärngränserna 15 och 30.
- `tests/game.test.ts` ("en lugn runda går att vinna") kräver mer än 40 sekunder kvar. Sänker du `roundSeconds` under 75 måste den gränsen sänkas.
- `tests/chatty.test.ts` och `tests/parent.test.ts` räknar med två besök per runda.

- [ ] **Steg 5: Commit (om något ändrades)**

```bash
git add src/config.ts tests
git commit -m "chore: balansering efter speltest"
```

---

## Spec-täckning

| Avsnitt i specen | Uppgift |
|---|---|
| 3. Barnvänlig framställning | 17 (klädslar), 16 (stängda duschbås), 18 (spelaren visas inte i båset) |
| 4.1–4.2 Uppgifter, handduken | 7, 14 |
| 4.3 Vinst och förlust | 14, 20 (resultatskärm) |
| 4.4 Poäng, sparat rekord | 8, 20 |
| 5. Frö via `?seed=` | 3, 23 |
| 5.1 Fulla duschar | 9, 14 |
| 5.2 Försvunna strumpor | 10, 14, 17 (strumptån) |
| 5.3 Förälder i dörren | 11, 14, 18 (kon och utropstecken) |
| 5.4 Pratglad lagkamrat | 12, 14 |
| 5.5 Halt golv | 13, 14 |
| 6. Styrning | 15 (tangentbord), 22 (touch) |
| 7. Värld och utseende, ljud | 16, 17, 18, 21 |
| 8. Felhantering (WebGL, localStorage, dt) | 23, 20, 14 |
| 9. Testning | 2–15, 19, 20 (enhet), 23 (röktest, skärmbilder), 25 (speltest) |
