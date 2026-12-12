// Tillfällig startfil som bara visar det tomma rummet. Byts ut i uppgift 18 och 23.
import { buildRoom } from './render/room';
import { createScene, hasWebGL } from './render/scene';
import './ui/base.css';

const canvas = document.getElementById('game') as HTMLCanvasElement;

if (hasWebGL()) {
  const context = createScene(canvas);
  context.scene.add(buildRoom().group);
  const frame = (): void => {
    context.render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
