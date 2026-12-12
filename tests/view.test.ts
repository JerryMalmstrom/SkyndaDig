import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { GameView } from '../src/render/view';
import { Game } from '../src/sim/game';
import type { GameState } from '../src/sim/game';
import { DOOR, PARENT_POS, ROOM } from '../src/sim/layout';
import { guideTarget } from '../src/sim/guide';
import { outfitOf, type Outfit, type TaskState } from '../src/sim/tasks';
import { isDrawn, nakedParts } from './clothing';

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

/** Spelarens figur: gruppen som bålen och kroppen sitter i. */
const playerFigure = (scene: THREE.Scene): THREE.Object3D => part(scene, 'bål').parent!.parent!;

/** De delar av en figur som ritas: synliga meshar vars alla föräldrar också är synliga. */
function drawnMeshes(figure: THREE.Object3D): THREE.Object3D[] {
  const drawn: THREE.Object3D[] = [];
  figure.traverse((object) => {
    if (object instanceof THREE.Mesh && isDrawn(object)) drawn.push(object);
  });
  return drawn;
}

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

  // Barnanpassning: figurerna visas aldrig nakna, och den som duschar syns inte alls.
  describe('barnanpassning', () => {
    it.each([0, 1, 2])('spelaren ritas inte medan hen står i duschbås %i', (booth) => {
      const { scene, view, state } = setup();
      state.tasks.undress = state.tasks.packTrunk = true;
      state.player.inBooth = booth;
      view.sync(state, 1);
      expect(drawnMeshes(playerFigure(scene))).toEqual([]);

      // Inte heller om rundan tar slut medan hen står där.
      for (const phase of ['won', 'lost'] as const) {
        state.phase = phase;
        view.sync(state, 2);
        expect(drawnMeshes(playerFigure(scene)), phase).toEqual([]);
      }
    });

    it('spelaren ritas igen när hen har lämnat båset', () => {
      const { scene, view, state } = setup();
      state.player.inBooth = 1;
      view.sync(state, 1);
      expect(drawnMeshes(playerFigure(scene))).toEqual([]);

      state.player.inBooth = null;
      view.sync(state, 1.1);
      const drawn = drawnMeshes(playerFigure(scene));
      expect(drawn).toContain(part(scene, 'bål'));
      expect(drawn).toContain(part(scene, 'huvud'));
    });

    /** Uppgifter som ger vart och ett av de fyra klädlägena. */
    const DRESSED: ReadonlyArray<{ outfit: Outfit; done: ReadonlyArray<keyof TaskState> }> = [
      { outfit: 'gear', done: [] },
      { outfit: 'baseLayer', done: ['undress', 'packTrunk'] },
      { outfit: 'baseLayer', done: ['undress', 'packTrunk', 'towel'] },
      { outfit: 'baseLayer', done: ['undress', 'packTrunk', 'shower'] },
      { outfit: 'towel', done: ['undress', 'packTrunk', 'towel', 'shower'] },
      { outfit: 'towel', done: ['undress', 'packTrunk', 'towel', 'shower', 'dry'] },
      { outfit: 'clothes', done: ['undress', 'packTrunk', 'towel', 'shower', 'dry', 'dress'] },
    ];

    it.each(DRESSED)('ingen figur i scenen visas naken ($outfit, klart: $done)', (dressed) => {
      const { outfit, done } = dressed;
      const { scene, view, state } = setup();
      for (const task of done) state.tasks[task] = true;
      expect(outfitOf(state.tasks)).toBe(outfit);
      const slipSeconds = CONFIG.puddles.slipSeconds;
      const check = (what: string): void => {
        expect(nakedParts(scene), `${outfit}, ${what}`).toEqual([]);
      };

      // Stående.
      view.sync(state, 0.5);
      check('stående');

      // Gående och springande, genom ett helt steg.
      state.player.moving = true;
      state.chatty.moving = true;
      for (let time = 1; time < 1.6; time += 0.02) {
        view.sync(state, time);
        check(`gående vid ${time.toFixed(2)}`);
      }
      expect(playerLegSwing(scene)).not.toBe(0);

      // Halkande: omkull, liggande och på väg upp igen.
      state.player.moving = false;
      state.player.stunKind = 'slip';
      const body = part(scene, 'bål').parent!;
      let flattest = 0;
      for (const fraction of [1, 0.95, 0.93, 0.87, 0.5, 0.13, 0.07, 0.03]) {
        state.player.stunLeft = slipSeconds * fraction;
        view.sync(state, 2);
        flattest = Math.min(flattest, body.rotation.x);
        check(`halkande med ${state.player.stunLeft.toFixed(2)} s kvar`);
      }
      expect(flattest).toBeCloseTo(-Math.PI / 2);

      // Uppe igen, och när rundan är slut.
      state.player.stunKind = 'none';
      state.player.stunLeft = 0;
      for (const phase of ['playing', 'won', 'lost'] as const) {
        state.phase = phase;
        view.sync(state, 3);
        check(`efteråt, ${phase}`);
      }
    });

    it('granskningen ser alla sex figurerna: spelaren, pratkvarnen, föräldern och bänksittarna', () => {
      const { scene, view, state } = setup();
      view.sync(state, 1);
      let figures = 0;
      scene.traverse((object) => {
        if (object.name === 'bål') figures++;
      });
      expect(figures).toBe(6);
    });
  });
});
