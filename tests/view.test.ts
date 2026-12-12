import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { COLD_LEVEL, GameView } from '../src/render/view';
import { Game } from '../src/sim/game';
import { stunPlayer } from '../src/sim/player';
import type { GameState } from '../src/sim/game';
import { BOOTH_STATIONS, DOOR, PARENT_POS, ROOM } from '../src/sim/layout';
import { guideTarget } from '../src/sim/guide';
import { outfitOf, type Outfit, type TaskState } from '../src/sim/tasks';
import { TRUNK_LID } from '../src/render/props';
import { CURTAIN_OPEN, SPLASH_COLD, SPLASH_WARM } from '../src/render/room';
import { playRound } from './bot-player';
import { figuresIn, isDrawn, nakedParts } from './clothing';

function setup(): { scene: THREE.Scene; view: GameView; state: GameState } {
  const scene = new THREE.Scene();
  const view = new GameView(scene);
  const game = new Game();
  game.start(3);
  view.reset(game.state);
  return { scene, view, state: game.state };
}

function part(root: THREE.Object3D, name: string): THREE.Object3D {
  const object = root.getObjectByName(name);
  if (!object) throw new Error(`hittar inte ${name}`);
  return object;
}

/** Spelarens figur: spelaren är den första figuren som läggs i scenen. */
const playerFigure = (scene: THREE.Scene): THREE.Object3D => figuresIn(scene)[0];

/** Hur långt spelarens ena ben är svängt i höften. */
const playerLegSwing = (scene: THREE.Scene): number =>
  part(playerFigure(scene), 'lår').parent!.rotation.x;

