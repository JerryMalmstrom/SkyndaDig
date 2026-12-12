# Minispel per aktivitet och pratbubblor – implementationsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Mål:** Fem aktiviteter i "Skynda dig!" får var sitt korta moment med egen inmatning i stället för "håll in knappen", och repliker visas som pratbubblor vid den som pratar.

**Arkitektur:** Momentens regler är rena funktioner i `src/sim/minigames.ts` (tillstånd + inmatning → nytt tillstånd). `Game` startar, uppdaterar och avbryter dem och låser rörelsen medan ett pågår. Gränssnittet ritar `ActionState.mini` i en momentruta. Pratbubblor är HTML-element som följer en skärmpunkt som räknas fram ur kameran.

**Teknik:** TypeScript, Three.js 0.187, Vitest, Playwright. Inga nya beroenden.

**Spec:** `docs/superpowers/specs/2026-12-12-minispel-och-pratbubblor-design.md` – läs den först. Den bestämmer reglerna; den här planen bestämmer ordningen, gränssnitten mellan delarna och vilka tester som ska finnas.

**Om den här planen:** till skillnad från de tidigare planerna i repot innehåller den inte färdig kod att skriva av. Varje uppgift anger exakta filer, typer och signaturer, reglerna som ska gälla och testerna som ska finnas. Den som genomför uppgiften skriver koden testdrivet.

---

## Gäller alla uppgifter

- **Barnanpassning, hårt krav:** figurerna visas aldrig nakna och spelaren ritas inte i duschbåset. Testerna i `tests/clothing.ts`, `tests/characters.test.ts`, `tests/view.test.ts`, `tests/outfits.test.ts` och `tests/activity.test.ts` vaktar det. De ska gå igenom efter varje uppgift. Lätta aldrig på ett sådant test.
- **Testdrivet:** skriv testet, se det fallera, skriv koden, se det gå igenom. Redovisa i rapporten för vilka tester du faktiskt såg det röda läget.
- **Samma frö, samma runda:** ingen slump får dras per bildruta. Slump dras per händelse ur en egen generator (se `forkRng` i `src/sim/game.ts` och båsens generatorer i `src/sim/obstacles/showers.ts`).
- **Balansvärden** ligger i `src/config.ts`, inte i modulerna.
- Text som spelaren ser, kommentarer och testnamn skrivs på svenska med å/ä/ö. Följ stilen i filerna omkring.
- Kör `npm test` och `npm run typecheck` före varje commit. Båda ska vara rena.
- Commit-meddelanden på svenska, avslutade med en tom rad och raden
  `Claude-Session: https://claude.ai/code/session_01WY6wz363hsJEhcTLXP82KA`
- Ingen push, ingen pull request, inga installationer (aldrig `npx playwright install`).
- Server: `node node_modules/vite/bin/vite.js preview --port <port> --strictPort > /dev/null 2>&1 &` på en egen rad, `PID=$!` på nästa, utan `cd … &&` framför. Stoppa med `kill $PID` och kontrollera med `pgrep -af "vite.js"`. `npm run e2e` kräver att port 4173 är ledig och att ingen annan förhandsvisning körs från projektmappen.
- Avviker verkligheten från planen, eller går en regel i specen inte att uppfylla: stanna och rapportera.

## Gemensamma typer

Dessa typer är gränssnittet mellan uppgifterna. Namn och fält ska vara exakt så här.

```ts
// src/sim/direction.ts
export type Direction = 'left' | 'right' | 'up' | 'down';

/** Riktningen inmatningen pekar åt, eller null. Utslag på minst 0,5; störst axel vinner. */
export function directionOf(input: InputState): Direction | null;

/** Riktningen som just trycktes: `now` har en riktning som `before` inte hade. Annars null. */
export function pressedDirection(before: InputState, now: InputState): Direction | null;
```

`moveX` positivt är höger, `moveZ` positivt är nedåt (mot kameran), som i `src/input/keyboard.ts`.

