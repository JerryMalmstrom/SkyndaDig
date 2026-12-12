import * as THREE from 'three';
import {
  BENCH_NORTH,
  BENCH_SOUTH,
  BOOTH_Z,
  DOOR,
  PARTITION,
  ROOM,
  SHOWER_ZONE_X,
  SPOT,
} from '../sim/layout';
import type { Rect } from '../sim/types';
import { ball, dome, part, roundedBox, tube } from './shapes';

export interface BoothView {
  /** Hela båset. Skakar till när vattnet blir kallt. */
  group: THREE.Group;
  lamp: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  steam: THREE.Group;
  /** Draperiet för öppningen. `scale.z` 1 = fördraget, mindre = draget åt sidan. */
  curtain: THREE.Group;
  /** Vattenstänk ovanför väggen, och materialet de delar (färgen byts vid kallt vatten). */
  splash: THREE.Group;
  splashMaterial: THREE.MeshBasicMaterial;
}

export interface RoomView {
  group: THREE.Group;
  booths: BoothView[];
  /** Väggklockans visare. Vrids runt z: ett varv är hela rundan. */
  clockHand: THREE.Group;
}

/** Hur mycket av öppningen draperiet täcker när båset är ledigt. */
export const CURTAIN_OPEN = 0.22;

const WALL_HEIGHT = 2.6;
const WALL_THICKNESS = 0.2;

/** Rummets yttermått med väggar: det som kameran ska få med i bild. */
export const ROOM_BOUNDS = {
  minX: ROOM.minX - WALL_THICKNESS,
  maxX: ROOM.maxX + WALL_THICKNESS,
  minY: 0,
  maxY: WALL_HEIGHT,
  minZ: ROOM.minZ - WALL_THICKNESS,
  maxZ: ROOM.maxZ + WALL_THICKNESS,
} as const;
const DOOR_HALF_WIDTH = 0.7;

const COLORS = {
  floor: 0xdbe4ee,
  showerFloor: 0xb6dff0,
  wall: 0xf1f5f9,
  tile: 0x7dd3fc,
  wood: 0xb45309,
  benchBase: 0x475569,
  mySpot: 0xf59e0b,
  booth: 0x0e7490,
  boothDoor: 0x155e75,
  doorway: 0x0f172a,
  exitSign: 0x16a34a,
  hooks: 0x64748b,
  grout: 0x8fc3d8,
  curtain: 0xe0f2fe,
  chrome: 0xcbd5e1,
};

/** Stänkens färg: vanligt varmt vatten och kallt vatten. */
export const SPLASH_WARM = 0xbae6fd;
export const SPLASH_COLD = 0x2563eb;

export function box(width: number, height: number, depth: number, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** En låda som täcker en rektangel på golvet, från y0 och `height` uppåt. */
function boxOnRect(rect: Rect, y0: number, height: number, color: number): THREE.Mesh {
  const mesh = box(rect.maxX - rect.minX, height, rect.maxZ - rect.minZ, color);
  mesh.position.set((rect.minX + rect.maxX) / 2, y0 + height / 2, (rect.minZ + rect.maxZ) / 2);
  return mesh;
}

function floorPlane(rect: Rect, y: number, color: number): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(rect.maxX - rect.minX, rect.maxZ - rect.minZ),
    new THREE.MeshLambertMaterial({ color }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((rect.minX + rect.maxX) / 2, y, (rect.minZ + rect.maxZ) / 2);
  mesh.receiveShadow = true;
  return mesh;
}

function buildBench(rect: Rect): THREE.Group {
  const group = new THREE.Group();
  const width = rect.maxX - rect.minX;
  const depth = rect.maxZ - rect.minZ;
  const centerX = (rect.minX + rect.maxX) / 2;
  const centerZ = (rect.minZ + rect.maxZ) / 2;
  // Sitsen: tre ribbor med mjuka kanter.
  for (const offset of [-1, 0, 1]) {
    const slat = part(roundedBox(width, 0.07, depth / 3 - 0.02, 0.03), COLORS.wood, 'ribba');
    slat.position.set(centerX, 0.455, centerZ + (offset * depth) / 3);
    slat.receiveShadow = true;
    group.add(slat);
  }
  const inset: Rect = {
    minX: rect.minX + 0.15,
    maxX: rect.maxX - 0.15,
    minZ: rect.minZ + 0.2,
    maxZ: rect.maxZ - 0.2,
  };
  group.add(boxOnRect(inset, 0, 0.41, COLORS.benchBase));
  return group;
}

/** Tunna fogar som ger kakelmönster på en yta. `across` är ytans andra riktning. */
function groutLines(
  from: number,
  to: number,
  step: number,
  place: (line: THREE.Mesh, at: number) => void,
  size: [number, number, number],
): THREE.Group {
  const group = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ color: COLORS.grout });
  const geometry = new THREE.BoxGeometry(...size);
  for (let at = from + step; at < to - 1e-6; at += step) {
    const line = new THREE.Mesh(geometry, material);
    place(line, at);
    group.add(line);
  }
  return group;
}

