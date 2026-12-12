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
