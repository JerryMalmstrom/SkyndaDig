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