/** Kakel i duschdelen: fogar på golvet och på östra väggen. */
function buildTiles(): THREE.Group {
  const group = new THREE.Group();
  const depth = ROOM.maxZ - ROOM.minZ;
  const width = ROOM.maxX - SHOWER_ZONE_X;
  const midX = (SHOWER_ZONE_X + ROOM.maxX) / 2;
  group.add(
    groutLines(SHOWER_ZONE_X, ROOM.maxX, 0.75, (line, x) => line.position.set(x, 0.007, 0), [0.03, 0.004, depth]),
    groutLines(ROOM.minZ, ROOM.maxZ, 0.75, (line, z) => line.position.set(midX, 0.007, z), [width, 0.004, 0.03]),
    groutLines(0, WALL_HEIGHT, 0.65, (line, y) => line.position.set(ROOM.maxX - 0.003, y, 0), [0.006, 0.03, depth]),
  );
  // Golvbrunn.
  const drain = new THREE.Mesh(
    new THREE.CircleGeometry(0.16, 16),
    new THREE.MeshLambertMaterial({ color: 0x475569 }),
  );
  drain.rotation.x = -Math.PI / 2;
  drain.position.set(4.9, 0.009, 3.4);
  group.add(drain);
  return group;
}

/** Krokar ovanför norra bänken, med jackor och ett par hjälmar på hyllan. */
function buildHooks(): THREE.Group {
  const group = new THREE.Group();
  const rail = part(
    roundedBox(BENCH_NORTH.maxX - BENCH_NORTH.minX, 0.08, 0.06, 0.02),
    COLORS.hooks,
    'kroklist',
  );
  rail.position.set((BENCH_NORTH.minX + BENCH_NORTH.maxX) / 2, 1.7, ROOM.minZ + 0.03);
  group.add(rail);
  for (let x = BENCH_NORTH.minX + 0.5; x < BENCH_NORTH.maxX; x += 1) {
    const hook = part(ball(0.045), COLORS.chrome, 'krok');
    hook.position.set(x, 1.66, ROOM.minZ + 0.09);
    group.add(hook);
  }
  // Jackor hänger där ingen sitter och inte vid spelarens plats.
  const jackets: Array<[number, number]> = [
    [-5.5, 0xdc2626],
    [-1.5, 0x0891b2],
    [2.5, 0x7c3aed],
  ];
  for (const [x, color] of jackets) {
    const jacket = part(roundedBox(0.46, 0.62, 0.12, 0.06), color, 'jacka');
    jacket.position.set(x, 1.32, ROOM.minZ + 0.1);
    group.add(jacket);
  }
  for (const [x, color] of [[-4.5, 0x16a34a], [1.5, 0x16a34a]] as Array<[number, number]>) {
    const helmet = part(dome(0.2), color, 'hjälm på hyllan');
    helmet.position.set(x, 1.74, ROOM.minZ + 0.2);
    group.add(helmet);
  }
  return group;
}

