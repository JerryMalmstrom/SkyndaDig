import { Sfx } from './audio/sfx';
import { combineInputs } from './input/input';
import { Keyboard } from './input/keyboard';
import { isTouchDevice, TouchControls } from './input/touch';
import {
  blankNotice,
  formatReport,
  variantLinks,
  type Notice,
  type ReportLine,
} from './render/diagnostics';
import { createScene, hasWebGL } from './render/scene';
import { GameView } from './render/view';
import { findAction, Game } from './sim/game';
import { computeScore } from './sim/scoring';
import { REQUIRED_TASKS } from './sim/tasks';
import './ui/base.css';
import { Bubbles } from './ui/bubbles';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';
import { parseDiagnose, parseGraphics, parseRoundSeconds, pickSeed } from './ui/params';
import { ResultScreen } from './ui/result';
import { SoundSwitch } from './ui/sound';
import { loadBest, safeLocalStorage, saveBest } from './ui/storage';

declare global {
  interface Window {
    /** Åtkomst till spelet för felsökning och röktestet. */
    __game?: Game;
  }
}

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;

/** Efter så här många bilder kontrolleras att 3D-vyn faktiskt visar något. */
const BLANK_CHECK_FRAME = 30;

/** Så länge efter starten får startvisslan låta, om ljudet är segt att komma igång (s). */
const START_SOUND_GRACE = 1;

function boot(): void {
  // Adressen kan ange frö (?seed=123), rundans längd i sekunder (?tid=60) och enkel
  // grafik (?grafik=enkel).
  const search = window.location.search;
  const roundSeconds = parseRoundSeconds(search);
  const graphics = parseGraphics(search);
  const diagnose = parseDiagnose(search);

  const context = createScene(canvas, graphics);
  console.info(`[Skynda dig] ${context.describe()}`);
  const game = new Game();
  window.__game = game;

  const view = new GameView(context.scene);
  const keyboard = new Keyboard(window);
  const touchDevice = isTouchDevice();
  // Bubblorna skapas först, så att klockan, handlingsrutan och kontrollerna ritas ovanpå dem.
  const bubbles = new Bubbles(ui);
  const touch = touchDevice ? new TouchControls(ui) : null;
  const hud = new Hud(ui, touch !== null);
  const sfx = new Sfx();
  sfx.unlockOn(document);
  const sound = new SoundSwitch((enabled) => {
    sfx.enabled = enabled;
  });
  const store = safeLocalStorage();

  const startRound = (): void => {
    // Ett tryck kan komma fram två gånger (pekare och klick). En runda som pågår startas inte om.
    if (game.state.phase === 'playing') return;
    game.start(pickSeed(search), roundSeconds);
    view.reset(game.state);
    bubbles.clear();
    menu.hide();
    result.hide();
    hud.show(true);
    touch?.show(true);

    // Första gången kan ljudet behöva en stund på sig. Kommer det igång för sent
    // hoppar vi över startvisslan i stället för att låta den ljuda mitt i rundan.
    const round = game.state;
    const started = [...round.events];
    void sfx.unlock().then(() => {
      if (game.state === round && round.elapsed < START_SOUND_GRACE) sfx.play(started);
    });
  };

  const endRound = (): void => {
    const score = computeScore(game.stats());
    const newBest = saveBest(store, score.points);
    hud.show(false);
    bubbles.clear();
    touch?.show(false);
    result.show({
      won: game.state.phase === 'won',
      score,
      best: loadBest(store),
      newBest,
      tasksDone: REQUIRED_TASKS.filter((task) => game.state.tasks[task]).length,
      tasksTotal: REQUIRED_TASKS.length,
      seed: game.state.seed,
    });
  };

  const menu = new Menu(ui, {
    touchHelp: touchDevice,
    // En dator med pekskärm har både och. Då visas båda sätten att styra.
    keyboardHelp: !touchDevice || window.matchMedia('(any-pointer: fine)').matches,
    roundSeconds,
    sound,
    onStart: startRound,
  });
  const result = new ResultScreen(ui, startRound, sound);
  menu.show(loadBest(store));
  view.reset(game.state);

  let frames = 0;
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
      // Bubblorna får rundans händelser och följer talarna på skärmen.
      bubbles.update(game.state, seconds, context.toScreen);
      if (game.state.events.some((event) => event.type === 'won' || event.type === 'lost')) {
        endRound();
      }
    }

    view.sync(game.state, seconds);
    frames++;
    if (frames === BLANK_CHECK_FRAME && diagnose) {
      showDiagnosis(context.diagnose(), search);
    } else if (frames === BLANK_CHECK_FRAME && context.looksBlank()) {
      // WebGL startade utan fel men ingenting syns. Säg det, i stället för att visa en tom ruta.
      console.warn(`[Skynda dig] 3D-vyn är tom. ${context.describe()}`);
      showNotice(blankNotice(graphics, search));
    } else {
      context.render();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** En rad överst på skärmen, ovanpå allt annat, med en länk om det finns något att prova. */
function showNotice(notice: Notice): void {
  const box = document.createElement('div');
  box.className = 'notice';
  box.setAttribute('role', 'alert');
  const text = document.createElement('span');
  text.textContent = notice.text;
  box.append(text);
  if (notice.link) {
    const link = document.createElement('a');
    link.href = notice.link.href;
    link.textContent = notice.link.label;
    box.append(link);
  }
  ui.append(box);
}

/**
 * Diagnosrutan (?diagnos=1): uppgifter om grafiken som går att markera och kopiera,
 * och länkar för att prova de olika sätten att visa 3D-bilden.
 */
function showDiagnosis(lines: ReportLine[], search: string): void {
  const box = document.createElement('div');
  box.className = 'diagnosis';
  const heading = document.createElement('strong');
  heading.textContent = 'Diagnos – syns omklädningsrummet bakom den här rutan?';
  const links = document.createElement('p');
  for (const variant of variantLinks(search)) {
    const link = document.createElement('a');
    link.href = variant.href;
    link.textContent = variant.current ? `▶ ${variant.label}` : variant.label;
    links.append(link);
  }
  const report = document.createElement('pre');
  report.textContent = formatReport(lines);
  box.append(heading, links, report);
  ui.append(box);
}

function showFatal(): void {
  const message = document.createElement('div');
  message.className = 'fatal';
  message.textContent =
    'Din webbläsare kan tyvärr inte visa 3D-grafik (WebGL saknas). Prova en annan webbläsare.';
  ui.replaceChildren(message);
}

if (hasWebGL()) {
  try {
    boot();
  } catch (error) {
    // Hellre ett begripligt meddelande än en tom sida. Felet skrivs i konsolen för felsökning.
    console.error(error);
    showFatal();
  }
} else {
  showFatal();
}