```ts
// src/sim/minigames.ts
export type MiniKind = 'alternate' | 'timing' | 'balance' | 'sequence';

/** Kränga (vänster/höger) och gnugga (upp/ned). */
export interface AlternateMini {
  kind: 'alternate';
  axis: 'horizontal' | 'vertical';
  /** Antal tryck som har räknats och hur många som krävs. */
  count: number;
  needed: number;
  /** Riktningen som räknas härnäst. null före första trycket: då räknas båda. */
  next: Direction | null;
}

/** Pricka. */
export interface TimingMini {
  kind: 'timing';
  /** Markörens läge 0–1 och åt vilket håll den rör sig (1 eller −1). */
  marker: number;
  heading: 1 | -1;
  hits: number;
  needed: number;
  /** Sekunder kvar då inget tryck räknas efter en miss. */
  blocked: number;
  /**
   * Sant när ett tryck räknas. Blir falskt vid en träff och sant igen när markören har
   * lämnat fältet, så att en passage genom fältet ger högst en träff.
   */
  armed: boolean;
}

/** Lagom varmt. */
export interface BalanceMini {
  kind: 'balance';
  /** Temperaturen 0 (kallt) – 1 (varmt). Mitten är lagom. */
  level: number;
  /** Åt vilket håll temperaturen glider just nu, och sekunder tills hållet väljs om. */
  drift: 1 | -1;
  driftLeft: number;
  /** Sekunder i det gröna fältet hittills och hur många som krävs. */
  inZone: number;
  needed: number;
}

/** Rätt ordning. */
export interface SequenceMini {
  kind: 'sequence';
  /** Raderna i ordning: byxor, tröja, skor. */
  rows: readonly (readonly Direction[])[];
  row: number;
  /** Antal rätta tryck i den pågående raden. */
  index: number;
}

export type MiniState = AlternateMini | TimingMini | BalanceMini | SequenceMini;

export type MiniEvent = 'step' | 'hit' | 'miss';

/** Framsteget 0–1. 1 betyder klart. */
export function miniProgress(mini: MiniState): number;

/**
 * För momentet en bildruta framåt. Ändrar `mini` på plats.
 * @param pressed Riktningen som trycktes den här bildrutan, eller null.
 * @param held Riktningen som hålls in just nu, eller null.
 * @param rng Momentets egen slumpgenerator (bara `balance` använder den).
 * @returns Det som hände, för ljud, bubblor och animation.
 */
export function updateMini(
  mini: MiniState,
  dt: number,
  pressed: Direction | null,
  held: Direction | null,
  rng: Rng,
): MiniEvent[];

export function createAlternate(axis: 'horizontal' | 'vertical', needed: number): AlternateMini;
export function createTiming(): TimingMini;
export function createBalance(rng: Rng): BalanceMini;
export function createSequence(rng: Rng): SequenceMini;

/** Kallt vatten: temperaturen hoppar till den kalla änden. */
export function chill(mini: BalanceMini): void;
```

```ts
// src/sim/game.ts – tillägg
export interface ActionState {
  key: string | null;
  label: string;
  progress: number;
  duration: number;
  /** Momentet som pågår, eller null för "håll in". */
  mini: MiniState | null;
}

export type GameEvent =
  | /* … de som finns … */
  | { type: 'miniStep' }
  | { type: 'miniHit' }
  | { type: 'miniMiss' };
```

För moment gäller `duration === 1` och `progress === miniProgress(mini)`, så att allt som i dag läser `progress / duration` fungerar oförändrat.

```ts
// src/config.ts – tillägg
minigames: {
  undressPresses: 12,
  dryPressesWithTowel: 8,
  dryPressesWithoutTowel: 20,
  timing: { sweepSeconds: 0.8, zoneWidth: 0.3, hits: 3, missBlock: 0.4 },
  balance: { zoneWidth: 0.4, seconds: 6, driftSpeed: 0.28, steerSpeed: 0.6, driftMin: 0.6, driftMax: 1.6 },
  sequence: { rows: 3, length: 3 },
},
```

`CONFIG.tasks.undress`, `packTrunk`, `shower`, `dryWithTowel`, `dryWithoutTowel` och `dress` används inte längre för längden och tas bort när inget läser dem. `towel` och `grabBag` (håll in) och `sock.searchSeconds` är kvar.

---

## Uppgift 1: Riktningar och momentens regler

Rena moduler i simuleringen. Ingenting annat i spelet ändras.

**Filer:**
- Skapa: `src/sim/direction.ts`, `src/sim/minigames.ts`
- Ändra: `src/config.ts` (lägg till `minigames`, se ovan; ta inte bort något än)
- Test: `tests/direction.test.ts`, `tests/minigames.test.ts`

