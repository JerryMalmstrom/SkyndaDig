# Skynda dig! – designspec

Datum: 2026-12-12
Status: godkänd design, första versionen (v1)

## 1. Sammanfattning

"Skynda dig!" är ett 3D-spel för webbläsaren riktat till barn runt 12 år. Hockeyträningen är
slut och bilen hem går om 90 sekunder. Spelaren ska ta av utrustningen, duscha, klä på sig och
hinna ut ur omklädningsrummet innan tiden tar slut, medan fulla duschar, försvunna strumpor,
föräldrar och lagkamrater ställer till det.

Första versionen är en bana (ett omklädningsrum) med en runda på 90 sekunder där hindren
slumpas varje gång.

> **Ändring mot det första förslaget:** rundan var först tänkt att vara 180 sekunder. En
> testkörning av spellogiken visade att en runda utan hinder tar ungefär 30 sekunder, så
> med 180 sekunder hade alla fått tre stjärnor varje gång. Rundan är därför 90 sekunder.
> Värdet är en konstant (`roundSeconds` i `src/config.ts`) och går att ändra på en rad.

## 2. Mål och avgränsningar

**Mål för v1**

- En komplett spelbar runda: startmeny → spel → resultatskärm → spela igen.
- Fem hinder som slumpas så att varje runda känns olika.
- Fungerar i moderna webbläsare på dator (tangentbord) och surfplatta/mobil (touch).
- All text på svenska.
- Laddar snabbt: inga externa 3D-modeller eller ljudfiler.

**Inte med i v1**

- Flera banor, svårighetsnivåer eller upplåsningar.
- Flerspelarläge.
- Hindren tränargenomgång, slut på schampo och handduksfajt.
- Konton, topplistor på nätet eller annan serverdel.

## 3. Barnvänlig framställning

Detta är ett krav, inte en stilfråga:

- Figurerna är klossiga och tecknade (huvud, kropp, armar och ben av enkla lådor).
- Ingen nakenhet visas någonsin. Figuren har alltid ett av fyra utseenden:
  hockeyutrustning, underställ, handduk från bröstet till knäna, eller vardagskläder.
- Duschen är ett bås med stängd dörr. När någon duschar syns bara ånga ovanför båset, och
  spelarens figur visas inte alls medan hen står i båset.
- Föräldern och lagkamraterna är snälla och komiska, aldrig elaka eller hotfulla.
- Ingen våldsam eller förnedrande humor. Att halka är en kort, komisk animation.

## 4. Spelets gång

### 4.1 Uppgifter

Uppgifterna görs i ordning. En uppgift utförs genom att stå vid rätt plats och hålla in
handlingsknappen. Fem av uppgifterna är korta moment där man dessutom använder riktningarna
medan knappen hålls in; de övriga klaras genom att hålla in knappen tills förloppsringen är
full. Släpper man knappen nollställs förloppet.

> **Ändrat:** momenten och deras regler beskrivs i
> `2026-12-12-minispel-och-pratbubblor-design.md` (avsnitt 2 och 3), som gäller före det här
> avsnittet. Kolumnen "Så görs den" nedan är en sammanfattning.

Två saker är avsiktliga. En handling där man bara håller in fortsätter så länge man håller in
knappen och är inom räckhåll, även om man rör sig lite; under ett moment står figuren still.
Att bli påkommen av föräldern eller den pratglada lagkamraten avbryter pågående handling, och
den börjar om från början.

| # | Uppgift | Plats | Så görs den | Villkor |
|---|---|---|---|---|
| 1 | Ta av utrustningen | Egen plats på bänken | Moment: kränga (12 tryck vänster/höger) | – |
| 2 | Packa trunken | Egen trunk | Moment: pricka (3 träffar) | Uppgift 1 klar |
| 3 | Hämta handduken | Egen väska | Håll in 1 s | Frivillig, före duschen |
| 4 | Duscha | Ledigt duschbås | Moment: lagom varmt (6 s i det gröna) | Uppgift 2 klar |
| 5 | Torka sig | Egen plats | Moment: gnugga (8 tryck upp/ned med handduk, 20 utan) | Uppgift 4 klar |
| 6 | Klä på sig | Egen plats | Moment: rätt ordning (3 rader med 3 pilar) | Uppgift 5 klar, båda strumporna hittade |
| 7 | Ta väska och klubba | Egen plats | Håll in 1 s | Uppgift 6 klar |
| 8 | Springa ut | Dörren | direkt | Uppgift 7 klar |