/** Väggklocka. Visaren går ett varv på en runda. */
function buildClock(): { group: THREE.Group; hand: THREE.Group } {
  const group = new THREE.Group();
  group.position.set(-5.2, 2.15, ROOM.minZ + 0.02);
  const rim = new THREE.Mesh(
    new THREE.CircleGeometry(0.3, 24),
    new THREE.MeshLambertMaterial({ color: 0x334155 }),
  );
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.26, 24),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
  );
  face.position.z = 0.005;
  const hand = new THREE.Group();
  hand.name = 'klockvisare';
  hand.position.z = 0.012;
  const pointer = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.22, 0.008),
    new THREE.MeshLambertMaterial({ color: 0xdc2626 }),
  );
  pointer.position.y = 0.1;
  hand.add(pointer);
  group.add(rim, face, hand);
  return { group, hand };
}

/** Ett par skor som står intill bänken. */
function buildShoes(x: number, z: number, color: number): THREE.Group {
  const group = new THREE.Group();
  for (const dx of [-0.1, 0.1]) {
    const shoe = part(roundedBox(0.13, 0.1, 0.27, 0.04), color, 'sko');
    shoe.position.set(x + dx, 0.05, z);
    group.add(shoe);
  }
  return group;
}

function buildWalls(): THREE.Group {
  const group = new THREE.Group();
  const width = ROOM.maxX - ROOM.minX;
  const depth = ROOM.maxZ - ROOM.minZ;

  const north = box(width + WALL_THICKNESS * 2, WALL_HEIGHT, WALL_THICKNESS, COLORS.wall);
  north.position.set(0, WALL_HEIGHT / 2, ROOM.minZ - WALL_THICKNESS / 2);
  group.add(north);

  const east = box(WALL_THICKNESS, WALL_HEIGHT, depth, COLORS.tile);
  east.position.set(ROOM.maxX + WALL_THICKNESS / 2, WALL_HEIGHT / 2, 0);
  group.add(east);

  // Västra väggen har en dörröppning mitt på.
  const westX = ROOM.minX - WALL_THICKNESS / 2;
  const segmentLength = depth / 2 - DOOR_HALF_WIDTH;
  for (const side of [-1, 1]) {
    const segment = box(WALL_THICKNESS, WALL_HEIGHT, segmentLength, COLORS.wall);
    segment.position.set(westX, WALL_HEIGHT / 2, side * (DOOR_HALF_WIDTH + segmentLength / 2));
    group.add(segment);
  }
  const lintel = box(WALL_THICKNESS, 0.5, DOOR_HALF_WIDTH * 2, COLORS.wall);
  lintel.position.set(westX, WALL_HEIGHT - 0.25, DOOR.z);
  group.add(lintel);
  const doorway = box(0.05, WALL_HEIGHT - 0.5, DOOR_HALF_WIDTH * 2, COLORS.doorway);
  doorway.position.set(westX - 0.1, (WALL_HEIGHT - 0.5) / 2, DOOR.z);
  group.add(doorway);
  const exitSign = box(0.06, 0.22, 0.6, COLORS.exitSign);
  exitSign.position.set(ROOM.minX + 0.04, WALL_HEIGHT - 0.25, DOOR.z);
  group.add(exitSign);

  return group;
}