**Regler** (spec avsnitt 2 och 3), utöver typerna ovan:

- `directionOf`: ingen riktning om både `|moveX|` och `|moveZ|` är under 0,5 (Shift + pil ger precis 0,5 och ska räknas). Annars den axel som har störst belopp; vid exakt lika vinner den vågräta.
- `alternate`: ett tryck räknas om det ligger på rätt axel och är `next` (eller om `next` är null). Efter ett räknat tryck blir `next` motsatt riktning. Tryck på fel axel eller samma håll igen räknas inte och ger ingen händelse. Varje räknat tryck ger `step`.
- `timing`: markören rör sig `1 / sweepSeconds` per sekund och vänder i ändarna utan att tappa tid (överskjutande sträcka följer med). Tryck `down`: om `blocked > 0` händer inget; ligger markören i fältet `0.5 ± zoneWidth / 2` blir det `hit` och `hits` ökar; annars `miss` och `blocked = missBlock`. Efter en träff är momentet inte laddat (`armed` falskt) förrän markören har lämnat fältet: ett tryck dessförinnan ger varken händelse eller miss, så en passage genom fältet ger högst en träff. Andra riktningar gör ingenting. Markören fortsätter röra sig även när momentet är klart eller blockerat.
- `balance`: `level` ändras med `drift * driftSpeed * dt` och, om `held` är `left` eller `right`, med `∓/± steerSpeed * dt` (vänster kallare, höger varmare). `level` hålls inom 0–1. `driftLeft` räknas ned; när den når noll dras ett nytt håll (lika chans) och en ny tid i `[driftMin, driftMax)` ur `rng`, och överskjutande tid följer med så att förloppet inte beror på steglängden. `inZone` ökar med `dt` medan `level` ligger i `0.5 ± zoneWidth / 2`. Momentet börjar med `level` 0,5. Ger inga händelser.
- `sequence`: tryck som är radens nästa pil ger `step` och ökar `index`; när raden är klar ökar `row`, `index` nollställs och det blir dessutom `hit`. Fel pil ger `miss` och `index = 0`. `createSequence` drar `rows × length` pilar ur `rng`; två likadana pilar i rad inom en rad är inte tillåtet (då skulle ett hållet tryck inte räcka, men två tryck åt samma håll kräver att man släpper emellan, vilket är svårt att förstå för spelaren).
- `miniProgress`: `count / needed`, `hits / needed`, `inZone / needed` respektive `(row + index / length) / rows`, högst 1.
- Ett moment som är klart (`miniProgress === 1`) ändras inte av fler tryck och ger inga händelser.

**Tester som ska finnas** (minst; ett test per punkt, med tydliga svenska namn):

`tests/direction.test.ts`
- [ ] inget utslag och svagt utslag (0,5) ger ingen riktning
- [ ] varje riktning känns igen, och diagonalt väljs den starkaste axeln
- [ ] ett tryck är en ny riktning: neutral → vänster, och vänster → höger utan neutral emellan
- [ ] en hållen riktning ger inget nytt tryck; att släppa ger inget tryck

`tests/minigames.test.ts`
- [ ] alternate: omväxlande tryck räknas, samma håll två gånger räknas en gång, fel axel räknas inte
- [ ] alternate: första trycket får vara åt vilket håll som helst på axeln
- [ ] alternate: klart efter `needed` tryck, fler tryck ändrar inget
- [ ] timing: markören går 0 → 1 → 0 på två svep och hamnar på samma ställe oavsett steglängd (1/30, 1/60, 1/120 under 5 s)
- [ ] timing: tryck i fältet ger träff, utanför ger miss och blockering, tryck under blockeringen ignoreras
- [ ] timing: tre träffar gör momentet klart
- [ ] balance: utan styrning glider temperaturen ut ur fältet; med rätt styrning hålls den kvar
- [ ] balance: tiden i fältet räknas bara där, och momentet blir klart efter `seconds`
- [ ] balance: samma frö och samma styrning ger samma förlopp vid 1/30, 1/60 och 1/120 (jämför `level` och `inZone` var 0,5 s med tolerans 0,02)
- [ ] balance: `chill` flyttar temperaturen till den kalla änden, och `level` lämnar aldrig 0–1
- [ ] sequence: rätt pilar i ordning klarar raden, fel pil börjar om raden men inte tidigare rader
- [ ] sequence: samma frö ger samma rader, olika frön (prova 20) ger inte alla samma, och ingen rad har två likadana pilar i följd
- [ ] miniProgress går från 0 till 1 och minskar aldrig utom vid fel pil i sequence
- [ ] ett klart moment ger inga fler händelser