En checklista i hörnet visar alla uppgifter och markerar nästa. Platsen för nästa uppgift
markeras med en studsande pil i 3D-världen. Pilen visas inte när spelaren måste lösa något
själv först (leta strumpa, vänta på ledig dusch); då visas ett kort tips i stället.

### 4.2 Handduken

Handduken är frivillig. Duschar man utan handduk krävs 20 tryck för att torka sig i stället
för 8, och man går miste om handduksbonusen. Det ger spelaren ett litet eget val och en
tydlig läxa andra rundan.

### 4.3 Vinst och förlust

- **Vinst:** spelaren når dörren med uppgift 7 klar innan tiden är slut.
- **Förlust:** tiden når noll. Resultatskärmen visar "Bilen åkte utan dig!" och hur många
  uppgifter man hann med.

### 4.4 Poäng

- 10 poäng per sekund kvar på klockan. Tiden avrundas uppåt, så poängen och stjärnorna
  räknas på samma tal som klockan visar.
- +100 om man torkade sig med handduk.
- +100 om man aldrig halkade.
- +100 om man aldrig fastnade hos föräldern.
- Stjärnor: 1 för att hinna ut, 2 vid minst 15 sekunder kvar, 3 vid minst 30 sekunder kvar.
- Bästa poäng sparas i webbläsarens `localStorage`.

Alla tider, poäng och gränser ligger som konstanter i en fil (`src/config.ts`) så att
balanseringen kan justeras utan att röra logiken.

## 5. Hinder

Alla hinder styrs av en slumpgenerator med frö (seed). Samma frö ger samma runda, vilket gör
hindren testbara. Fröet kan anges med `?seed=123` i adressen, annars slumpas det.
Rundans frö visas diskret på resultatskärmen ("Runda nr 123"), så att en runda går att spela om.
Rundans längd kan anges med `?tid=60` i adressen (hela sekunder, 10–600) för provspelning,
balansering och snabba tester; annars gäller längden i `src/config.ts`.
Det är avsiktligt att duschens slump inte beror på bildfrekvensen, så att samma frö ger
samma hinder på alla skärmar.

### 5.1 Fulla duschar

- Det finns tre duschbås.
- Vid start är två eller tre bås upptagna, vart och ett med 5–20 sekunder kvar.
- När ett bås blir ledigt står det ledigt i minst 3 sekunder. Därefter kan en lagkamrat ta
  det (slumpat, i snitt var 10:e sekund per ledigt bås) och duschar då i 8–15 sekunder.
- Ånga ovanför båset och en röd eller grön lampa på dörren visar om det är upptaget.
- Medan spelaren duschar kan vattnet bli kallt en gång per runda (40 % chans): temperaturen
  i momentet hoppar till den kalla änden och en pratbubbla vid båset visar "Brr, kallt!".

### 5.2 Försvunna strumpor

- En strumpa ligger i väskan och räknas som hittad från start. Den andra göms på ett av sex
  fasta gömställen som slumpas per runda (till exempel under en bänk, i en lagkamrats trunk,
  bakom soptunnan).
