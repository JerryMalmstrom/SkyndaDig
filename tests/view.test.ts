import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GameView } from '../src/render/view';
import { Game } from '../src/sim/game';
import type { GameState } from '../src/sim/game';
import { DOOR, PARENT_POS, ROOM } from '../src/sim/layout';
import { guideTarget } from '../src/sim/guide';

function setup(): { scene: THREE.Scene; view: GameView; state: GameState } {
  const scene = new THREE.Scene();
  const view = new GameView(scene);
  const game = new Game();
  game.start(3);
  view.reset(game.state);
  return { scene, view, state: game.state };
}

function part(scene: THREE.Scene, name: string): THREE.Object3D {
  const object = scene.getObjectByName(name);
  if (!object) throw new Error(`scenen saknar ${name}`);
  return object;
}

/** Spelarens ben: spelaren är den första figuren som läggs i scenen. */
const playerLegSwing = (scene: THREE.Scene): number => part(scene, 'ben').parent!.rotation.x;

/** Gör allt utom att springa ut, så att pilen pekar på dörren. */
function readyToLeave(state: GameState): void {
  for (const task of ['undress', 'packTrunk', 'shower', 'dry', 'dress', 'grabBag'] as const) {
    state.tasks[task] = true;
  }
  state.sock.found = true;
  // Stå i duschdelen, där föräldern inte ser en.
  state.player.pos = { x: 5, z: 3 };
}

describe('GameView', () => {
  it('går att bygga och rita utan webbläsare', () => {
    const { view, state } = setup();
    expect(() => view.sync(state, 1)).not.toThrow();
  });

  it('figurerna springer bara medan rundan pågår', () => {
    const { scene, view, state } = setup();
    state.player.moving = true;
    view.sync(state, 0.1);
    expect(playerLegSwing(scene)).not.toBe(0);

    for (const phase of ['won', 'lost'] as const) {
      state.phase = phase;
      view.sync(state, 0.1);
      expect(playerLegSwing(scene), phase).toBe(0);
    }
  });

  it('pilen pekar på dörren när vägen är fri', () => {
    const { scene, view, state } = setup();
    readyToLeave(state);
    view.sync(state, 1);
    expect(guideTarget(state)).toBe(DOOR);
    expect(part(scene, 'pil').visible).toBe(true);
    expect(part(scene, 'utropstecken').visible).toBe(false);
  });

  it('pilen göms vid dörren när det knackar eller föräldern står där', () => {
    const { scene, view, state } = setup();
    readyToLeave(state);
    for (const phase of ['warning', 'watching', 'talking'] as const) {
      state.parent.phase = phase;
      view.sync(state, 1);
      expect(part(scene, 'pil').visible, phase).toBe(false);
    }
    state.parent.phase = 'warning';
    view.sync(state, 1);
    expect(part(scene, 'utropstecken').visible).toBe(true);
  });

  it('pilen mot andra mål än dörren syns även när föräldern står i dörren', () => {
    const { scene, view, state } = setup();
    state.player.pos = { x: 5, z: 3 };
    state.parent.phase = 'watching';
    view.sync(state, 1);
    expect(guideTarget(state)).not.toBe(DOOR);
    expect(part(scene, 'pil').visible).toBe(true);
  });

  it('synfältet håller sig innanför rummets väggar', () => {
    const { scene, view, state } = setup();
    view.sync(state, 1);
    scene.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(part(scene, 'synfält'));
    expect(bounds.min.x).toBeGreaterThanOrEqual(ROOM.minX - 1e-6);
    expect(bounds.max.x).toBeLessThanOrEqual(ROOM.maxX);
    expect(bounds.min.z).toBeGreaterThanOrEqual(ROOM.minZ);
    expect(bounds.max.z).toBeLessThanOrEqual(ROOM.maxZ);
    expect(bounds.min.x).toBeLessThan(PARENT_POS.x);
  });

  it('halkningen tippar spelaren gradvis och reser hen igen', () => {
    const { scene, view, state } = setup();
    const body = part(scene, 'bål').parent!;
    const tiltAt = (stunLeft: number): number => {
      state.player.stunKind = stunLeft > 0 ? 'slip' : 'none';
      state.player.stunLeft = stunLeft;
      view.sync(state, 1);
      return body.rotation.x;
    };
    expect(tiltAt(1.5)).toBeCloseTo(0);
    const falling = tiltAt(1.4);
    expect(falling).toBeLessThan(0);
    expect(falling).toBeGreaterThan(-Math.PI / 2);
    expect(tiltAt(0.8)).toBeCloseTo(-Math.PI / 2);
    const rising = tiltAt(0.1);
    expect(rising).toBeLessThan(0);
    expect(rising).toBeGreaterThan(-Math.PI / 2);
    expect(tiltAt(0)).toBe(0);
  });

  it('nya rundor lägger inte upp nya geometrier eller material för pölarna', () => {
    const { scene, view, state } = setup();
    const puddleResources = (): Set<unknown> => {
      const found = new Set<unknown>();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh && object.geometry instanceof THREE.CircleGeometry) {
          found.add(object.geometry);
          found.add(object.material);
        }
      });
      return found;
    };
    const before = puddleResources();
    expect(before.size).toBe(2);
    const game = new Game();
    game.start(8);
    view.reset(game.state);
    expect(puddleResources()).toEqual(before);
    expect(state.puddles.puddles.length).toBeGreaterThan(0);
  });
});