- [ ] **Commit:** `feat: momentens regler och riktningstryck som rena funktioner`

---

## Uppgift 2: Momenten i spelet, boten och balansen

**Filer:**
- Ändra: `src/sim/game.ts`, `src/sim/tasks.ts`, `src/sim/obstacles/showers.ts`, `src/config.ts`
- Ändra: `src/render/outfits.ts` (`DRESS_STEPS`), `src/render/activity.ts` om något där läser längder
- Ändra: `tests/bot-player.ts`, `tests/bot.test.ts`, `tests/game.test.ts`, `tests/showers.test.ts`, `tests/outfits.test.ts`, `tests/activity.test.ts`, `tests/view.test.ts` och andra tester som sätter `state.action` för hand (lägg till `mini: null`) eller som klarar uppgifter genom att bara hålla in knappen
- Ändra: `e2e/smoke.spec.ts` endast så mycket att befintliga tester går igenom med de nya reglerna (nya e2e-tester kommer i uppgift 6)

**Regler:**

- Vilket moment en uppgift har: `undress` → `createAlternate('horizontal', undressPresses)`; `packTrunk` → `createTiming()`; `shower` → `createBalance(båsets rng)`; `dry` → `createAlternate('vertical', dryPressesWith/WithoutTowel)`; `dress` → `createSequence(rng)`; `towel`, `grabBag` och sökning → inget moment (`mini: null`, håll in som i dag). Lägg valet i en ren funktion, t.ex. `miniFor(task, state)` i `src/sim/game.ts` eller `minigames.ts`.
- `dress`-raderna ska vara desamma om momentet avbryts och börjas om under samma runda, och bero bara på rundans frö. Dra dem en gång när rundan byggs (egen generator via `forkRng`) och spara dem i `GameState`.
- `Game.update` kommer ihåg föregående bildrutas inmatning (nollställs i `start`) och räknar fram `pressedDirection` och `directionOf`.
- Rörelselås: om ett moment pågick efter förra bildrutan (`action.mini !== null`) och `input.action` är sant, skickas inmatningen till `movePlayer` med `moveX = moveZ = 0`. Annars rör sig spelaren som förut. Spelaren kan alltså inte glida ur räckhåll medan hen spelar ett moment. Låset ligger kvar efter att momentet har tagit slut, tills riktningen har släppts (inmatningen har varit utan riktning en bildruta) eller knappen har släppts: annars skulle sista tryckets riktning flytta figuren i samma stund som momentet blir klart.
- I `updateAction`: när målet har ett moment anropas `updateMini`, händelserna läggs i `state.events` som `miniStep`/`miniHit`/`miniMiss`, `progress = miniProgress(mini)`, `duration = 1`, och uppgiften blir klar när framsteget är 1. Håll in-uppgifter fungerar exakt som i dag.
- Duschen: kallvattnet pausar inte längre. När `tickColdWater` (eller dess ersättare) säger att det kalla vattnet kommer anropas `chill` och händelsen `coldWater` läggs till, en gång per runda som förut. Ta bort pauslogiken (`coldLeft`, `coldPause`) om inget annat behöver den, och uppdatera `src/render/view.ts` som i dag läser `state.showers.coldLeft` för att skaka båset: låt det i stället skaka i 1 s efter `coldWater`-händelsen, eller så länge temperaturen ligger i mätarens kallaste femtedel – välj det enklaste och testa det.
- Avbrott (knappen släpps, målet byts, bedövning, rundan tar slut) kastar momentet som i dag kastar framsteget.
- `DRESS_STEPS` i `src/render/outfits.ts` ändras till `{ trousers: 1 / 3, hoodie: 2 / 3, shoes: 1 }` så att plaggen kommer på när respektive rad är klar. Poserna i `src/render/poses.ts` (nyckelbilderna i `DRESS`) flyttas så att byxrörelsen ligger före 1/3, tröjan mellan 1/3 och 2/3 och skorna efter 2/3, och hoppandet på ett ben gäller under första tredjedelen. Kraven i `tests/poses.test.ts` ska fortsätta gälla.

