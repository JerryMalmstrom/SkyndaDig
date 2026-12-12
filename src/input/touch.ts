import type { InputState } from '../sim/types';
import './touch.css';

/** Så långt (i pixlar) spaken kan dras från mitten. */
const STICK_RADIUS = 50;

export function isTouchDevice(): boolean {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

/** Virtuell joystick (vänster) och handlingsknapp (höger) för pekskärm. */
export class TouchControls {
  private readonly root: HTMLElement;
  private moveX = 0;
  private moveZ = 0;
  private action = false;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'touch';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="touch-stick"><div class="touch-knob"></div></div>
      <button class="touch-action" type="button">GÖR</button>
    `;
    parent.appendChild(this.root);

    const stick = this.root.querySelector<HTMLElement>('.touch-stick')!;
    const knob = this.root.querySelector<HTMLElement>('.touch-knob')!;
    const button = this.root.querySelector<HTMLElement>('.touch-action')!;

    const moveStick = (event: PointerEvent): void => {
      const rect = stick.getBoundingClientRect();
      let dx = event.clientX - (rect.left + rect.width / 2);
      let dy = event.clientY - (rect.top + rect.height / 2);
      const length = Math.hypot(dx, dy);
      if (length > STICK_RADIUS) {
        dx = (dx / length) * STICK_RADIUS;
        dy = (dy / length) * STICK_RADIUS;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.moveX = dx / STICK_RADIUS;
      this.moveZ = dy / STICK_RADIUS;
    };
    const releaseStick = (): void => {
      knob.style.transform = '';
      this.moveX = 0;
      this.moveZ = 0;
    };

    stick.addEventListener('pointerdown', (event) => {
      stick.setPointerCapture(event.pointerId);
      moveStick(event);
    });
    stick.addEventListener('pointermove', (event) => {
      if (stick.hasPointerCapture(event.pointerId)) moveStick(event);
    });
    stick.addEventListener('pointerup', releaseStick);
    stick.addEventListener('pointercancel', releaseStick);

    const setAction = (down: boolean): void => {
      this.action = down;
      button.classList.toggle('is-down', down);
    };
    button.addEventListener('pointerdown', (event) => {
      button.setPointerCapture(event.pointerId);
      setAction(true);
    });
    button.addEventListener('pointerup', () => setAction(false));
    button.addEventListener('pointercancel', () => setAction(false));
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  show(visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) {
      this.moveX = 0;
      this.moveZ = 0;
      this.action = false;
    }
  }

  read(): InputState {
    return { moveX: this.moveX, moveZ: this.moveZ, action: this.action };
  }
}
