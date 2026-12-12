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