- En liten strumptå sticker fram vid rätt gömställe, så den uppmärksamma hittar den direkt.
- Varje gömställe går att genomsöka (1 s). Fel ställe ger en kort kommentar ("Bara en gammal
  tejprulle.").
- Strumpan kan letas upp när som helst under rundan, men "Klä på sig" går inte att starta
  förrän den är hittad.

### 5.3 Förälder i dörren

- Föräldern dyker upp i dörren två gånger per runda vid slumpade tidpunkter mellan sekund 10
  och 70, minst 25 sekunder isär.
- Först knackar det: ett utropstecken visas vid dörren i 2 sekunder.
- Föräldern står sedan kvar i 8 sekunder och ser en kon in i rummet (33° åt varje håll,
  9 meter). Duschdelen ligger bakom en skiljevägg och syns inte, och hörnen bredvid dörren
  ligger utanför konen. Den som står precis vid dörren syns alltid.
- Om spelaren syns fastnar hen i 3 sekunder medan föräldern säger något slumpat
  ("Har du druckit vatten?", "Glöm inte mössan!", "Får jag ta en bild?"). Därefter går
  föräldern.
- Föräldern blockerar dörren medan hen står där, så man kan inte springa ut just då.

### 5.4 Pratglad lagkamrat

- Två gånger per runda bestämmer sig en lagkamrat för att prata och går mot spelaren med
  70 % av spelarens fart.
- Når lagkamraten inom 1 meter fastnar spelaren i 3 sekunder ("Såg du mitt mål?!").
- Håller sig spelaren undan i 10 sekunder ger lagkamraten upp och går tillbaka till sin
  plats. Lagkamraten går aldrig in i duschdelen.

### 5.5 Halt golv

- Tre till fem vattenpölar slumpas ut framför skiljeväggen och i duschgången.
- Springer spelaren över en pöl i full fart halkar hen och ligger i 1,5 sekunder. Efter att
  ha rest sig kan man inte halka igen på 1 sekund, så att man hinner ur pölen.
- Går man försiktigt (halv fart) händer ingenting.

## 6. Styrning

| Handling | Tangentbord | Touch |
|---|---|---|
| Röra sig | WASD eller piltangenter | Virtuell joystick, vänster tumme |
| Gå försiktigt | Håll Shift | Dra joysticken mindre än 60 % |
| Utföra uppgift | Håll mellanslag eller E | Håll handlingsknappen (GÖR), höger tumme |
| Spela ett moment | Håll mellanslag eller E och tryck WASD eller piltangenter | Håll GÖR och för joysticken |

Medan handlingsknappen hålls in och ett moment pågår står figuren still, och riktningarna går
till momentet. Släpper man knappen avbryts momentet och man kan springa igen. Reglerna står i
`2026-12-12-minispel-och-pratbubblor-design.md`, avsnitt 2.

Touchkontrollerna visas bara på enheter med pekskärm.

### 6.1 Pratbubblor

Repliker visas som pratbubblor ovanför den som säger dem (spelaren, föräldern eller den
pratglada lagkamraten) och följer figuren i 3 sekunder. Se
`2026-12-12-minispel-och-pratbubblor-design.md`, avsnitt 4.3.

## 7. Värld och utseende

- Ett rektangulärt omklädningsrum, 14 × 10 meter, sett snett ovanifrån med fast kamera som
  alltid visar hela rummet, även på en mobil som hålls på höjden.
- Bänkar längs norra och södra väggen. Spelarens plats är markerad med egen färg.
- Duschdelen ligger längs östra kortsidan bakom en skiljevägg med en öppning.
- Dörren ut ligger mitt på västra väggen, mitt emot duschdelen.
- Tre lagkamrater sitter på bänkarna som dekoration. En fjärde är den pratglada, som rör sig.
- Allt byggs i kod av enkla former (lådor, cylindrar, sfärer) med klara färger och mjuka
  skuggor. Inga externa modeller eller texturer.
- Ljud skapas i kod med Web Audio: korta tonföljder för start, klar uppgift, halkning,
  knackning, hittad strumpa, vinst och förlust. Ljudet går att stänga av i menyn.

## 8. Teknik och arkitektur

**Verktyg:** Three.js, Vite, TypeScript, Vitest (enhetstester), Playwright (röktest).

**Grundprincip:** simulering och rendering är åtskilda. Simuleringen är ren TypeScript utan
Three.js och räknar i 2D på golvplanet. Renderingen läser simuleringens tillstånd varje bild
och flyttar 3D-objekten därefter. Det gör all spellogik enhetstestbar utan webbläsare.

```
src/
  main.ts            start och spelloop
  config.ts          alla balanseringskonstanter
  sim/               spellogik, ingen Three.js
    types.ts         gemensamma typer (Vec2, Rect, InputState)
    geometry.ts      avstånd och kollision mellan cirkel och rektangel
    rng.ts           slumpgenerator med frö
    schedule.ts      slumpar tidpunkter med minsta avstånd
    layout.ts        rummets mått, väggar, platser, gömställen
    player.ts        rörelse, kollision, fastnad/halkad
    tasks.ts         uppgiftslistan och dess regler
    scoring.ts       poäng och stjärnor
    game.ts          knyter ihop allt: update(dt, input), faser, händelser, moment
    minigames.ts     momentens regler som rena funktioner
    direction.ts     riktning och riktningstryck ur InputState
    guide.ts         var pilen ska peka och vilket tips som ska visas
    obstacles/
      showers.ts     fulla duschar
      sock.ts        försvunna strumpor
      parent.ts      förälder i dörren
      chatty.ts      pratglad lagkamrat
      puddles.ts     halt golv
  render/            Three.js, läser bara simuleringen
    scene.ts         renderare, kamera, ljus
    diagnostics.ts   upptäcker en tom 3D-bild och föreslår enkel grafik
    room.ts          golv, väggar, bänkar, duschbås, dörr
    characters.ts    figurer och deras fyra utseenden
    props.ts         trunk, väska, pölar, strumpa, pil, gömställenas föremål
    view.ts          synkar simulering → 3D-objekt
  input/
    keyboard.ts      tangentbord → InputState
    touch.ts         joystick och knapp → InputState
    touch.css
    input.ts         slår ihop tangentbord och touch
  ui/                HTML och CSS ovanpå 3D-vyn
    base.css         sidans grundlayout
    hud.ts, hud.css  klocka, checklista, handlingsruta med förloppsring, tips
    minigame.ts, minigame.css  momentrutan i handlingsrutan
    bubbles.ts, bubbles.css    pratbubblor som följer den som pratar
    menu.ts          startmeny
    result.ts        resultatskärm
    screens.css      gemensam stil för meny och resultat
    storage.ts       sparar bästa poäng
    params.ts        läser ?seed=, ?tid=, ?grafik= och ?diagnos= ur adressen
    press.ts         knapptryck som fungerar även med ett andra finger
    sound.ts         gemensam ljud av/på-knapp för meny och resultat
  audio/
    sfx.ts           ljud via Web Audio
```

**Gränssnitt mellan delarna**

- `input/` ger varje bild ett `InputState`: rörelseriktning (x, z, styrka 0–1) och om
  handlingsknappen hålls in.
- `Game.update(dt, input)` för simuleringen framåt. `Game.state` är ett vanligt läsbart
  objekt: fas, tid kvar, spelare, uppgifter, hinder och en lista med händelser sedan förra
  bilden (till exempel "halkade", "uppgift klar").
- `render/view.ts` och `ui/hud.ts` läser `Game.state`. `audio/sfx.ts` spelar upp händelserna.
- Varje hinder är en egen modul med eget tillstånd och rena funktioner (`init…`, `update…`
  och frågor som "är båset ledigt?"). Hindren känner inte till varandra eller till `Game`;
  det är `game.ts` som kopplar ihop dem. Nya hinder kan läggas till utan att ändra de andra.

**Felhantering**

- Saknas WebGL visas ett tydligt meddelande på svenska i stället för en tom sida.
- Startar WebGL men 3D-bilden ändå förblir tom (det händer på en del grafikkort) visar spelet
  ett besked med länk till enkel grafik (`?grafik=enkel`: inga skuggor, ingen kantutjämning).
- Fungerar inte `localStorage` (privat läge) spelas spelet som vanligt utan sparat rekord.
- Spelloopen begränsar `dt` till högst 0,1 sekund så att en flik som legat i bakgrunden inte
  hoppar fram tiden. Webbläsaren pausar dessutom bildrutorna när fliken är dold.

## 9. Testning

- **Enhetstester (Vitest)** för allt i `sim/`: slumpgeneratorn, uppgifternas ordning och
  villkor, varje hinder, kollision, poäng. Speltester kör hela rundor med skriptad inmatning.
  Dessutom testas tangentbordets översättning, lagringen av rekord och HUD:ens textlogik.
- **Röktest (Playwright)**: sidan laddar utan konsolfel, startmenyn visas, en runda går att
  starta, figuren flyttar sig när en tangent trycks och en uppgift går att utföra. En bot
  spelar dessutom hela rundor i webbläsaren, med tangentbord och med pekskärm.
- **Skärmbilder** (`npm run screenshot`) för att granska utseendet på dator och mobil.
- **Manuell speltest** i slutet för känsla och balansering.

## 10. Milstolpar

1. **Spellogik:** grundprojekt, simuleringen med alla fem hinder, helt enhetstestad.
2. **3D och styrning:** rum, figurer, föremål och tangentbord. Här syns spelet första gången.
3. **Ram:** klocka och checklista, startmeny, resultatskärm, ljud, touchstyrning.
   Spelet är spelbart från start till mål.
4. **Finslip:** röktest, dokumentation, publicering på GitHub Pages, balansering.

Ordningen är vald så att logiken är färdig och testad innan något ritas. Då behöver
3D-koden aldrig ändras för att reglerna ändras.