**Boten** (`tests/bot-player.ts`): `botInput(state)` ska spela momenten som en människa, utan att fuska med tillståndet:

- Boten får läsa `state.action.mini` (det spelaren ser i momentrutan) och `state.elapsed`.
- Högst fem tryck per sekund: ett tryck varar minst 0,1 s och följs av minst 0,1 s neutralt läge. Gör boten till ett objekt eller en fabrik med eget minne (senaste tryck, tidpunkt) i stället för en ren funktion; `playRound` skapar en ny bot per runda.
- `timing`: trycker ned när markören är i fältet, med 0,15 s reaktionstid räknat från att den såg markören gå in i fältet (den får alltså missa ibland).
- `balance`: styr mot mitten när temperaturen är utanför mittersta 20 %, med 0,15 s fördröjning.
- `sequence`: trycker radens nästa pil.
- Knappen hålls in hela momentet.

**Balans:** kör boten över minst 100 frön vid dt 1/60 och redovisa i rapporten: andel vunna, median och sämsta tid kvar, och medeltid per moment. Mål: boten vinner minst 95 % och har i median minst 25 s kvar. Når den inte dit: justera talen i `CONFIG.minigames` (inte botens skicklighet, inte rundans längd) och redovisa vad du ändrade och varför. Uppdatera specens avsnitt 3 om något tal ändras.

**Tester som ska finnas** (utöver att alla befintliga går igenom efter anpassning):

`tests/game.test.ts`
- [ ] varje uppgift får rätt moment, och håll in-uppgifterna har `mini: null`
- [ ] att bara hålla in knappen klarar inte `undress` (framsteget står på 0 efter 10 s)
- [ ] omväxlande vänster/höger med knappen inne klarar `undress`, med `miniStep` per räknat tryck och `taskDone` på slutet
- [ ] spelaren står still under ett moment även om riktningar trycks, och kan gå igen när knappen släpps
- [ ] släppt knapp avbryter momentet och framsteget börjar om; bedövning likaså
- [ ] klä på sig-raderna är desamma efter ett avbrott och för samma frö, och olika för olika frön
- [ ] kallt vatten flyttar temperaturen till den kalla änden och ger `coldWater` en gång
- [ ] duschen går inte framåt medan temperaturen är utanför fältet
- [ ] håll in-uppgifterna (`towel`, `grabBag`, sökning) fungerar som förut och låser inte rörelsen
- [ ] två spel med samma frö och samma inmatningsskript (inklusive ett moment) är lika vid dt 1/60 och 1/120

`tests/bot.test.ts`
- [ ] befintliga krav (25 frön × tre bildfrekvenser, minst 80 % vunna, inga hängda rundor) med den nya boten
- [ ] boten trycker aldrig oftare än fem gånger per sekund (mät på inmatningen den ger)

- [ ] **Commit(s):** `feat: aktiviteterna spelas som moment i stället för att hålla in knappen` (dela gärna upp: spelet, boten, balansen)

---

## Uppgift 3: Momentrutan

**Filer:**
- Skapa: `src/ui/minigame.ts`, `src/ui/minigame.css`
- Ändra: `src/ui/hud.ts`, `src/ui/hud.css`, `src/ui/menu.ts` (hjälptexterna)
- Test: `tests/minigame.test.ts`, `tests/hud.test.ts`

**Vad som ska byggas** (spec 4.1):

- En ren funktion `describeMini(mini: MiniState | null, touch: boolean)` som ger det rutan ska visa som data: typ, instruktionstext, vilka pilar som visas och vilken som är tänd, markörens läge och fältets gränser, antal träffar, radens pilar och hur många som är tryckta, plaggets namn. Den testas i node.
- En klass som ritar den datan i handlingsrutan. Mätare och pilar är vanliga HTML-element stylade med CSS; markören flyttas med `transform`. Inga bilder, inga emoji (de ritas olika på olika datorer): pilarna ritas med CSS-trianglar eller tecknen ◀ ▶ ▲ ▼ efter att du har kontrollerat i en skärmbild att de syns.
- Instruktionerna: kränga "Håll in GÖR och tryck ◀ ▶ omväxlande" (på tangentbord "Håll in MELLANSLAG …"), gnugga "… tryck ▲ ▼ omväxlande", pricka "… tryck ▼ i det gröna", lagom varmt "… håll värmen i det gröna med ◀ ▶", rätt ordning "… tryck pilarna i ordning". Första gången varje typ av moment dyker upp under en runda visas instruktionen i större text i 2,5 s; därefter i liten text.
- Menyns hjälptext uppdateras: raden om mellanslag blir "Håll in **mellanslag** och följ pilarna för att göra saker" (motsvarande för touch).
- Rutan får inte täcka spaken eller GÖR-knappen på smala skärmar. De befintliga e2e-testerna för layout på 390×844, 320×568, 667×375 och 568×320 ska gå igenom; kör dem.

