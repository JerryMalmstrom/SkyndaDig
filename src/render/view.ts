import * as THREE from 'three';
import { CONFIG } from '../config';
import type { GameState } from '../sim/game';
import { guideTarget } from '../sim/guide';
import { BAG, BENCH_NORTH, BENCH_SOUTH, DOOR, PARENT_POS, ROOM, SPOT, TRUNK } from '../sim/layout';
import { outfitOf, type Outfit } from '../sim/tasks';
import { createCharacter, slipAmount, type CharacterView } from './characters';
import {
  createArrow,
  createBag,
  createExclamation,
  createPuddle,
  createSock,
  createStick,
  createTrunk,
  createVisionCone,
  HIDING_DECOR,
} from './props';
import { buildRoom, type RoomView } from './room';

const LAMP_FREE = 0x22c55e;
const LAMP_BUSY = 0xef4444;

/** Lagkamrater som bara sitter på bänkarna som dekoration. */
const SEATED: ReadonlyArray<{ x: number; north: boolean; outfit: Outfit; jersey: number; hair: number }> = [
  { x: -3, north: true, outfit: 'gear', jersey: 0x16a34a, hair: 0x78350f },
  { x: 1, north: false, outfit: 'clothes', jersey: 0x16a34a, hair: 0x111827 },
  { x: -5, north: false, outfit: 'baseLayer', jersey: 0x16a34a, hair: 0xfcd34d },
];

/** Ritar spelets tillstånd i 3D. Läser bara simuleringen, ändrar den aldrig. */
export class GameView {
  private readonly room: RoomView;
  private readonly player: CharacterView;
  private readonly chatty: CharacterView;
  private readonly parent: CharacterView;
  private readonly arrow: THREE.Group;
  private readonly exclamation: THREE.Group;
  private readonly cone: THREE.Mesh;
  private readonly sock: THREE.Mesh;
  private readonly bag: THREE.Group;
  private readonly stick: THREE.Group;
  private readonly puddles = new THREE.Group();

  constructor(scene: THREE.Scene) {
    this.room = buildRoom();
    scene.add(this.room.group, this.puddles);

    this.player = createCharacter({ jersey: 0x2563eb, hair: 0x92400e, hoodie: 0xf59e0b });
    this.chatty = createCharacter({ jersey: 0x16a34a, hair: 0xdc2626, hoodie: 0x16a34a });
    this.chatty.setOutfit('clothes');
    this.parent = createCharacter({ jersey: 0x7c3aed, hair: 0x374151, hoodie: 0x7c3aed, scale: 1.25 });
    this.parent.setOutfit('clothes');
    this.parent.group.position.set(PARENT_POS.x, 0, PARENT_POS.z);
    this.parent.group.rotation.y = Math.PI / 2;
    scene.add(this.player.group, this.chatty.group, this.parent.group);

    for (const mate of SEATED) {
      const character = createCharacter({ jersey: mate.jersey, hair: mate.hair, hoodie: 0x0891b2 });
      character.setOutfit(mate.outfit);
      character.setPose('sit');
      const bench = mate.north ? BENCH_NORTH : BENCH_SOUTH;
      character.group.position.set(mate.x, 0, (bench.minZ + bench.maxZ) / 2);
      character.group.rotation.y = mate.north ? 0 : Math.PI;
      scene.add(character.group);
    }

    const trunk = createTrunk(0x1d4ed8);
    trunk.position.set(TRUNK.x, 0, TRUNK.z - 0.25);
    this.bag = createBag(0xf59e0b);
    this.bag.position.set(BAG.x, 0, BAG.z - 0.25);
    this.stick = createStick();
    this.stick.position.set(SPOT.x + 0.7, 0, BENCH_NORTH.maxZ + 0.05);
    scene.add(trunk, this.bag, this.stick);

    for (const decor of HIDING_DECOR) {
      const prop = decor.build();
      prop.position.x = decor.prop.x;
      prop.position.z = decor.prop.z;
      scene.add(prop);
    }

    this.sock = createSock();
    this.arrow = createArrow();
    this.exclamation = createExclamation();
    this.exclamation.position.set(DOOR.x + 0.2, 2.5, DOOR.z);
    const halfAngle = (CONFIG.parent.coneHalfAngleDeg * Math.PI) / 180;
    this.cone = createVisionCone(
      CONFIG.parent.coneRange,
      halfAngle,
      CONFIG.parent.closeRange,
      PARENT_POS.x - ROOM.minX,
    );
    this.cone.position.x = PARENT_POS.x;
    this.cone.position.z = PARENT_POS.z;
    scene.add(this.sock, this.arrow, this.exclamation, this.cone);
  }

  /** Bygger om det som slumpas per runda. Anropas när en runda startar. */
  reset(state: GameState): void {
    // Pölarna delar geometri och material (se createPuddle), så det räcker att plocka bort dem.
    this.puddles.clear();
    for (const puddle of state.puddles.puddles) {
      const mesh = createPuddle(CONFIG.puddles.radius);
      mesh.position.x = puddle.x;
      mesh.position.z = puddle.z;
      this.puddles.add(mesh);
    }
    const hiding = HIDING_DECOR[state.sock.hiddenAt];
    this.sock.position.x = hiding.sock.x;
    this.sock.position.z = hiding.sock.z;
  }

  sync(state: GameState, time: number): void {
    const playing = state.phase === 'playing';

    const p = state.player;
    this.player.group.visible = p.inBooth === null;
    this.player.group.position.set(p.pos.x, 0, p.pos.z);
    this.player.group.rotation.y = p.facing;
    this.player.setOutfit(outfitOf(state.tasks));
    if (p.stunKind === 'slip') {
      this.player.setPose('slip', slipAmount(p.stunLeft, CONFIG.puddles.slipSeconds));
    } else {
      this.player.setPose('stand');
    }
    // Efter rundans slut står simuleringen still. Då ska ingen springa på stället.
    this.player.animate(time, playing && p.moving);

    const c = state.chatty;
    this.chatty.group.position.set(c.pos.x, 0, c.pos.z);
    this.chatty.group.rotation.y = c.facing;
    this.chatty.animate(time, playing && c.moving);

    const parentPhase = state.parent.phase;
    this.parent.group.visible = playing && (parentPhase === 'watching' || parentPhase === 'talking');
    this.cone.visible = playing && parentPhase === 'watching';
    this.exclamation.visible = playing && parentPhase === 'warning';
    this.exclamation.position.y = 2.5 + Math.sin(time * 12) * 0.12;

    state.showers.booths.forEach((booth, i) => {
      const view = this.room.booths[i];
      const busy = booth.occupant !== 'none';
      view.lamp.material.color.setHex(busy ? LAMP_BUSY : LAMP_FREE);
      view.steam.visible = busy;
      view.steam.children.forEach((puff, j) => {
        puff.position.y = (puff.userData.baseY as number) + Math.sin(time * 2 + j * 1.7) * 0.12;
      });
    });

    this.sock.visible = !state.sock.found;
    this.bag.visible = !state.tasks.grabBag;
    this.stick.visible = !state.tasks.grabBag;

    // Pilen göms vid dörren när det knackar eller föräldern står där: annars krockar den
    // med utropstecknet och förälderns huvud, och spelaren ska ändå inte gå dit just då.
    const target = guideTarget(state);
    this.arrow.visible = target !== null && !(target === DOOR && parentPhase !== 'away');
    if (target) {
      this.arrow.position.set(target.x, 2.1 + Math.sin(time * 5) * 0.18, target.z);
      this.arrow.rotation.y = time * 2;
    }
  }
}
