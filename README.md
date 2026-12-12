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
| Göra saker | Håll mellanslag eller E | Håll knappen GÖR till höger |
| Spela ett moment | Håll mellanslag och tryck WASD eller piltangenter | Håll GÖR och för spaken |

På en dator med pekskärm fungerar båda sätten samtidigt.

### Momenten

Grundregeln: **håll in GÖR-knappen (mellanslag) och använd riktningarna.** Så länge knappen
hålls in och ett moment pågår står figuren still, och riktningarna går till momentet i stället
för till att gå. Släpper man knappen avbryts momentet, framsteget nollställs och man kan
springa igen, till exempel för att gömma sig när det knackar. Man kan aldrig misslyckas helt:
fel kostar bara tid. Rutan nederst på skärmen visar vad man ska trycka.

| Uppgift | Moment | Så gör man |
|---|---|---|
| Ta av utrustningen | Kränga | Tryck vänster och höger omväxlande, 12 tryck. |
| Packa trunken | Pricka | Tryck nedåt när markören är i det gröna fältet. Tre träffar. |
| Duscha | Lagom varmt | Håll temperaturen i det gröna fältet med vänster och höger i sammanlagt 6 sekunder. Blir vattnet kallt hoppar den till den kalla änden. |
| Torka dig | Gnugga | Tryck upp och ned omväxlande: 8 tryck med handduk, 20 utan. |
| Klä på dig | Rätt ordning | Tryck pilarna i ordning, tre rader med tre pilar: byxor, tröja, skor. Fel pil: raden börjar om. |
| Hämta handduken, leta strumpa, ta väska och klubba | – | Håll bara in knappen i 1 sekund. |

Att hålla en riktning nedtryckt räknas som ett tryck, inte flera. Alla tal ligger i
`src/config.ts` under `minigames`.

Det som sägs i spelet visas som pratbubblor ovanför den som pratar.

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
| `npm run e2e` | Bygger och kör röktestet i en riktig webbläsare, ungefär fyra minuter (se nedan) |
| `npm run screenshot` | Tar skärmbilder till mappen `screenshots` (se nedan) |

### Röktestet

`npm run e2e` bygger spelet själv, startar en förhandsvisning på port 4173 och stänger den efteråt.
Porten måste vara ledig: körs redan något där avbryts testet med ett felmeddelande, så att det
aldrig råkar testa ett gammalt bygge.

I två av testerna spelar en bot en hel runda, en gång med tangentbordet och en gång med två
fingrar på pekskärmen. Det är samma bot som i enhetstesterna (`tests/bot-player.ts`), byggd
för webbläsaren av `e2e/bot.ts`.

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
  `game.ts` knyter ihop allt. Momentens regler är rena funktioner i `minigames.ts`, och
  `direction.ts` gör om inmatningen till riktningar och tryck.
- `src/render/` – 3D-vyn i Three.js. Läser bara simuleringens tillstånd.
- `src/input/` – tangentbord och pekskärm.
- `src/ui/` – meny, klocka, checklista och resultatskärm i HTML och CSS. `minigame.ts` ritar
  momentrutan (pilar och mätare) och `bubbles.ts` pratbubblorna som följer figurerna.
- `src/audio/` – ljudeffekter som skapas i kod.
- `src/config.ts` – alla tider, poäng och gränser. Ändra här för att balansera spelet.

Figurerna byggs i kod av rundade delar som hänger i leder (`src/render/rig.ts`). Poser
(`poses.ts`), klädsel (`outfits.ts`) och valet av aktivitet (`activity.ts`) är rena funktioner
som testas utan webbläsare. Figurerna är alltid påklädda: testerna i `tests/clothing.ts`
granskar det som faktiskt ritas, också bildruta för bildruta genom hela botspelade rundor.

Designen beskrivs i `docs/superpowers/specs/`: grunden i `2026-12-12-skynda-dig-design.md`,
figurerna i `2026-12-12-rundare-figurer-design.md` och momenten och pratbubblorna i
`2026-12-12-minispel-och-pratbubblor-design.md`.