**Tester som ska finnas:**

- [ ] `describeMini(null)` ger håll in-läget
- [ ] alternate: rätt pilpar för axeln, och den tända pilen är `next` (båda tända före första trycket)
- [ ] timing: markörens läge och fältets gränser kommer ur tillståndet och config; antal ifyllda prickar = träffar
- [ ] balance: markören följer `level`
- [ ] sequence: radens pilar, antal ifyllda = `index`, och plaggets namn per rad (byxor, tröja, skor)
- [ ] instruktionen nämner MELLANSLAG på tangentbord och GÖR på touch

**Kontroll i webbläsare:** bygg, starta förhandsvisning på port 4181, ta skärmbilder av varje moments ruta på 1280×720 och 390×844 (touch) och titta på dem. Ställ upp lägena via `window.__game.state.action` (sätt `state.phase = 'menu'` för att frysa). Redovisa vad du såg i varje bild.

- [ ] **Commit:** `feat: momentruta som visar vad man ska trycka`

---

## Uppgift 4: Figuren reagerar på trycken

**Filer:**
- Ändra: `src/render/activity.ts`, `src/render/poses.ts`, `src/render/view.ts`
- Test: `tests/activity.test.ts`, `tests/poses.test.ts`, `tests/view.test.ts`

**Vad som ska byggas** (spec 4.2):

- Vyn håller reda på tiden sedan senaste `miniStep`, `miniHit` och `miniMiss` (som den i dag gör för reaktionerna efter en genomsökning) och skickar den till `playerFrame`.
- `playerFrame` lägger en kort rörelse (0,2 s, mjukt in och ut) ovanpå aktivitetens pose: ett ryck i bål och armar per `miniStep`, en nedåtrörelse per `miniHit` i pricka, en huvudskakning vid `miniMiss`. Rörelsen läggs på som ett tillägg till posen, inte som en ny pose, och går genom `towelSafe` som allt annat.
- I duschen syns inte spelaren. Där visas inget.

**Tester som ska finnas:**

- [ ] ett `miniStep` ger en pose som skiljer sig från posen utan, och skillnaden är borta efter 0,25 s
- [ ] en miss ger huvudskakning (`headYaw` avviker) som klingar av
- [ ] tilläggen håller ledvinklarna inom gränserna i `tests/poses.test.ts`
- [ ] barnanpassningen: befintliga tester i `tests/characters.test.ts`, `tests/view.test.ts` och `tests/activity.test.ts` går igenom, och testet som spelar hela rundor bildruta för bildruta gör det med de nya momenten och tilläggen

- [ ] **Commit:** `feat: figuren rycker till för varje tryck i momenten`

---

## Uppgift 5: Pratbubblor

**Filer:**
- Skapa: `src/ui/bubbles.ts`, `src/ui/bubbles.css`
- Ändra: `src/ui/hud.ts`, `src/ui/hud.css` (ta bort den gamla bubblan), `src/render/scene.ts`, `src/main.ts`
- Test: `tests/bubbles.test.ts`, `tests/hud.test.ts`, `tests/scene.test.ts`

**Vad som ska byggas** (spec 4.3):

