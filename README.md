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

På en dator med pekskärm fungerar båda sätten samtidigt.

## Adressparametrar

| Parameter | Vad den gör |
|---|---|
| `?seed=123` | Spelar en bestämd runda. Samma frö ger samma hinder. Rundans frö står längst ned på resultatskärmen ("Runda nr 123"), så att en runda går att spela om. |
| `?tid=60` | Rundans längd i hela sekunder (10–600) i stället för 90. Till för provspelning, balansering och snabba tester. Ogiltiga värden ger den vanliga längden. |
| `?grafik=enkel` | Enkel grafik utan skuggor och kantutjämning. För datorer där 3D-bilden är tom eller går långsamt. Om spelet märker att 3D-bilden är tom visar det själv en länk hit. |
| `?diagnos=1` | Visar en ruta med uppgifter om grafiken (webbläsare, grafikkort, vad som faktiskt ritades) och länkar till grafiklägena. Till för felsökning när rummet inte syns. Syns inte rummet i Firefox på Linux med Wayland, fast rapporten visar att det ritas, hjälper det att starta Firefox med `MOZ_ENABLE_WAYLAND=0`. |

Parametrarna går att kombinera: `?seed=123&tid=60`.

## Kommandon

| Kommando | Vad det gör |
|---|---|
| `npm run dev` | Startar spelet lokalt med automatisk omladdning |
| `npm test` | Kör enhetstesterna för spellogiken |
| `npm run typecheck` | Kontrollerar typerna |
| `npm run build` | Bygger spelet till mappen `dist` |
| `npm run e2e` | Bygger och kör röktestet i en riktig webbläsare (se nedan) |
| `npm run screenshot` | Tar skärmbilder till mappen `screenshots` (se nedan) |

### Röktestet

`npm run e2e` bygger spelet själv, startar en förhandsvisning på port 4173 och stänger den efteråt.
Porten måste vara ledig: körs redan något där avbryts testet med ett felmeddelande, så att det
aldrig råkar testa ett gammalt bygge.

På en ny dator behöver webbläsaren som testet använder hämtas en gång först:

```bash
npx playwright install chromium
```

### Skärmbilder

Skärmbildsskriptet bygger inte själv och startar ingen server. Bygg först och låt
förhandsvisningen vara igång i ett annat fönster medan skriptet körs:

```bash
npm run build
npm run preview -- --port 4173 --strictPort   # låt stå igång
npm run screenshot                            # i ett annat fönster
```

Stäng förhandsvisningen efteråt, annars är port 4173 upptagen nästa gång `npm run e2e` körs.

## Publicering

Spelet publiceras på GitHub Pages av arbetsflödet i `.github/workflows/deploy.yml` när något
läggs på grenen `main`. Det fungerar först när Pages är inställt i repot på GitHub, vilket görs
en gång: **Settings → Pages → Source: GitHub Actions**.

## Så är koden uppdelad

- `src/sim/` – spellogiken. Ren TypeScript utan 3D, täckt av enhetstester.
- `src/render/` – 3D-vyn i Three.js. Läser bara simuleringens tillstånd.
- `src/input/` – tangentbord och pekskärm.
- `src/ui/` – meny, klocka, checklista och resultatskärm i HTML och CSS.
- `src/audio/` – ljudeffekter som skapas i kod.
- `src/config.ts` – alla tider, poäng och gränser. Ändra här för att balansera spelet.

Figurerna byggs i kod av rundade delar som hänger i leder (`src/render/rig.ts`). Poser
(`poses.ts`), klädsel (`outfits.ts`) och valet av aktivitet (`activity.ts`) är rena funktioner
som testas utan webbläsare. Figurerna är alltid påklädda: testerna i `tests/clothing.ts`
granskar det som faktiskt ritas, också bildruta för bildruta genom hela botspelade rundor.

Designen beskrivs i `docs/superpowers/specs/2026-12-12-skynda-dig-design.md`.
