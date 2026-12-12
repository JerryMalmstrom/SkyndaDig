# Skynda dig! – minispel per aktivitet och pratbubblor

Datum: 2026-12-12
Bygger på: `2026-12-12-skynda-dig-design.md` och `2026-12-12-rundare-figurer-design.md`.

## 1. Mål

Spelet ska kännas mindre mekaniskt. I dag är varje aktivitet "spring dit och håll in
knappen". Fem av aktiviteterna får i stället var sitt korta moment med egen inmatning.
Repliker visas som pratbubblor vid den som pratar, i stället för i en ruta nederst.

Barnanpassningen (grundspecen avsnitt 3, rundare figurer avsnitt 2) gäller oförändrad.
Inget i det här arbetet ändrar hur figurerna ritas eller kläs.

### Utanför omfånget

- Nya hinder, uppgifter, banor eller ljud utöver korta ljud för rätt och fel i momenten.
- Poängsystemet. Poäng räknas som förut.

## 2. Grundregel för alla moment

**Håll in GÖR-knappen (mellanslag) och använd riktningarna.** Så länge knappen hålls in
och ett moment pågår står figuren still, och riktningarna (WASD, piltangenter eller
spaken) går till momentet i stället för till att gå. Släpper man knappen avbryts momentet
och man kan springa igen. När ett moment blir klart står figuren kvar tills riktningen eller
knappen har släppts, så att det sista trycket inte får den att springa i väg. Det är samma regel som i dag ("håll in, släpp för att avbryta"),
så den som vill gömma sig när det knackar släpper bara knappen.

- Framsteget nollställs när momentet avbryts, som i dag.
- Blir man påkommen av föräldern eller pratkvarnen avbryts momentet, som i dag.
- Man kan aldrig misslyckas helt. Fel kostar bara tid.
- En riktning räknas som ett tryck när den går från "ingen eller annan riktning" till
  den riktningen. Att hålla en riktning nedtryckt ger alltså ett tryck, inte flera.
  Spakens läge räknas som en riktning när utslaget är minst hälften, åt den axel som
  är störst.

## 3. Momenten

| Aktivitet | Moment | Regler |
|---|---|---|
| Ta av utrustningen | **Kränga** | Tryck vänster och höger omväxlande. Bara ett tryck åt andra hållet än det förra räknas. 12 tryck. Delarna åker av i samma ordning som i dag: hjälm vid 25 %, axelskydd vid 50 %, handskar vid 70 %, resten vid 100 %. |
| Packa trunken | **Pricka** | En markör sveper fram och tillbaka över en mätare (ett svep tar 0,8 s). Tryck nedåt när markören är i det gröna fältet (30 % av mätaren, mitt på). Tre träffar, högst en per passage genom fältet: efter en träff räknas nästa tryck först när markören har lämnat fältet. En miss ger 0,4 s då inget tryck räknas. |
| Duscha | **Lagom varmt** | Temperaturen visas på en mätare och glider av sig själv åt ett håll som byts då och då. Vänster och höger (hållna) skjuter den tillbaka. Duschen går framåt bara medan temperaturen är i det gröna fältet (mittersta 40 %). 6 s i fältet krävs. Kallvattnet (hindret) blir ett hopp till mätarens kalla ände i stället för en paus. |
| Torka sig | **Gnugga** | Tryck upp och ned omväxlande. 8 tryck med handduk, 20 utan. |
| Klä på sig | **Rätt ordning** | Tre rader med tre pilar var: byxor, tröja, skor. Tryck radens pilar i ordning. Fel pil: raden börjar om. Pilarna slumpas per runda ur rundans frö. Byxorna kommer på när rad 1 är klar, tröjan (och då handduken av) när rad 2 är klar, skorna när rad 3 är klar. |
| Hämta handduken, leta strumpa, ta väska och klubba | Håll in | Som i dag: håll in knappen 1 s. |

Duschens glidning är inte slumpad per bildruta: den bestäms av båsets egen slumpgenerator
vid bestämda tidpunkter, så att samma frö ger samma runda oavsett bildfrekvens.

### Balans

En van spelare ska klara varje moment på ungefär den tid aktiviteten tar i dag (ta av 4 s,
packa 2 s, duscha 8 s, torka 2/6 s, klä på 4 s). Alla tal ovan ligger i `src/config.ts`.
Rundans längd (90 s) ändras inte. Testboten, som spelar momenten i mänsklig takt (högst
fem tryck per sekund, 0,15 s reaktionstid), ska fortfarande vinna minst 80 % av rundorna.

## 4. Det spelaren ser

### 4.1 Momentrutan

Handlingsrutan nederst (där förloppsringen sitter i dag) visar vad man ska göra:

- **Kränga och gnugga:** två pilar (◀ ▶ eller ▲ ▼) där den som ska tryckas härnäst är
  tänd, och förloppsringen.
