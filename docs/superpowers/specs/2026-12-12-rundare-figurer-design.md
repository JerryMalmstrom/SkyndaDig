# Skynda dig! – rundare figurer, fler detaljer och animerade aktiviteter

Datum: 2026-12-12
Bygger på: `2026-12-12-skynda-dig-design.md` (gäller fortfarande där inget annat sägs här).

## 1. Mål

Spelet ska se mindre blockigt ut. Figurerna får rundade former och leder, rummet får fler
detaljer, och varje aktivitet (byta om, packa, duscha, torka sig, klä på sig, leta strumpa,
ta väskan) får en egen animation som följer hur långt spelaren har kommit.

Ingen spellogik ändras. Simuleringen (`src/sim/`), balansen, styrningen och gränssnittet är
orörda. Allt arbete sker i `src/render/` och dess tester.

### Utanför omfånget

- Färdiga 3D-modeller, texturer och andra filer som laddas ned. Allt byggs i kod.
- Nya hinder, uppgifter eller ljud.
- Skelettanimation med viktade nät (skinning). Figurerna är ledade stela delar.

## 2. Hårt krav: barnanpassning

Kravet från grundspecen (avsnitt 3) gäller oförändrat och går före allt annat här:

- Figurerna är tecknade seriefigurer och visas aldrig nakna.
- Figuren är alltid i ett av fyra klädlägen: utrustning, underställ, handduk från bröstet
  till knäna, eller kläder. Det gäller också mitt i en ombytesanimation.
- Spelaren ritas inte alls medan hen står i duschbåset. Duschanimationen visar bara båset
  utifrån: stängd dörr, ånga, vattenstänk ovanför väggen.

För att kravet ska gå att testa automatiskt delas figurens delar in i två zoner:

- **Kärnan**: bål, höfter och lår (benens övre halva). Kärnan har aldrig hudfärg, i något
  klädläge eller någon animationsbild. I handduksläget är kärnan handduksvit och ligger
  dessutom innanför handdukens form.
- **Övrigt**: huvud, hals, armar, händer, underben och fötter. De får ha hudfärg.

Ombyten sker i steg där varje mellanläge är fullt påklätt (se 4.2).

## 3. Figurerna

### 3.1 Kropp och leder

Figuren byggs av rundade delar (kapslar, klot, avrundade lådor) som hänger i leder:

```
rot (flyttas och vrids av spelet)
└─ kropp (poser: luta, ligga, sitta, huka)
   ├─ höfter
   │  ├─ vänster/höger lår ─ knä ─ underben ─ fot
   ├─ bål
   │  ├─ hals ─ huvud (ögon, mun, hår eller hjälm)
   │  └─ vänster/höger överarm ─ armbåge ─ underarm ─ hand
   └─ handduk (kjolform från bröstet till knäna, bara i handduksläget)
```

Lederna som animeras: höft (2), knä (2), axel (2), armbåge (2), hals, bålens lutning och
kroppens läge. Proportioner och totalhöjd är ungefär som i dag (barn ca 1,6 m i spelets
mått, vuxen 1,25 gånger större), så att kamera, pil, pratbubblor och kollisioner stämmer.

### 3.2 Ansikte och hår

Två ögon, en liten mun och en frisyr. Varje figur har egen hårfärg som i dag. Föräldern
får jacka med krage och pratkvarnen en keps, så att de skiljer sig från lagkamraterna.

### 3.3 Klädlägen

| Läge | Kärna | Övrigt |
|---|---|---|
| Utrustning | matchtröja, hockeybyxor | hjälm, axelskydd, handskar, benskydd, ärmar och strumpor i lagfärg |
| Underställ | grå tröja och långkalsong | grå ärmar och ben, bara fötter och händer |
| Handduk | handduksvit, innanför handduken | bara armar, underben och fötter |
| Kläder | huvtröja, jeans | huvtröjans ärmar, jeansben, skor |

Handduken är en lätt utsvängd kjolform som räcker från bröstet till knäna. I handduk tar
figuren korta steg, som i dag, så att låren håller sig innanför den.

## 4. Animationer

### 4.1 Rörelse

- **Stå**: lätt andning (bålen rör sig några millimeter), armarna hänger.
- **Gå och springa**: ben och armar svänger i motfas, knän och armbågar böjs, kroppen
  guppar. Springa har längre steg och framåtlutning. Vilken av dem som visas avgörs av
  simuleringens `running`.
- **Halka**: som i dag, tippar bakåt på 0,2 s, ligger, reser sig de sista 0,2 s. Armarna
  flaxar till i fallet.
- **Sitta** (lagkamraterna på bänkarna): sitter med böjda knän och gungar lite, en av dem
  knyter skorna. Aldrig i handduk.
- **Prata**: föräldern och pratkvarnen gestikulerar med ena armen medan de pratar. Den som
  blir påkommen står med hängande axlar.

### 4.2 Aktiviteter

Animationen styrs av vilken handling som pågår och dess framsteg 0–1. Släpper spelaren
knappen går figuren tillbaka till att stå, och animationen börjar om nästa gång (precis som
framsteget i simuleringen).

