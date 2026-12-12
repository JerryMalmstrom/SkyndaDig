import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Rundade grundformer. Geometrier delas mellan alla figurer och föremål som har samma mått,
// så att sex figurer inte kostar sex gånger så mycket minne.

const cache = new Map<string, THREE.BufferGeometry>();

function shared(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let geometry = cache.get(key);
  if (!geometry) {
    geometry = build();
    cache.set(key, geometry);
  }
  return geometry;
}

/** Stående kapsel. `height` är hela höjden, inklusive de runda ändarna. */
export function capsule(radius: number, height: number): THREE.BufferGeometry {
  return shared(`capsule:${radius}:${height}`, () =>
    new THREE.CapsuleGeometry(radius, Math.max(0, height - 2 * radius), 3, 8),
  );
}

export function ball(radius: number): THREE.BufferGeometry {
  return shared(`ball:${radius}`, () => new THREE.SphereGeometry(radius, 12, 8));
}

/** Övre halvan av ett klot: hår, hjälm och mössa. */
export function dome(radius: number): THREE.BufferGeometry {
  return shared(`dome:${radius}`, () =>
    new THREE.SphereGeometry(radius, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  );
}

/** Låda med avrundade kanter. Små lådor får enklare kanter: skillnaden syns inte i spelet. */
export function roundedBox(width: number, height: number, depth: number, radius: number): THREE.BufferGeometry {
  const segments = Math.max(width, height, depth) < 0.35 ? 1 : 2;
  return shared(`box:${width}:${height}:${depth}:${radius}`, () =>
    new RoundedBoxGeometry(
      width,
      height,
      depth,
      segments,
      Math.min(radius, width / 2, height / 2, depth / 2),
    ),
  );
}

/** Rör eller kon: olika radie upptill och nedtill. */
export function tube(top: number, bottom: number, height: number, open = false): THREE.BufferGeometry {
  return shared(`tube:${top}:${bottom}:${height}:${open}`, () =>
    new THREE.CylinderGeometry(top, bottom, height, 14, 1, open),
  );
}

export type Part = THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;

/** En del med eget material (färgen byts när figuren byter kläder) som kastar skugga. */
export function part(geometry: THREE.BufferGeometry, color: number, name = ''): Part {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color }));
  mesh.name = name;
  mesh.castShadow = true;
  return mesh;
}
