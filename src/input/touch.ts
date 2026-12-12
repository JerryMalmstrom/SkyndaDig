import type { InputState } from '../sim/types';
import './touch.css';

/** Så långt (i pixlar) spaken kan dras från mitten. */
const STICK_RADIUS = 50;

export function isTouchDevice(): boolean {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

/** Det lilla av en DOMRect som spaken behöver. */
export interface StickRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Spakens utslag när fingret ligger i (clientX, clientY) och spaken täcker `rect`.
 * Ger en riktning på golvet med styrka 0–1: höger på skärmen är +x, nedåt är +z.
 * En dold spak (rektangel utan storlek) och skräpvärden ger inget utslag.
 */
export function stickVector(
  clientX: number,
  clientY: number,
  rect: StickRect,
  radius: number = STICK_RADIUS,
): { x: number; z: number } {
  if (rect.width <= 0 || rect.height <= 0 || radius <= 0) return { x: 0, z: 0 };
  const dx = clientX - (rect.left + rect.width / 2);
  const dy = clientY - (rect.top + rect.height / 2);
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || length === 0) return { x: 0, z: 0 };
  const scale = Math.min(length, radius) / radius / length;
  return { x: dx * scale, z: dy * scale };
}

/**
 * Håller reda på vilket finger som äger en kontroll. Det första fingret tar den,
 * och tills just det fingret lyfts ignoreras alla andra.
 */
export class PointerOwner {
  private id: number | null = null;

  /** Tar kontrollen om den är ledig. */
  take(pointerId: number): boolean {
    if (this.id !== null) return false;
    this.id = pointerId;
    return true;
  }

  owns(pointerId: number): boolean {
    return this.id === pointerId;
  }

  /** Släpper kontrollen om det är ägaren som lyfter. */
  release(pointerId: number): boolean {
    if (this.id !== pointerId) return false;
    this.id = null;
    return true;
  }

  /** Släpper kontrollen vem som än äger den. Returnerar ägaren, eller null om den var ledig. */
  clear(): number | null {
    const id = this.id;
    this.id = null;
    return id;
  }
}

/** Fönstret, eller något som liknar det, som säger till när det tappar fokus. */
export interface BlurSource {
  addEventListener(type: 'blur', listener: () => void): void;
}

/** Dokumentet, eller något som liknar det, som berättar när sidan blir dold. */
export interface HiddenSource {
  readonly hidden: boolean;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
}

/**
 * Skyddsnät för pekare som försvinner. Byter man app eller flik mitt i ett tryck kan det hända
 * att varken pointerup, pointercancel eller lostpointercapture kommer. Då anropas `release` när
 * fönstret tappar fokus eller sidan blir dold. Tangentbordet släpper sina tangenter på samma sätt.
 */
export function onPointersLost(win: BlurSource, doc: HiddenSource, release: () => void): void {
  win.addEventListener('blur', release);
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) release();
  });
}

/** Låter elementet följa fingret även utanför sin yta. Går det inte klarar vi oss ändå. */
function capture(element: HTMLElement, pointerId: number): void {
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // Pekaren kan redan vara borta.
  }
}

function uncapture(element: HTMLElement, pointerId: number | null): void {
  if (pointerId === null) return;
  try {
    if (element.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
  } catch {
    // Pekaren kan redan vara borta.
  }
}

/** Virtuell joystick (vänster) och handlingsknapp (höger) för pekskärm. */
export class TouchControls {
  private readonly root: HTMLElement;
  private readonly stick: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly button: HTMLElement;
  private readonly stickOwner = new PointerOwner();
  private readonly buttonOwner = new PointerOwner();
  private visible = false;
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

    const stick = (this.stick = this.root.querySelector<HTMLElement>('.touch-stick')!);
    this.knob = this.root.querySelector<HTMLElement>('.touch-knob')!;
    const button = (this.button = this.root.querySelector<HTMLElement>('.touch-action')!);

    // Varje kontroll följer bara det finger som först tog den. Ett andra finger på samma
    // kontroll ignoreras. Då släpper det inte spaken eller avbryter handlingen när det lyfts.
    const moveStick = (event: PointerEvent): void => {
      const vector = stickVector(event.clientX, event.clientY, stick.getBoundingClientRect());
      this.setStick(vector.x, vector.z);
    };
    const releaseStick = (event: PointerEvent): void => {
      if (this.stickOwner.release(event.pointerId)) this.setStick(0, 0);
    };
    stick.addEventListener('pointerdown', (event) => {
      if (!this.visible || !this.stickOwner.take(event.pointerId)) return;
      capture(stick, event.pointerId);
      moveStick(event);
    });
    stick.addEventListener('pointermove', (event) => {
      if (this.visible && this.stickOwner.owns(event.pointerId)) moveStick(event);
    });
    stick.addEventListener('pointerup', releaseStick);
    stick.addEventListener('pointercancel', releaseStick);
    stick.addEventListener('lostpointercapture', releaseStick);

    const releaseButton = (event: PointerEvent): void => {
      if (this.buttonOwner.release(event.pointerId)) this.setAction(false);
    };
    button.addEventListener('pointerdown', (event) => {
      if (!this.visible || !this.buttonOwner.take(event.pointerId)) return;
      capture(button, event.pointerId);
      this.setAction(true);
    });
    button.addEventListener('pointerup', releaseButton);
    button.addEventListener('pointercancel', releaseButton);
    button.addEventListener('lostpointercapture', releaseButton);
    button.addEventListener('contextmenu', (event) => event.preventDefault());

    // Utan det här skulle en tappad pekare äga sin kontroll resten av rundan och stänga ute
    // alla nya fingrar.
    onPointersLost(window, document, () => this.releaseAll());
  }

  show(visible: boolean): void {
    this.visible = visible;
    this.root.hidden = !visible;
    // Fingrar som ligger kvar när rundan tar slut ska inte styra något längre.
    if (!visible) this.releaseAll();
  }

  read(): InputState {
    return { moveX: this.moveX, moveZ: this.moveZ, action: this.action };
  }

  /** Släpper båda kontrollerna, vem som än äger dem, och ställer dem i vila. */
  private releaseAll(): void {
    uncapture(this.stick, this.stickOwner.clear());
    uncapture(this.button, this.buttonOwner.clear());
    this.setStick(0, 0);
    this.setAction(false);
  }

  private setStick(x: number, z: number): void {
    this.moveX = x;
    this.moveZ = z;
    this.knob.style.transform =
      x === 0 && z === 0 ? '' : `translate(${x * STICK_RADIUS}px, ${z * STICK_RADIUS}px)`;
  }

  private setAction(down: boolean): void {
    this.action = down;
    this.button.classList.toggle('is-down', down);
  }
}