| Aktivitet | Klädläge under tiden | Animation |
|---|---|---|
| Ta av utrustningen | utrustning → underställ | Lyfter av hjälmen (borta vid 25 %), axelskydd (50 %), handskar (70 %), tröja och byxor byts till underställ (100 %). Varje del som tas av försvinner; det som finns under är underställ. |
| Packa trunken | underställ | Trunkens lock öppnas, figuren böjer sig och lägger ned saker i takt, locket slår igen vid 100 %. |
| Hämta handduken | underställ | Sträcker sig ned i väskan, en hoprullad handduk syns i handen och slängs över axeln. Den ligger kvar på axeln tills duschen. |
| Duscha | syns inte | Båsets draperi är fördraget, ånga och vattenstänk ovanför väggen. Vid kallt vatten skakar båset till och stänket blir blått. |
| Torka sig | handduk, eller underställ utan handduk | Med handduk: gnuggar håret med en liten handduk. Utan: skakar på sig och hoppar på stället. |
| Klä på sig | handduk/underställ → kläder | Byxor på (benen blir jeans vid 40 %), tröja över huvudet (kärnan och armarna blir huvtröja vid 80 %; först då försvinner handduken), skor på (100 %). Hoppar på ett ben i byxsteget. |
| Leta strumpa | det spelaren har på sig | Hukar och rotar med händerna. Tomt: rycker på axlarna. Hittad: håller upp strumpan. |
| Ta väska och klubba | kläder | Väskan slängs över axeln och klubban hamnar i handen. Båda följer med figuren ut. |

I klä på sig-animationen är ordningen vald så att kravet i avsnitt 2 håller: handduken
försvinner i samma bildruta som kärnan får huvtröjans färg, aldrig före.

### 4.3 Rekvisita som rör sig

- Trunkens lock (öppnas/stängs).
- Duschbåsens draperier (fördragna när båset är upptaget, annars dragna åt sidan) och vattenstänk.
- Handduken på axeln, strumpan i handen, väskan och klubban som bärs.

## 5. Rummet

- Bänkar med sits av ribbor med mjuka kanter.
- Krokar på väggen ovanför bänkarna med hängande jackor och ett par hjälmar.
- Duschdelen: kakelmönster på golv och vägg (rutnät av tunna fogar), duschmunstycken,
  golvbrunn.
- En väggklocka vars visare går ett varv på en runda (ren dekoration, HUD:en gäller).
- Skor intill norra bänken. Inget av detta får stå där en uppgift utförs eller skymma
  gömställenas föremål.

Rummets mått, kollisioner, gömställen och kameran ändras inte.

## 6. Teknik

### 6.1 Filer

```
src/render/
  shapes.ts        rundade grundformer och delade material
  rig.ts           figurens delar och leder; applicerar en pose
  poses.ts         rena funktioner: tid och framsteg → pose (ledvinklar)
  outfits.ts       rena funktioner: klädläge och ombytessteg → färg och synlighet per del
  activity.ts      ren funktion: GameState → vilken aktivitet figuren visar och framsteg
  characters.ts    sätter ihop rig, klädsel och pose till en figur (ersätter dagens)
  props.ts         trunk med lock, väska, handduk, strumpa m.m. (utökas)
  room.ts          rum med detaljer, draperier och stänk (utökas)
  view.ts          synkar simulering → figurer och rekvisita (anpassas)
```

`poses.ts`, `outfits.ts` och `activity.ts` är rena funktioner utan Three.js-objekt, så de
går att testa utan webbläsare. En pose är ett objekt med ledvinklar och kroppens läge.
`rig.ts` är det enda stället som vrider på lederna.

### 6.2 Gränssnitt mot resten

- `activity.ts` läser `state.action` (nyckel och framsteg), `state.player` och
  `state.tasks`. Simuleringen ändras inte; behövs en uppgift som i dag inte går att läsa ut
  ur tillståndet (t.ex. att ett gömställe just visade sig tomt) tas den från
  `state.events`.
- `GameView` behåller sitt gränssnitt (`reset`, `sync`), så `main.ts` ändras inte.
- Enkel grafik (`?grafik=enkel`) gäller som förut: inga skuggor, ingen kantutjämning.
  Formerna har måttligt antal trianglar (riktvärde: under 60 000 trianglar för hela scenen)
  så att spelet går bra på en vanlig mobil.

### 6.3 Tester

- **Barnanpassning** (`tests/clothing.ts`, `tests/characters.test.ts`, `tests/view.test.ts`):
  byggs om för de nya delarna och utökas. För varje klädläge, varje rörelse (stå, gå,
  springa, halka, sitta), varje aktivitet och ett tätt urval av tidpunkter och framsteg:
  kärnan är aldrig hudfärgad; i handduksläget ligger kärnan innanför handduken; spelaren
  ritas inte i något bås. Testerna utgår från det som ritas (synliga delar, färg, läge),
  och varje test verifieras med en mutation som ska fälla det.
- **Poser**: ledvinklarna håller sig inom rimliga gränser (knän och armbågar böjs åt rätt
  håll), gång är periodisk, och varje aktivitet börjar och slutar nära stående så att
  övergångarna inte hackar.
- **Klädsteg**: stegen kommer i den ordning tabellen i 4.2 anger, och varje mellanläge är
  fullt påklätt.
- **Aktivitet**: rätt aktivitet och framsteg för varje handling i simuleringen.
- **Hela rundor**: testboten spelar hela rundor med riktiga hinder, och varje bildruta
  granskas: klädseln, och att spelaren inte ritas i något bås. Antalet trianglar i scenen
  ligger under riktvärdet.
- **Röktest**: befintliga webbläsartester ska gå igenom oförändrade.
- **Skärmbilder**: varje klädläge, varje aktivitet vid tre framsteg, och rummet i tre
  fönsterformat granskas för hand innan arbetet räknas som klart.

## 7. Arbetsordning

1. Grundformer, rig och poser för stå, gå, springa, halka och sitta. Klädlägen med
   barnanpassningstesterna. Spelet ser rundare ut men beter sig som förut.
2. Aktiviteternas animationer och klädsteg, en i taget, med rekvisitan de behöver.
3. Rummets detaljer.
4. Genomgång i webbläsare (Chromium och Firefox), prestanda på mobilformat, README.