- **Pricka:** en liggande mätare med grönt fält och en markör som rör sig, tre prickar som
  fylls i per träff, och texten "Tryck ▼ i det gröna".
- **Lagom varmt:** en liggande mätare från blått (kallt) till rött (varmt) med grönt fält
  i mitten och en markör, och förloppsringen.
- **Rätt ordning:** radens tre pilar, där de redan tryckta är ifyllda, och plaggets namn.
- **Håll in:** som i dag.

På touch styr spaken riktningarna. Rutan ligger ovanför kontrollerna som i dag och får
inte täcka dem (befintliga layouttester gäller).

Första gången varje moment dyker upp i en runda visas en rad med instruktionen i klartext,
t.ex. "Håll in GÖR och tryck ◀ ▶ omväxlande".

### 4.2 Animationerna

Figurens animationer följer momentens framsteg precis som de följer handlingens framsteg
i dag. Dessutom reagerar figuren på trycken: ett litet ryck per tryck i kränga och gnugga,
en nedåtrörelse per träff i pricka, och en huvudskakning vid fel pil.

### 4.3 Pratbubblor

- En replik visas som en bubbla ovanför den som säger den och följer figuren medan den
  syns (3 s). Bubblan har en liten spets nedåt mot figuren och hålls innanför skärmen.
- Föräldern och pratkvarnen säger sina repliker som i dag.
- Spelaren får egna korta bubblor: "Brr, kallt!" (kallt vatten), "Aj!" (halkar), texten
  för ett tomt gömställe, "Där är den!" (strumpan hittad), och "Hoppsan!" vid fel pil
  eller miss (högst en gång per moment).
- Tipsraden ("Alla duschar är upptagna …") ligger kvar nederst som i dag.
- Den gamla bubblan nederst tas bort.

## 5. Teknik

### 5.1 Simuleringen

```
src/sim/
  minigames.ts     momentens regler som rena funktioner: tillstånd + inmatning → nytt tillstånd
  direction.ts     riktning ur InputState, och tryck (kant) mellan två bildrutor
  game.ts          startar, uppdaterar och avbryter moment; låser rörelsen medan ett pågår
```

- `ActionState` får fältet `mini`: momentets tillstånd (typ, det som behövs för att rita
  rutan) eller `null` för håll in. `progress` och `duration` behålls, med `duration` 1 för
  moment, så att animationer och förloppsring fungerar som förut.
- `GameEvent` får `miniHit`, `miniMiss` och `miniStep` (ett tryck som räknades), för ljud,
  bubblor och ryck i animationen.
- `InputState` ändras inte. Riktningstrycken härleds i simuleringen ur två bildrutor i
  följd, så tangentbord och touch fungerar utan ändring.
- Rörelsen låses i `Game.update` innan `movePlayer`, när ett moment pågick förra bildrutan
  och knappen fortfarande hålls in.

### 5.2 Gränssnittet

```
src/ui/
  minigame.ts, minigame.css   momentrutan (ritar ActionState.mini)
  bubbles.ts, bubbles.css     pratbubblor som följer en punkt på skärmen
  hud.ts                      använder momentrutan; den gamla bubblan tas bort
src/render/scene.ts           toScreen(x, y, z): världspunkt → skärmpunkt, för bubblorna
src/main.ts                   matar bubblorna med händelser och figurernas lägen
```

### 5.3 Tester

- **Momenten** (`tests/minigames.test.ts`, `tests/direction.test.ts`): varje regel i
  avsnitt 3, inklusive att hållen riktning inte ger flera tryck, att fel kostar tid men
  aldrig låser, och att duschens glidning är densamma vid 30, 60 och 120 bilder per sekund.
- **Spelet** (`tests/game.test.ts`): moment startar, avbryts när knappen släpps eller
  spelaren blir påkommen, låser rörelsen, och ger rätt händelser.
- **Hela rundor** (`tests/bot.test.ts`, `tests/bot-player.ts`): boten spelar momenten i
  mänsklig takt och vinner minst 80 % vid tre bildfrekvenser. Befintliga tester som
  granskar klädseln bildruta för bildruta ska fortsätta gå igenom.
- **Gränssnitt** (`tests/minigame.test.ts`, `tests/bubbles.test.ts`): rena delar, t.ex.
  vilken pil som är tänd och var en bubbla hamnar när figuren står nära skärmkanten.
- **Webbläsare** (`e2e/smoke.spec.ts`): första uppgiften klaras med omväxlande vänster och
  höger medan mellanslag hålls in; att bara hålla in mellanslag räcker inte längre; en
  bubbla visas vid figuren; momentrutan täcker inte touchkontrollerna.

## 6. Arbetsordning

1. Riktningar och momentens regler i simuleringen, med tester.
2. Momenten inkopplade i `Game`, boten lär sig spela dem, balansen ställs in.
3. Momentrutan i gränssnittet och texterna i menyn.
4. Figurens reaktioner på trycken.
5. Pratbubblor.
6. Webbläsartester, README, genomgång i webbläsare.