/** Spelarens kropp: den del som tippar när figuren halkar. */
const playerBody = (scene: THREE.Scene): THREE.Object3D => part(playerFigure(scene), 'kropp');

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
    expect(Math.abs(playerLegSwing(scene))).toBeGreaterThan(0.1);

    for (const phase of ['won', 'lost'] as const) {
      state.phase = phase;
      view.sync(state, 0.1);
      expect(Math.abs(playerLegSwing(scene)), phase).toBeLessThan(0.01);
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
    const body = playerBody(scene);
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
    expect(tiltAt(0)).toBeCloseTo(0);
  });

  it('nya rundor lägger inte upp nya geometrier eller material för pölarna', () => {
    const { scene, view, state } = setup();
    const puddleResources = (): Set<unknown> => {
      const found = new Set<unknown>();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh && object.name === 'pöl') {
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
      expect(drawn).toContain(part(playerFigure(scene), 'bål'));
      expect(drawn).toContain(part(playerFigure(scene), 'huvud'));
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

      // Halkande: omkull, liggande och på väg upp igen.
      state.player.moving = false;
      state.player.stunKind = 'slip';
      const body = playerBody(scene);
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
      expect(figuresIn(scene)).toHaveLength(6);
    });

    // Hela rundor med riktiga hinder: allt som ritas granskas, i varje bildruta.
    describe('hela rundor', () => {
      interface Watched {
        /** Bildrutor som granskades (alla). */
        checked: number;
        /** Bildrutor där spelaren ritades i klädläget `towel`, med handduken på. */
        inTowel: number;
        /** Bildrutor där spelaren halkade i handduk. */
        slippingInTowel: number;
        /** Hur långt bakåt spelaren som mest låg i handduk (−π/2 = på rygg). */
        flattestInTowel: number;
        /** Aktiviteter som visades medan spelaren bar handduk. */
        activitiesInTowel: Set<string>;
      }

      /**
       * Spelar en runda med boten och granskar klädseln hos alla figurer i varje bildruta.
       * @param staged Får ändra tillståndet före ritningen, t.ex. för att ställa upp en halkning.
       */
      function watchRound(
        seed: number,
        fetchTowel: boolean,
        staged?: (state: GameState) => void,
      ): Watched {
        const scene = new THREE.Scene();
        const view = new GameView(scene);
        const figure = playerFigure(scene);
        const body = playerBody(scene);
        const towel = part(figure, 'handduk');
        const watched: Watched = {
          checked: 0,
          inTowel: 0,
          slippingInTowel: 0,
          flattestInTowel: 0,
          activitiesInTowel: new Set(),
        };
        let first = true;
        playRound(
          seed,
          1 / 30,
          (state, frame) => {
            if (first) view.reset(state);
            first = false;
            staged?.(state);
            view.sync(state, state.elapsed);
            expect(figure.visible, `bild ${frame}`).toBe(state.player.inBooth === null);
            expect(nakedParts(scene), `bild ${frame}`).toEqual([]);
            watched.checked++;
            if (outfitOf(state.tasks) === 'towel' && figure.visible) {
              // Handduken som ritas, inte bara klädläget: den ska sitta på tills tröjan är på.
              if (isDrawn(towel)) watched.inTowel++;
              if (state.player.stunKind === 'slip') {
                watched.slippingInTowel++;
                watched.flattestInTowel = Math.min(watched.flattestInTowel, body.rotation.x);
              }
              const [type, name] = (state.action.key ?? '').split(':');
              if (type) watched.activitiesInTowel.add(type === 'search' ? type : name);
            }
          },
          { fetchTowel },
        );
        return watched;
      }

      it.each([1, 2, 3])('ingen visas naken under en hel runda utan handduk (frö %i)', (seed) => {
        const watched = watchRound(seed, false);
        expect(watched.checked).toBeGreaterThan(1000);
        // Utan handduk kommer klädläget aldrig: det är därför rundorna också spelas med.
        expect(watched.inTowel).toBe(0);
      });

      // Boten väjer inte för pölarna, så på vägen från duschen halkar den i handduk.
      it.each([1, 2, 3])('ingen visas naken under en hel runda med handduk (frö %i)', (seed) => {
        const watched = watchRound(seed, true);
        expect(watched.checked).toBeGreaterThan(1000);
        expect(watched.inTowel).toBeGreaterThan(300);
        expect(watched.slippingInTowel).toBeGreaterThan(30);
        expect(watched.flattestInTowel).toBeCloseTo(-Math.PI / 2);
        for (const activity of ['dry', 'dress', 'search']) {
          expect(watched.activitiesInTowel, activity).toContain(activity);
        }
      });

      // Halkningar som ställs upp där boten inte råkar halka själv: mitt i torkningen, mitt i
      // letandet och mitt i påklädningen medan handduken sitter kvar.
      it.each([1, 2])('ingen visas naken när spelaren halkar mitt i det hen gör i handduk (frö %i)', (seed) => {
        const pending = new Set(['dry', 'search', 'dress']);
        const staged = (state: GameState): void => {
          if (outfitOf(state.tasks) !== 'towel' || state.player.stunLeft > 0) return;
          const action = state.action;
          if (action.key === null || action.duration <= 0) return;
          const [type, name] = action.key.split(':');
          const kind = type === 'search' ? type : name;
          // Påklädningen avbryts före 2/3, där handduken byts mot tröjan.
          if (pending.has(kind) && action.progress / action.duration >= 0.45) {
            pending.delete(kind);
            stunPlayer(state.player, 'slip', CONFIG.puddles.slipSeconds);
          }
        };
        const watched = watchRound(seed, true, staged);
        expect([...pending]).toEqual([]);
        expect(watched.slippingInTowel).toBeGreaterThan(3 * 40);
        expect(watched.flattestInTowel).toBeCloseTo(-Math.PI / 2);
      });
    });
  });

  describe('rekvisita som rör sig', () => {
    it('trunkens lock står öppet medan spelaren packar och är annars stängt', () => {
      const { scene, view, state } = setup();
      const lid = part(scene, TRUNK_LID);
      view.sync(state, 1);
      expect(lid.rotation.x).toBeCloseTo(0);
      state.tasks.undress = true;
      state.action = { key: 'task:packTrunk:-', label: '', progress: 1, duration: 2, mini: null };
      view.sync(state, 1.1);
      expect(lid.rotation.x).toBeLessThan(-1);
      state.action = { key: null, label: '', progress: 0, duration: 0, mini: null };
      view.sync(state, 1.2);
      expect(lid.rotation.x).toBeCloseTo(0);
    });

    const curtainsIn = (scene: THREE.Scene): THREE.Object3D[] => {
      const curtains: THREE.Object3D[] = [];
      scene.traverse((object) => {
        if (object.name === 'draperi') curtains.push(object);
      });
      expect(curtains).toHaveLength(3);
      return curtains;
    };
    const occupy = (state: GameState, busy: number | null): void => {
      state.showers.booths.forEach((booth, i) => {
        booth.occupant = i === busy ? 'npc' : 'none';
      });
    };

    describe('kallt i duschen', () => {
      /** Ställer spelaren i bås 1 med duschens temperatur på `level`. */
      const showering = (state: GameState, level: number): void => {
        state.tasks.undress = state.tasks.packTrunk = true;
        occupy(state, null);
        state.showers.booths[1].occupant = 'player';
        state.player.inBooth = 1;
        state.action = {
          key: 'task:shower:1',
          label: '',
          progress: 0.2,
          duration: 1,
          mini: { kind: 'balance', level, drift: 1, driftLeft: 1, inZone: 1.2, needed: 6 },
        };
      };
      /** Båsets grupp (draperiets förälder) och färgen på dess vattenstänk. */
      const boothsIn = (scene: THREE.Scene): { group: THREE.Object3D; splash: () => number }[] =>
        curtainsIn(scene).map((curtain) => {
          const group = curtain.parent!;
          let drop: THREE.Mesh | undefined;
          group.traverse((object) => {
            if (object.userData.phase !== undefined) drop ??= object as THREE.Mesh;
          });
          if (!drop) throw new Error('hittar inget vattenstänk');
          const material = drop.material as THREE.MeshBasicMaterial;
          return { group, splash: () => material.color.getHex() };
        });
      /** Största utslaget i sidled för varje bås under en halv sekund. */
      const shake = (view: GameView, state: GameState, booths: { group: THREE.Object3D }[]): number[] => {
        const widest = booths.map(() => 0);
        for (let i = 0; i < 30; i++) {
          view.sync(state, 3 + i / 60);
          booths.forEach((booth, j) => {
            widest[j] = Math.max(widest[j], Math.abs(booth.group.position.x));
          });
        }
        return widest;
      };

      it('spelarens bås skakar och stänket blir blått medan temperaturen är i den kalla änden', () => {
        const { scene, view, state } = setup();
        const booths = boothsIn(scene);
        showering(state, 0);
        const widest = shake(view, state, booths);
        expect(widest[1]).toBeGreaterThan(0.01);
        expect(widest[0]).toBe(0);
        expect(widest[2]).toBe(0);
        expect(booths[1].splash()).toBe(SPLASH_COLD);
        expect(booths[0].splash()).toBe(SPLASH_WARM);

        // Strax under gränsen är det fortfarande kallt, strax över är det över.
        showering(state, COLD_LEVEL - 0.01);
        expect(shake(view, state, booths)[1]).toBeGreaterThan(0.01);
        showering(state, COLD_LEVEL + 0.01);
        expect(shake(view, state, booths)).toEqual([0, 0, 0]);
        expect(booths[1].splash()).toBe(SPLASH_WARM);
      });

      it('lagom och varmt vatten skakar inte båset', () => {
        const { scene, view, state } = setup();
        const booths = boothsIn(scene);
        for (const level of [0.3, 0.5, 0.8, 1]) {
          showering(state, level);
          expect(shake(view, state, booths), `nivå ${level}`).toEqual([0, 0, 0]);
          expect(booths[1].splash()).toBe(SPLASH_WARM);
        }
      });

      it('båset slutar skaka när spelaren lämnar det', () => {
        const { scene, view, state } = setup();
        const booths = boothsIn(scene);
        showering(state, 0);
        expect(shake(view, state, booths)[1]).toBeGreaterThan(0.01);
        state.player.inBooth = null;
        state.showers.booths[1].occupant = 'none';
        state.action = { key: null, label: '', progress: 0, duration: 0, mini: null };
        expect(shake(view, state, booths)).toEqual([0, 0, 0]);
        expect(booths[1].splash()).toBe(SPLASH_WARM);
      });

      it('en hel dusch med kallvatten: båset skakar från kallvattnet tills spelaren har styrt tillbaka', () => {
        const scene = new THREE.Scene();
        const view = new GameView(scene);
        const game = new Game();
        game.start(3);
        const s = game.state;
        s.puddles.puddles = [];
        s.parent.schedule = [];
        s.chatty.schedule = [];
        occupy(s, null);
        for (const booth of s.showers.booths) booth.takeIn = Infinity;
        s.showers.coldPlanned = true;
        s.showers.coldAt = 0.3;
        s.tasks.undress = s.tasks.packTrunk = true;
        s.player.pos = { ...BOOTH_STATIONS[1] };
        view.reset(s);
        const booth = boothsIn(scene)[1];

        let coldAt = -1;
        let shakenBefore = 0;
        let shakenAfter = 0;
        let lastShaken = -1;
        for (let i = 0; i < 20 * 60 && !s.tasks.shower; i++) {
          const mini = s.action.mini;
          const level = mini?.kind === 'balance' ? mini.level : 0.5;
          const moveX = level < 0.45 ? 1 : level > 0.55 ? -1 : 0;
          game.update(1 / 60, { moveX, moveZ: 0, action: true });
          if (s.events.some((e) => e.type === 'coldWater')) coldAt = s.elapsed;
          view.sync(s, s.elapsed);
          if (booth.group.position.x !== 0) {
            if (coldAt < 0) shakenBefore++;
            else shakenAfter++;
            lastShaken = s.elapsed;
          }
        }
        expect(s.tasks.shower).toBe(true);
        expect(coldAt).toBeGreaterThan(0);
        // Före kallvattnet hålls temperaturen i mitten, så då skakar inget.
        expect(shakenBefore).toBe(0);
        expect(shakenAfter).toBeGreaterThan(5);
        // Det tar under en sekund att styra tillbaka ur den kalla änden.
        expect(lastShaken - coldAt).toBeLessThan(1);
      });
    });

    it('draperiet dras för när ett bås är upptaget och undan när det blir ledigt', () => {
      const { scene, view, state } = setup();
      const curtains = curtainsIn(scene);
      occupy(state, null);
      view.reset(state);
      view.sync(state, 0);
      occupy(state, 0);
      for (let i = 1; i <= 60; i++) view.sync(state, i / 30);
      expect(curtains[0].scale.z).toBeCloseTo(1, 2);
      expect(curtains[1].scale.z).toBeCloseTo(CURTAIN_OPEN, 2);
      occupy(state, null);
      for (let i = 1; i <= 60; i++) view.sync(state, 2 + i / 30);
      expect(curtains[0].scale.z).toBeCloseTo(CURTAIN_OPEN, 2);
    });

    it('draperiet glider gradvis, inte i ett hopp', () => {
      const { scene, view, state } = setup();
      const curtains = curtainsIn(scene);
      occupy(state, null);
      view.reset(state);
      view.sync(state, 0);
      occupy(state, 0);
      view.sync(state, 1 / 60);
      expect(curtains[0].scale.z).toBeGreaterThan(CURTAIN_OPEN);
      expect(curtains[0].scale.z).toBeLessThan(CURTAIN_OPEN + 0.3 * (1 - CURTAIN_OPEN));
    });

    it('draperiet glider lika fort oavsett bildfrekvens', () => {
      // Samma halva sekund ritad med 30, 60 och 144 bilder per sekund.
      const after = (fps: number): number => {
        const { scene, view, state } = setup();
        const curtains = curtainsIn(scene);
        occupy(state, null);
        view.reset(state);
        view.sync(state, 10);
        occupy(state, 0);
        const frames = Math.round(0.15 * fps);
        for (let i = 1; i <= frames; i++) view.sync(state, 10 + (i * 0.15) / frames);
        return curtains[0].scale.z;
      };
      const reference = after(60);
      expect(reference).toBeGreaterThan(CURTAIN_OPEN + 0.5 * (1 - CURTAIN_OPEN));
      expect(reference).toBeLessThan(1 - 0.05 * (1 - CURTAIN_OPEN));
      expect(after(30)).toBeCloseTo(reference, 6);
      expect(after(144)).toBeCloseTo(reference, 6);
    });

    it('draperiet står still när tiden står still, och hoppar inte efter ett långt uppehåll', () => {
      const { scene, view, state } = setup();
      const curtains = curtainsIn(scene);
      occupy(state, null);
      view.reset(state);
      view.sync(state, 5);
      occupy(state, 0);
      // Samma tid en gång till, och tid som går bakåt: ingen rörelse.
      view.sync(state, 5);
      view.sync(state, 4);
      expect(curtains[0].scale.z).toBe(CURTAIN_OPEN);
      // En bild efter en lång paus (fliken i bakgrunden) räknas som högst 0,1 s.
      view.sync(state, 60);
      expect(curtains[0].scale.z).toBeGreaterThan(CURTAIN_OPEN);
      expect(curtains[0].scale.z).toBeLessThan(1 - 0.1 * (1 - CURTAIN_OPEN));
    });

    it('en ny runda ställer draperierna i rätt läge direkt', () => {
      const { scene, view, state } = setup();
      const curtains = curtainsIn(scene);
      occupy(state, 0);
      for (let i = 0; i <= 60; i++) view.sync(state, i / 30);
      expect(curtains[0].scale.z).toBeCloseTo(1, 2);

      // Nästa runda börjar med alla bås lediga: draperiet ska inte glida undan först då.
      const game = new Game();
      game.start(8);
      occupy(game.state, null);
      view.reset(game.state);
      expect(curtains.map((curtain) => curtain.scale.z)).toEqual([CURTAIN_OPEN, CURTAIN_OPEN, CURTAIN_OPEN]);

      // Och är ett bås upptaget när rundan byggs upp är draperiet fördraget från början.
      occupy(game.state, 2);
      view.reset(game.state);
      expect(curtains.map((curtain) => curtain.scale.z)).toEqual([CURTAIN_OPEN, CURTAIN_OPEN, 1]);
      // Första bilden efteråt flyttar ingenting, hur lång tid som än gått sedan förra rundan.
      view.sync(game.state, 500);
      expect(curtains.map((curtain) => curtain.scale.z)).toEqual([CURTAIN_OPEN, CURTAIN_OPEN, 1]);
    });

    it('skorna vid bänken kan inte förväxlas med den röda strumpan', () => {
      const { scene } = setup();
      const hueOf = (object: THREE.Object3D): number => {
        const material = (object as THREE.Mesh).material as THREE.MeshLambertMaterial;
        return material.color.getHSL({ h: 0, s: 0, l: 0 }).h * 360;
      };
      const sockHue = hueOf(part(scene, 'strumpa'));
      const shoes: THREE.Object3D[] = [];
      scene.traverse((object) => {
        if (object.name === 'sko') shoes.push(object);
      });
      expect(shoes).toHaveLength(4);
      for (const shoe of shoes) {
        const apart = Math.abs(hueOf(shoe) - sockHue);
        expect(Math.min(apart, 360 - apart)).toBeGreaterThan(90);
      }
    });

    it('väggklockans visare går ett varv på en runda', () => {
      const { scene, view, state } = setup();
      const hand = part(scene, 'klockvisare');
      view.sync(state, 0);
      expect(hand.rotation.z).toBeCloseTo(0);
      state.elapsed = 45;
      state.timeLeft = 45;
      view.sync(state, 1);
      expect(hand.rotation.z).toBeCloseTo(-Math.PI);
    });

    it('väskan och klubban försvinner från sin plats när spelaren bär dem', () => {
      const { scene, view, state } = setup();
      const carried = (): boolean => isDrawn(part(playerFigure(scene), 'klubbskaft'));
      view.sync(state, 1);
      expect(carried()).toBe(false);
      readyToLeave(state);
      view.sync(state, 2);
      expect(carried()).toBe(true);
      // Klubban som stod lutad mot väggen är borta: bara den burna ritas.
      let standing = 0;
      scene.traverse((object) => {
        if (object.name === 'skaft' && isDrawn(object)) standing++;
      });
      expect(standing).toBe(0);
    });

    it('efter en tom genomsökning rycker spelaren på axlarna, efter ett fynd hålls strumpan upp', () => {
      const { scene, view, state } = setup();
      const sock = part(playerFigure(scene), 'strumpa i handen');
      state.events = [{ type: 'searchedEmpty', line: 'Tomt.' }];
      view.sync(state, 1);
      state.events = [];
      view.sync(state, 1.3);
      expect(isDrawn(sock)).toBe(false);
      state.events = [{ type: 'sockFound' }];
      view.sync(state, 2);
      state.events = [];
      view.sync(state, 2.3);
      expect(isDrawn(sock)).toBe(true);
      view.sync(state, 4);
      expect(isDrawn(sock)).toBe(false);
    });

    it('en gammal händelse väcker inte reaktionen igen när rundan är slut', () => {
      const { scene, view, state } = setup();
      const sock = part(playerFigure(scene), 'strumpa i handen');
      // Simuleringen står still efter rundans slut, så händelsen ligger kvar i varje bildruta.
      state.events = [{ type: 'sockFound' }];
      view.sync(state, 1);
      expect(isDrawn(sock)).toBe(true);
      state.phase = 'won';
      view.sync(state, 1.3);
      expect(isDrawn(sock)).toBe(true);
      for (let time = 1.4; time < 6; time += 0.1) view.sync(state, time);
      expect(isDrawn(sock)).toBe(false);

      // Och en händelse som dyker upp först efter slutet väcker ingen reaktion alls.
      const fresh = setup();
      fresh.state.phase = 'lost';
      fresh.state.events = [{ type: 'sockFound' }];
      fresh.view.sync(fresh.state, 1);
      expect(isDrawn(part(playerFigure(fresh.scene), 'strumpa i handen'))).toBe(false);
    });
  });

  describe('rycken för trycken i momenten', () => {
    /** Alla ledvinklar och lägen i spelarens figur, som en rad tal. */
    function joints(scene: THREE.Scene): number[] {
      const values: number[] = [];
      playerFigure(scene).traverse((object) => {
        if (object === playerFigure(scene)) return;
        values.push(object.rotation.x, object.rotation.y, object.rotation.z, object.position.y);
      });
      return values;
    }
    const distance = (a: number[], b: number[]): number =>
      Math.max(...a.map((value, i) => Math.abs(value - b[i])));

    /** Två likadana vyer mitt i ett moment: den ena får händelsen, den andra inte. */
    function pair(key: string, done: readonly (keyof TaskState)[] = []) {
      const make = () => {
        const s = setup();
        for (const task of done) s.state.tasks[task] = true;
        s.state.action = { key, label: '', progress: 0.5, duration: 1, mini: null };
        s.view.sync(s.state, 1);
        return s;
      };
      return { plain: make(), nudged: make() };
    }

    it.each([
      ['miniStep', 'task:undress:-', []],
      ['miniHit', 'task:packTrunk:-', ['undress']],
      ['miniMiss', 'task:packTrunk:-', ['undress']],
    ] as const)('%s rör figuren en kort stund, sedan är den som utan', (type, key, done) => {
      const { plain, nudged } = pair(key, done);
      nudged.state.events = [{ type }];
      nudged.view.sync(nudged.state, 1.5);
      plain.view.sync(plain.state, 1.5);
      // I samma bildruta som trycket har rycket inte hunnit börja.
      expect(distance(joints(nudged.scene), joints(plain.scene))).toBe(0);
      nudged.state.events = [];
      nudged.view.sync(nudged.state, 1.56);
      plain.view.sync(plain.state, 1.56);
      expect(distance(joints(nudged.scene), joints(plain.scene))).toBeGreaterThan(0.03);
      nudged.view.sync(nudged.state, 1.75);
      plain.view.sync(plain.state, 1.75);
      expect(distance(joints(nudged.scene), joints(plain.scene))).toBe(0);
    });

    it('vartannat tryck rycker åt andra hållet', () => {
      const { plain, nudged } = pair('task:undress:-');
      const twist = (): number => {
        const a = joints(nudged.scene);
        const b = joints(plain.scene);
        // Störst skillnad med tecken: bålens vridning är den som byter håll.
        let best = 0;
        a.forEach((value, i) => {
          if (Math.abs(value - b[i]) > Math.abs(best)) best = value - b[i];
        });
        return best;
      };
      const step = (at: number): number => {
        nudged.state.events = [{ type: 'miniStep' }];
        nudged.view.sync(nudged.state, at);
        nudged.state.events = [];
        nudged.view.sync(nudged.state, at + 0.1);
        plain.view.sync(plain.state, at + 0.1);
        return twist();
      };
      const first = step(2);
      const second = step(2.5);
      expect(Math.abs(first)).toBeGreaterThan(0.03);
      expect(Math.sign(second)).toBe(-Math.sign(first));
    });

    it('en gammal händelse väcker inte rycket igen när rundan är slut', () => {
      const { plain, nudged } = pair('task:undress:-');
      // Simuleringen står still efter rundans slut, så händelsen ligger kvar i varje bildruta.
      nudged.state.events = [{ type: 'miniStep' }];
      nudged.view.sync(nudged.state, 2);
      nudged.state.phase = 'won';
      plain.state.phase = 'won';
      for (let time = 2.3; time < 4; time += 0.05) {
        nudged.view.sync(nudged.state, time);
        plain.view.sync(plain.state, time);
        expect(distance(joints(nudged.scene), joints(plain.scene)), time.toFixed(2)).toBe(0);
      }
    });

    it('en ny runda börjar utan ryck från den förra', () => {
      const { plain, nudged } = pair('task:undress:-');
      nudged.state.events = [{ type: 'miniStep' }];
      nudged.view.sync(nudged.state, 2);
      nudged.state.events = [];
      nudged.view.reset(nudged.state);
      plain.view.reset(plain.state);
      nudged.view.sync(nudged.state, 2.1);
      plain.view.sync(plain.state, 2.1);
      expect(distance(joints(nudged.scene), joints(plain.scene))).toBe(0);
    });

    it('i duschen ritas spelaren inte, med eller utan ryck', () => {
      const { scene, view, state } = setup();
      state.tasks.undress = true;
      state.tasks.packTrunk = true;
      state.player.inBooth = 1;
      state.action = { key: 'task:shower:1', label: '', progress: 0.5, duration: 1, mini: null };
      for (const type of ['miniStep', 'miniHit', 'miniMiss'] as const) {
        state.events = [{ type }];
        view.sync(state, 1);
        state.events = [];
        view.sync(state, 1.1);
        expect(drawnMeshes(playerFigure(scene)), type).toHaveLength(0);
      }
    });
  });

  it('hela scenen håller sig under 60 000 trianglar', () => {
    const { scene, view, state } = setup();
    view.sync(state, 1);
    let triangles = 0;
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        const geometry = object.geometry as THREE.BufferGeometry;
        triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
      }
    });
    expect(triangles).toBeLessThan(60000);
  });
});
