import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createCharacter, slipAmount } from '../src/render/characters';

const OPTIONS = { jersey: 0x2563eb, hair: 0x92400e };

function boundsOf(root: THREE.Object3D, name: string): THREE.Box3 {
  const object = root.getObjectByName(name);
  if (!object) throw new Error(`figuren saknar delen ${name}`);
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(object);
}

describe('figurens klädsel', () => {
  it('handduken räcker från bröstet ned till knäna', () => {
    const character = createCharacter(OPTIONS);
    character.setOutfit('towel');
    const towel = boundsOf(character.group, 'handduk');
    const torso = boundsOf(character.group, 'bål');
    const leg = boundsOf(character.group, 'ben');
    const knee = (leg.min.y + leg.max.y) / 2;
    expect(character.group.getObjectByName('handduk')?.visible).toBe(true);
    expect(towel.min.y).toBeLessThanOrEqual(knee + 1e-6);
    expect(towel.min.y).toBeGreaterThan(0.1);
    expect(towel.max.y).toBeGreaterThanOrEqual(torso.max.y);
    expect(towel.max.y).toBeLessThan(torso.max.y + 0.03);
    // Handduken ska gå runt hela kroppen.
    expect(towel.min.x).toBeLessThan(torso.min.x);
    expect(towel.max.x).toBeGreaterThan(torso.max.x);
    expect(towel.max.z).toBeGreaterThan(torso.max.z);
    expect(towel.min.z).toBeLessThan(torso.min.z);
  });

  it('handduken syns bara i handduksläget', () => {
    const character = createCharacter(OPTIONS);
    for (const outfit of ['gear', 'baseLayer', 'clothes'] as const) {
      character.setOutfit(outfit);
      expect(character.group.getObjectByName('handduk')?.visible).toBe(false);
    }
  });

  it('hjälmen täcker inte ögonen', () => {
    const character = createCharacter(OPTIONS);
    character.setOutfit('gear');
    const helmet = character.group.getObjectByName('hjälm');
    expect(helmet?.visible).toBe(true);
    const head = boundsOf(character.group, 'huvud');
    const whole = boundsOf(character.group, 'hjälm');
    // Hjälmen sitter på huvudet …
    expect(whole.max.y).toBeGreaterThan(head.max.y);
    expect(whole.min.y).toBeLessThan(head.max.y);

    const pieces: THREE.Box3[] = [];
    helmet?.traverse((object) => {
      if (object instanceof THREE.Mesh) pieces.push(new THREE.Box3().setFromObject(object));
    });
    expect(pieces.length).toBeGreaterThan(0);
    for (const name of ['vänster öga', 'höger öga']) {
      const eye = boundsOf(character.group, name);
      for (const piece of pieces) {
        expect(piece.intersectsBox(eye), name).toBe(false);
        // … men ingen del av den sticker fram framför ögonen. Kameran tittar snett
        // uppifrån, så även en skärm ovanför ögonen skulle skymma dem.
        const besideEye = piece.min.x < eye.max.x && piece.max.x > eye.min.x;
        expect(besideEye && piece.max.z > eye.max.z, name).toBe(false);
      }
    }
  });

  it('hjälmen syns bara med utrustningen på', () => {
    const character = createCharacter(OPTIONS);
    for (const outfit of ['baseLayer', 'towel', 'clothes'] as const) {
      character.setOutfit(outfit);
      expect(character.group.getObjectByName('hjälm')?.visible).toBe(false);
    }
  });

  it('i handduk tar figuren så korta steg att låren stannar innanför handduken', () => {
    const character = createCharacter(OPTIONS);
    character.setOutfit('towel');
    const towel = boundsOf(character.group, 'handduk');
    const leg = character.group.getObjectByName('ben');
    if (!leg) throw new Error('figuren saknar ben');
    const size = new THREE.Vector3();
    new THREE.Box3().setFromObject(leg).getSize(size);
    let moved = false;
    // Gå igenom ett helt steg och följ benets framkant och bakkant i knähöjd.
    for (let time = 0; time < 0.6; time += 0.01) {
      character.animate(time, true);
      character.group.updateMatrixWorld(true);
      const angle = leg.parent!.rotation.x;
      if (angle !== 0) moved = true;
      const hip = leg.parent!.position.y;
      const drop = hip - towel.min.y;
      const reach = Math.abs(drop * Math.tan(angle)) + size.z / 2 / Math.cos(angle);
      expect(reach).toBeLessThanOrEqual(towel.max.z + 1e-6);
    }
    expect(moved).toBe(true);
  });
});

describe('slipAmount', () => {
  const total = 1.5;

  it('börjar stående och tippar ned på ungefär 0,2 sekunder', () => {
    expect(slipAmount(total, total)).toBe(0);
    expect(slipAmount(total - 0.1, total)).toBeGreaterThan(0);
    expect(slipAmount(total - 0.1, total)).toBeLessThan(1);
    expect(slipAmount(total - 0.2, total)).toBeCloseTo(1);
  });

  it('ligger ned i mitten av halkningen', () => {
    expect(slipAmount(1, total)).toBe(1);
    expect(slipAmount(0.5, total)).toBe(1);
  });

  it('reser sig i slutet', () => {
    expect(slipAmount(0.2, total)).toBeCloseTo(1);
    expect(slipAmount(0.1, total)).toBeGreaterThan(0);
    expect(slipAmount(0.1, total)).toBeLessThan(1);
    expect(slipAmount(0, total)).toBe(0);
  });

  it('håller sig mellan 0 och 1 även för konstiga värden', () => {
    for (const left of [-1, 0, 0.05, 0.75, 1.5, 3]) {
      const amount = slipAmount(left, total);
      expect(amount).toBeGreaterThanOrEqual(0);
      expect(amount).toBeLessThanOrEqual(1);
    }
  });
});

describe('figurens poser', () => {
  it('halkposen tippar figuren gradvis ned på rygg', () => {
    const character = createCharacter(OPTIONS);
    const body = character.group.children[0];
    character.setPose('slip', 0.5);
    const halfway = body.rotation.x;
    expect(halfway).toBeLessThan(0);
    expect(halfway).toBeGreaterThan(-Math.PI / 2);
    character.setPose('slip', 1);
    expect(body.rotation.x).toBeCloseTo(-Math.PI / 2);
    character.setPose('stand');
    expect(body.rotation.x).toBe(0);
    expect(body.position.y).toBe(0);
  });
});
