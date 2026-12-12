import * as THREE from 'three';
import { CONFIG } from '../config';
import type { GameState } from '../sim/game';
import { guideTarget } from '../sim/guide';
import { BAG, BENCH_NORTH, BENCH_SOUTH, DOOR, PARENT_POS, ROOM, SPOT, TRUNK } from '../sim/layout';
import type { Outfit } from '../sim/tasks';
import { playerFrame, REACTION_SECONDS, type Reaction } from './activity';
import { createCharacter, type CharacterView } from './characters';
import { NUDGE_SECONDS, sitPose, smooth, standPose, talkPose, walkPose } from './poses';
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
  openTrunk,
} from './props';
import { buildRoom, CURTAIN_OPEN, SPLASH_COLD, SPLASH_WARM, type RoomView } from './room';

/** Hur fort draperiet glider mot sitt läge (per sekund): 95 % av vägen på en kvarts sekund. */
const CURTAIN_RATE = 12;
/** Längsta tid som en bildruta får räknas som, så att draperiet inte hoppar efter ett uppehåll. */
const MAX_FRAME_SECONDS = 0.1;

const LAMP_FREE = 0x22c55e;
const LAMP_BUSY = 0xef4444;

/** Lagkamrater som bara sitter på bänkarna som dekoration. */
const SEATED: ReadonlyArray<{ x: number; north: boolean; outfit: Outfit; jersey: number; hair: number }> = [
  { x: -3, north: true, outfit: 'gear', jersey: 0x16a34a, hair: 0x78350f },
  { x: 1, north: false, outfit: 'clothes', jersey: 0x16a34a, hair: 0x111827 },
  { x: -5, north: false, outfit: 'baseLayer', jersey: 0x16a34a, hair: 0xfcd34d },
];