- `SceneContext.toScreen(x, y, z): { x: number; y: number; visible: boolean }` – världspunkt till CSS-bildpunkter i fönstret; `visible` är falskt bakom kameran. Den rena delen (kamera + fönsterstorlek → punkt) ska gå att testa i node, som `placeCamera` i `tests/scene.test.ts`.
- En ren funktion som placerar en bubbla: given figurens skärmpunkt, bubblans storlek och fönstrets storlek ger den bubblans läge så att den ligger ovanför figuren, helt innanför fönstret (8 px marginal), och var spetsen ska sitta så att den fortfarande pekar på figuren.
- En ren funktion `lineFor(event, state)` som ger `{ speaker: 'player' | 'parent' | 'chatty'; text: string } | null`: förälderns och pratkvarnens repliker ur `caught`; spelarens "Brr, kallt!" (`coldWater`), "Aj!" (`slipped`), det tomma gömställets rad (`searchedEmpty`), "Där är den!" (`sockFound`), "Hoppsan!" (`miniMiss`).
- En klass `Bubbles` som visar högst en bubbla per talare i 3 s, flyttar den varje bildruta till talarens skärmpunkt, och tar bort den när tiden är ute eller rundan slutar. "Hoppsan!" visas högst en gång per moment (nollställs när handlingens nyckel byts). Texten sätts med `textContent`.
- `main.ts` ger bubblorna händelserna och talarnas lägen varje bildruta: spelaren `state.player.pos`, pratkvarnen `state.chatty.pos`, föräldern `PARENT_POS`; höjden över golvet 1,9 m för barn och 2,3 m för föräldern. Är spelaren i ett bås fästs hens bubbla vid båsets station i stället.
- Den gamla bubblan i `hud.ts` (`bubbleFor`, `.hud-bubble`) och dess CSS och tester tas bort. Tipsraden är kvar.
- Bubblorna ligger i `#ui` och ska inte fånga klick (`pointer-events: none`).

**Tester som ska finnas:**

- [ ] `toScreen`: kamerans mål hamnar mitt i fönstret; en punkt till höger i rummet hamnar till höger; fönstrets storlek skalar resultatet
- [ ] placering: bubblan ligger ovanför punkten och centrerad när det finns plats
- [ ] placering: nära vänster, höger och övre kant flyttas bubblan in, och spetsen pekar fortfarande på figuren (inom bubblans bredd)
- [ ] `lineFor`: varje händelse i listan ovan ger rätt talare och text; övriga händelser ger null
- [ ] "Hoppsan!" visas en gång per moment, inte en gång per miss
- [ ] `tests/hud.test.ts` uppdaterat: inga tester av den borttagna bubblan, tipsraden testas som förut

**Kontroll i webbläsare:** skärmbilder (port 4182) av en bubbla över föräldern, över pratkvarnen i ett hörn av rummet, och över spelaren, på 1280×720 och 390×844. Titta på dem: läsbar text, spetsen pekar rätt, inget utanför skärmen, täcker inte klockan helt.

- [ ] **Commit:** `feat: repliker som pratbubblor vid den som pratar`

---

## Uppgift 6: Webbläsartester, README och genomgång

**Filer:**
- Ändra: `e2e/smoke.spec.ts`, `README.md`, `docs/superpowers/specs/2026-12-12-skynda-dig-design.md` (avsnitten om styrning och uppgifter)

**Tester som ska finnas i `e2e/smoke.spec.ts`:**

- [ ] att bara hålla in mellanslag i 3 s ger inget framsteg på första uppgiften
- [ ] mellanslag hållet + omväxlande vänster/höger klarar första uppgiften, och figuren har inte flyttat sig
- [ ] momentrutan visar två pilar under kränga, och den tända byter sida efter ett tryck
- [ ] en pratbubbla syns när spelaren halkar eller blir påkommen (ställ upp läget via `window.__game.state`), och den ligger innanför fönstret
- [ ] på 390×844 med touch: momentrutan täcker varken spaken eller GÖR-knappen under kränga och under pricka
- [ ] en hel runda går att vinna i webbläsaren: en bot i sidan (som i `tests/bot-player.ts`, men med riktiga tangenthändelser) spelar frö 1 med `?tid=120` och vinner; inga fel i konsolen. Ge testet 150 s tidsgräns.

**README:** uppdatera avsnittet "Styrning" med grundregeln och en tabell över momenten.

**Genomgång:** spela en runda själv via tangenthändelser i Playwright eller titta på botens runda, ta skärmbilder av varje moment mitt i, och titta på dem. Kör sedan allt: `npm test && npm run typecheck && npm run build && npm run e2e`.

- [ ] **Commit:** `test: webbläsartester för moment och pratbubblor, README uppdaterad`

---

## Kvar för en människa

- Provspela med en 12-åring: är momenten roliga, begripliga och lagom svåra? Talen i `CONFIG.minigames` är gissningar som bara är prövade mot en bot.
- Riktig telefon: spak + GÖR-knapp samtidigt med två tummar.
