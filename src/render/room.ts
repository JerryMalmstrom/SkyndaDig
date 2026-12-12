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

export interface BoothView {
  lamp: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  steam: THREE.Group;
}

export interface RoomView {
  group: THREE.Group;
  booths: BoothView[];
}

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
};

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
  group.add(boxOnRect(rect, 0.41, 0.08, COLORS.wood));
  const inset: Rect = {
    minX: rect.minX + 0.15,
    maxX: rect.maxX - 0.15,
    minZ: rect.minZ + 0.2,
    maxZ: rect.maxZ - 0.2,
  };
  group.add(boxOnRect(inset, 0, 0.41, COLORS.benchBase));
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
  const door = box(0.08, 1.9, 1.62, COLORS.boothDoor);
  door.position.set(5.84, 1.05, z);
  group.add(door);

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

  return { group, view: { lamp, steam } };
}

export function buildRoom(): RoomView {
  const group = new THREE.Group();

  group.add(floorPlane(ROOM, 0, COLORS.floor));
  group.add(floorPlane({ ...ROOM, minX: SHOWER_ZONE_X }, 0.005, COLORS.showerFloor));
  group.add(buildWalls());
  group.add(boxOnRect(PARTITION, 0, 2.0, COLORS.tile));
  group.add(buildBench(BENCH_NORTH));
  group.add(buildBench(BENCH_SOUTH));

  // Krokar ovanför norra bänken.
  const rail = box(BENCH_NORTH.maxX - BENCH_NORTH.minX, 0.08, 0.06, COLORS.hooks);
  rail.position.set((BENCH_NORTH.minX + BENCH_NORTH.maxX) / 2, 1.7, ROOM.minZ + 0.03);
  group.add(rail);

  // Spelarens egen plats: en färgad dyna på bänken och en skylt på väggen.
  const cushion = box(1.1, 0.04, 0.6, COLORS.mySpot);
  cushion.position.set(SPOT.x, 0.51, (BENCH_NORTH.minZ + BENCH_NORTH.maxZ) / 2);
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

  return { group, booths };
}