/** Ritar spelets tillstånd i 3D. Läser bara simuleringen, ändrar den aldrig. */
/** Duschens temperatur (0–1) under vilken det är så kallt att båset skakar: kallaste femtedelen. */
export const COLD_LEVEL = 0.2;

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
  private readonly trunk: THREE.Group;
  private readonly seated: CharacterView[] = [];
  private readonly puddles = new THREE.Group();
  /** Reaktionen efter senaste genomsökningen, och när den började. */
  private reaction: { kind: Reaction['kind']; since: number } | null = null;
  /** När det senaste trycket, den senaste träffen och den senaste missen i ett moment kom. */
  private nudges: { step: number | null; hit: number | null; miss: number | null } = {
    step: null,
    hit: null,
    miss: null,
  };
  /** Åt vilket håll rycket för det senaste trycket går. Växlar för vartannat tryck. */
  private stepSide: 1 | -1 = 1;
  /** Tiden vid förra anropet till `sync`, eller null om inget har ritats sedan `reset`. */
  private lastTime: number | null = null;

  constructor(scene: THREE.Scene) {
    this.room = buildRoom();
    scene.add(this.room.group, this.puddles);

    this.player = createCharacter({ jersey: 0x2563eb, hair: 0x92400e, hoodie: 0xf59e0b });
    this.chatty = createCharacter({
      jersey: 0x16a34a,
      hair: 0xdc2626,
      hoodie: 0x16a34a,
      accessory: 'cap',
    });
    this.chatty.setOutfit('clothes');
    this.parent = createCharacter({
      jersey: 0x7c3aed,
      hair: 0x374151,
      hoodie: 0x7c3aed,
      scale: 1.25,
      accessory: 'collar',
    });
    this.parent.setOutfit('clothes');
    this.parent.group.position.set(PARENT_POS.x, 0, PARENT_POS.z);
    this.parent.group.rotation.y = Math.PI / 2;
    scene.add(this.player.group, this.chatty.group, this.parent.group);

    for (const mate of SEATED) {
      const character = createCharacter({ jersey: mate.jersey, hair: mate.hair, hoodie: 0x0891b2 });
      character.setOutfit(mate.outfit);
      const bench = mate.north ? BENCH_NORTH : BENCH_SOUTH;
      character.group.position.set(mate.x, 0, (bench.minZ + bench.maxZ) / 2);
      character.group.rotation.y = mate.north ? 0 : Math.PI;
      scene.add(character.group);
      this.seated.push(character);
    }

    this.trunk = createTrunk(0x1d4ed8);
    this.trunk.position.set(TRUNK.x, 0, TRUNK.z - 0.25);
    this.bag = createBag(0xf59e0b);
    this.bag.position.set(BAG.x, 0, BAG.z - 0.25);
    this.stick = createStick();
    this.stick.position.set(SPOT.x + 0.7, 0, BENCH_NORTH.maxZ + 0.05);
    scene.add(this.trunk, this.bag, this.stick);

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
    this.reaction = null;
    this.nudges = { step: null, hit: null, miss: null };
    this.stepSide = 1;
    // Draperierna ställs direkt i rundans läge: de ska inte glida dit i första bildrutan.
    state.showers.booths.forEach((booth, i) => {
      this.room.booths[i].curtain.scale.z = booth.occupant !== 'none' ? 1 : CURTAIN_OPEN;
    });
    this.lastTime = null;
  }

  sync(state: GameState, time: number): void {
    const playing = state.phase === 'playing';
    // Tiden sedan förra bildrutan. Står tiden still eller går bakåt (ny runda) rör sig inget.
    const dt =
      this.lastTime === null ? 0 : Math.min(MAX_FRAME_SECONDS, Math.max(0, time - this.lastTime));
    this.lastTime = time;

    // Efter en genomsökning reagerar spelaren en kort stund: axelryckning eller strumpan i luften.
    // Händelserna läses bara medan rundan pågår: efteråt står simuleringen still, och då ligger
    // den sista bildrutans händelser kvar och skulle väcka reaktionen om och om igen.
    if (playing) {
      for (const event of state.events) {
        if (event.type === 'searchedEmpty') this.reaction = { kind: 'shrug', since: time };
        if (event.type === 'sockFound') this.reaction = { kind: 'holdUp', since: time };
        // Trycken i momenten ger korta ryck, på samma sätt.
        if (event.type === 'miniStep') {
          this.nudges.step = time;
          this.stepSide = this.stepSide === 1 ? -1 : 1;
        }
        if (event.type === 'miniHit') this.nudges.hit = time;
        if (event.type === 'miniMiss') this.nudges.miss = time;
      }
    }
    const age = (since: number | null): number | null => {
      if (since === null) return null;
      const passed = time - since;
      // Går tiden bakåt eller är rycket över finns inget att visa.
      return passed >= 0 && passed < NUDGE_SECONDS ? passed : null;
    };
    const nudge = {
      step: age(this.nudges.step),
      stepSide: this.stepSide,
      hit: age(this.nudges.hit),
      miss: age(this.nudges.miss),
    };
    if (this.reaction && time - this.reaction.since >= REACTION_SECONDS) this.reaction = null;
    const reaction: Reaction | null = this.reaction
      ? { kind: this.reaction.kind, age: time - this.reaction.since }
      : null;

    const p = state.player;
    const frame = playerFrame(state, time, this.player.palette, reaction, nudge);
    this.player.group.visible = frame.visible;
    this.player.group.position.set(p.pos.x, 0, p.pos.z);
    this.player.group.rotation.y = p.facing;
    // Klädseln sätts före posen: i handduk hålls posen innanför handduken.
    this.player.setLook(frame.look);
    this.player.setPose(frame.pose);
    this.player.setCarry(frame.carry);

    // Trunkens lock står öppet medan spelaren packar.
    const packing = frame.activity.kind === 'packTrunk' ? frame.activity.progress : 0;
    openTrunk(this.trunk, smooth(Math.min(packing, 1 - packing) * 6));

    const c = state.chatty;
    this.chatty.group.position.set(c.pos.x, 0, c.pos.z);
    this.chatty.group.rotation.y = c.facing;
    if (playing && c.phase === 'talking') this.chatty.setPose(talkPose(time));
    else if (playing && c.moving) this.chatty.setPose(walkPose(time, false));
    else this.chatty.setPose(standPose(time + 1.3));

    this.seated.forEach((character, i) => character.setPose(sitPose(time, i)));

    const parentPhase = state.parent.phase;
    this.parent.group.visible = playing && (parentPhase === 'watching' || parentPhase === 'talking');
    this.parent.setPose(parentPhase === 'talking' ? talkPose(time) : standPose(time + 0.7));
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
      // Draperiet glider för när båset blir upptaget och undan när det blir ledigt.
      const wanted = busy ? 1 : CURTAIN_OPEN;
      // Andelen av vägen som hinns på `dt` beror bara på tiden, inte på bildfrekvensen.
      view.curtain.scale.z += (wanted - view.curtain.scale.z) * (1 - Math.exp(-CURTAIN_RATE * dt));
      view.splash.visible = busy;
      view.splash.children.forEach((drop) => {
        drop.position.y = 2.25 + Math.abs(Math.sin(time * 7 + (drop.userData.phase as number))) * 0.3;
      });
      // Kallt vatten: spelarens bås skakar och stänket blir blått så länge temperaturen
      // ligger i mätarens kalla ände, t.ex. efter att kallvattnet har slagit till.
      const mini = state.action.mini;
      const cold = p.inBooth === i && mini?.kind === 'balance' && mini.level < COLD_LEVEL;
      view.splashMaterial.color.setHex(cold ? SPLASH_COLD : SPLASH_WARM);
      view.group.position.x = cold ? Math.sin(time * 45) * 0.025 : 0;
    });

    // Väggklockan går ett varv på en runda.
    const total = state.elapsed + state.timeLeft;
    this.room.clockHand.rotation.z = total > 0 ? (-state.elapsed / total) * Math.PI * 2 : 0;

    this.sock.visible = !state.sock.found;
    // Väskan och klubban står kvar tills spelaren bär dem.
    this.bag.visible = !frame.carry.bag;
    this.stick.visible = !frame.carry.bag;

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