function buildBooth(z: number): { group: THREE.Group; view: BoothView } {
  const group = new THREE.Group();
  for (const side of [-1, 1]) {
    const wall = box(1.2, 2.2, 0.08, COLORS.booth);
    wall.position.set(6.4, 1.1, z + side * 0.85);
    group.add(wall);
  }
  // Draperiet hänger i ena kanten av öppningen och dras för när någon duschar.
  const curtain = new THREE.Group();
  curtain.name = 'draperi';
  curtain.position.set(5.84, 0, z - 0.81);
  const cloth = part(roundedBox(0.06, 1.8, 1.62, 0.03), COLORS.curtain, 'draperityg');
  cloth.position.set(0, 1.05, 0.81);
  curtain.add(cloth);
  curtain.scale.z = CURTAIN_OPEN;
  const rod = part(tube(0.025, 0.025, 1.7), COLORS.chrome, 'draperistång');
  rod.rotation.x = Math.PI / 2;
  rod.position.set(5.84, 1.98, z);
  // Duschmunstycke på bakväggen.
  const pipe = part(tube(0.03, 0.03, 0.5), COLORS.chrome, 'duschrör');
  pipe.rotation.z = Math.PI / 2;
  pipe.position.set(6.75, 2.05, z);
  const head = part(tube(0.05, 0.11, 0.08), COLORS.chrome, 'duschmunstycke');
  head.position.set(6.5, 2.0, z);
  group.add(curtain, rod, pipe, head);

  // Vattenstänk som hoppar ovanför väggen när någon duschar.
  const splash = new THREE.Group();
  const splashMaterial = new THREE.MeshBasicMaterial({ color: SPLASH_WARM });
  for (let i = 0; i < 6; i++) {
    const drop = new THREE.Mesh(ball(0.05), splashMaterial);
    drop.position.set(6.1 + (i % 3) * 0.25, 2.25, z - 0.4 + (i % 2) * 0.5 + i * 0.05);
    drop.userData.phase = i * 1.1;
    splash.add(drop);
  }
  splash.visible = false;
  group.add(splash);

  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0x22c55e }),
  );
  lamp.position.set(5.8, 2.2, z);
  group.add(lamp);

  const steam = new THREE.Group();
  const steamMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.65,
    // Ångmolnen ska inte släcka varandra eller annat genomskinligt bakom dem.
    depthWrite: false,
  });
  const puffs: Array<[number, number, number, number]> = [
    [6.2, 2.5, -0.3, 0.3],
    [6.5, 2.7, 0.2, 0.36],
    [6.3, 2.95, 0.05, 0.28],
    [6.65, 2.45, -0.1, 0.24],
  ];
  for (const [x, y, dz, radius] of puffs) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), steamMaterial);
    puff.position.set(x, y, z + dz);
    puff.userData.baseY = y;
    steam.add(puff);
  }
  steam.visible = false;
  group.add(steam);

  return { group, view: { group, lamp, steam, curtain, splash, splashMaterial } };
}

export function buildRoom(): RoomView {
  const group = new THREE.Group();

  group.add(floorPlane(ROOM, 0, COLORS.floor));
  group.add(floorPlane({ ...ROOM, minX: SHOWER_ZONE_X }, 0.005, COLORS.showerFloor));
  group.add(buildWalls());
  group.add(boxOnRect(PARTITION, 0, 2.0, COLORS.tile));
  group.add(buildBench(BENCH_NORTH));
  group.add(buildBench(BENCH_SOUTH));

  group.add(buildHooks(), buildTiles());
  const clock = buildClock();
  group.add(clock.group);
  // Skor intill norra bänken, där ingen uppgift utförs. Inga röda: strumpan som ska hittas är
  // röd, och ett av gömställena ligger strax intill.
  group.add(buildShoes(-2.4, BENCH_NORTH.maxZ + 0.16, 0x0f172a), buildShoes(2.4, BENCH_NORTH.maxZ + 0.16, 0x0891b2));

  // Spelarens egen plats: en färgad dyna på bänken och en skylt på väggen.
  const cushion = part(roundedBox(1.1, 0.06, 0.6, 0.03), COLORS.mySpot, 'dyna');
  cushion.position.set(SPOT.x, 0.515, (BENCH_NORTH.minZ + BENCH_NORTH.maxZ) / 2);
  group.add(cushion);
  const sign = box(0.5, 0.3, 0.04, COLORS.mySpot);
  sign.position.set(SPOT.x, 2.05, ROOM.minZ + 0.02);
  group.add(sign);

  const booths: BoothView[] = [];
  for (const z of BOOTH_Z) {
    const booth = buildBooth(z);
    group.add(booth.group);
    booths.push(booth.view);
  }

  return { group, booths, clockHand: clock.hand };
}
