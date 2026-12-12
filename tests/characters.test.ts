import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createCharacter, EMPTY_HANDS, SKIN } from '../src/render/characters';
import {
  dressLook,
  DRESS_STEPS,
  lookFor,
  TOWEL,
  undressLook,
  UNDRESS_STEPS,
  type Palette,
} from '../src/render/outfits';
import {
  ACTIVITY_KINDS,
  activityPose,
  caughtPose,
  pose,
  sitPose,
  slipPose,
  standPose,
  talkPose,
  walkPose,
  type Pose,
} from '../src/render/poses';
import { buildRig } from '../src/render/rig';
import { ball, part } from '../src/render/shapes';
import type { Outfit } from '../src/sim/tasks';
import { coreParts, isDrawn, isSkinColored, looksLikeSkin, nakedParts, named } from './clothing';

const OUTFITS: readonly Outfit[] = ['gear', 'baseLayer', 'towel', 'clothes'];
const PALETTE: Palette = { jersey: 0x2563eb, hoodie: 0xf59e0b, skin: SKIN };

const newCharacter = () => createCharacter({ jersey: 0x2563eb, hair: 0x92400e, hoodie: 0xf59e0b });

/**
 * Framsteg att pröva i ett ombyte: jämna steg om 0,01 och dessutom varje tröskel med ett
 * hårstrå före och efter, så att ett plagg som byts en aning för tidigt eller sent märks.
 */
function progressSteps(thresholds: Readonly<Record<string, number>>): number[] {
  const steps: number[] = [];
  for (let i = 0; i <= 100; i++) steps.push(i / 100);
  for (const at of Object.values(thresholds)) steps.push(at - 0.0001, at, at + 0.0001);
  return steps.sort((a, b) => a - b);
}

/** Varje pose figuren kan hamna i, med ett namn för felmeddelanden. */
function everyPose(): Array<[string, Pose]> {
  const poses: Array<[string, Pose]> = [];
  for (let time = 0; time < 2; time += 0.05) {
    poses.push([`står ${time.toFixed(2)}`, standPose(time)]);
    poses.push([`går ${time.toFixed(2)}`, walkPose(time, false)]);
    poses.push([`springer ${time.toFixed(2)}`, walkPose(time, true)]);
    poses.push([`pratar ${time.toFixed(2)}`, talkPose(time)]);
    poses.push([`påkommen ${time.toFixed(2)}`, caughtPose(time)]);
    for (const variant of [0, 1, 2]) {
      poses.push([`sitter ${variant} ${time.toFixed(2)}`, sitPose(time, variant)]);
    }
  }
  for (let amount = 0; amount <= 1.001; amount += 0.1) {
    for (const time of [0, 0.03, 0.07]) {
      poses.push([`halkar ${amount.toFixed(1)}`, slipPose(amount, time)]);
    }
  }
  for (const kind of ACTIVITY_KINDS) {
    for (let progress = 0; progress <= 1.001; progress += 0.05) {
      for (const time of [0, 0.11, 0.23]) {
        poses.push([`${kind} ${progress.toFixed(2)}`, activityPose(kind, progress, time)]);
      }
    }
  }
  return poses;
}

describe('figurens klädsel', () => {
  it('är påklädd direkt när den skapas', () => {
    expect(nakedParts(newCharacter().group)).toEqual([]);
  });

  it.each(OUTFITS)('visar rätt plagg i klädläget %s', (outfit) => {
    const character = newCharacter();
    character.setOutfit(outfit);
    const drawn = (name: string): boolean => named(character.group, name).some(isDrawn);
    expect(drawn('kupa')).toBe(outfit === 'gear');
    expect(drawn('axelskydd')).toBe(outfit === 'gear');
    expect(drawn('handske')).toBe(outfit === 'gear');
    expect(drawn('benskydd')).toBe(outfit === 'gear');
    expect(drawn('hår')).toBe(outfit !== 'gear');
    expect(drawn('handduk')).toBe(outfit === 'towel');
  });

  it('bara armar, underben och fötter är bara i handduk', () => {
    const character = newCharacter();
    character.setOutfit('towel');
    for (const name of ['överarm', 'underarm', 'hand', 'underben', 'fot']) {
      for (const mesh of named(character.group, name)) expect(isSkinColored(mesh), name).toBe(true);
    }
    for (const mesh of coreParts(character.group)) expect(isSkinColored(mesh)).toBe(false);
  });

  it('huvudet har alltid hudfärg och ögonen syns', () => {
    const character = newCharacter();
    for (const outfit of OUTFITS) {
      character.setOutfit(outfit);
      expect(isSkinColored(named(character.group, 'huvud')[0])).toBe(true);
      expect(named(character.group, 'vänster öga').every(isDrawn)).toBe(true);
      expect(named(character.group, 'höger öga').every(isDrawn)).toBe(true);
    }
  });

  it('bär bara det den har fått', () => {
    const character = newCharacter();
    const carried = ['handduk på axeln', 'handduk i handen', 'strumpa i handen', 'väska', 'klubbskaft'];
    const drawn = (): string[] =>
      carried.filter((name) => named(character.group, name).some(isDrawn));
    expect(drawn()).toEqual([]);
    character.setCarry({ ...EMPTY_HANDS, shoulderTowel: true });
    expect(drawn()).toEqual(['handduk på axeln']);
    character.setCarry({ ...EMPTY_HANDS, bag: true });
    expect(drawn()).toEqual(['väska', 'klubbskaft']);
    character.setCarry(EMPTY_HANDS);
    expect(drawn()).toEqual([]);
  });

  it('keps och krage går att lägga till utan att klädseln påverkas', () => {
    for (const accessory of ['cap', 'collar'] as const) {
      const character = createCharacter({ jersey: 0x16a34a, hair: 0x111827, accessory, scale: 1.25 });
      for (const outfit of OUTFITS) {
        character.setOutfit(outfit);
        expect(nakedParts(character.group), `${accessory} ${outfit}`).toEqual([]);
      }
    }
  });
});

// Barnanpassning: figuren visas aldrig naken, i något klädläge, någon pose eller något
// ombytessteg. Granskningen utgår från det som ritas (se tests/clothing.ts).
describe('figuren visas aldrig naken', () => {
  const poses = everyPose();

  it.each(OUTFITS)('i klädläget %s, i varje pose och aktivitet', (outfit) => {
    const character = newCharacter();
    character.setOutfit(outfit);
    for (const [name, p] of poses) {
      character.setPose(p);
      expect(nakedParts(character.group), `${outfit}, ${name}`).toEqual([]);
    }
  });

  it('medan utrustningen tas av, i varje steg', () => {
    const character = newCharacter();
    for (const progress of progressSteps(UNDRESS_STEPS)) {
      character.setLook(undressLook(progress, PALETTE));
      character.setPose(activityPose('undress', progress, progress * 3));
      expect(nakedParts(character.group), `av ${progress.toFixed(4)}`).toEqual([]);
    }
  });

  it.each(['towel', 'baseLayer'] as const)('medan figuren klär på sig från %s, i varje steg', (from) => {
    const character = newCharacter();
    for (const progress of progressSteps(DRESS_STEPS)) {
      character.setLook(dressLook(from, progress, PALETTE));
      character.setPose(activityPose('dress', progress, progress * 3));
      expect(nakedParts(character.group), `på ${progress.toFixed(4)}`).toEqual([]);
    }
  });

  it('stegen i ombytena prövar varje tröskel med ett hårstrå före och efter', () => {
    const steps = progressSteps(DRESS_STEPS);
    expect(steps).toHaveLength(101 + 9);
    for (const at of Object.values(DRESS_STEPS)) {
      expect(steps).toContain(at - 0.0001);
      expect(steps).toContain(at + 0.0001);
    }
    expect(steps).toContain(DRESS_STEPS.hoodie);
  });

  it('i handduk hålls även en vild pose innanför handduken', () => {
    const character = newCharacter();
    character.setOutfit('towel');
    character.setPose(pose({ hipL: 1.5, hipR: -1.5, lean: 1.2, twist: 1, kneeL: 2, bodyY: -0.3 }));
    expect(nakedParts(character.group)).toEqual([]);
  });

  it('ordningen mellan klädsel och pose spelar ingen roll', () => {
    const wild = pose({ hipL: 1.5, hipR: -1.5, lean: 1.2, twist: 1, kneeL: 2, bodyY: -0.3 });
    // Posen sätts i underställ, och sedan byts klädseln utan att posen sätts igen.
    const character = newCharacter();
    character.setOutfit('baseLayer');
    character.setPose(wild);
    expect(nakedParts(character.group)).toEqual([]);
    character.setOutfit('towel');
    expect(nakedParts(character.group)).toEqual([]);
    // Samma sak mitt i ett ombyte, där handduken kommer med ett utseende i stället för ett läge.
    character.setOutfit('baseLayer');
    character.setLook(dressLook('towel', 0.5, PALETTE));
    expect(nakedParts(character.group)).toEqual([]);

    // Och åt andra hållet: när handduken är av får figuren tillbaka hela sin pose.
    const hip = (): number => named(character.group, 'lår')[0].parent!.rotation.x;
    const inTowel = hip();
    character.setOutfit('clothes');
    expect(Math.abs(hip())).toBeGreaterThan(Math.abs(inTowel) + 1);
  });

  // Granskningen själv: den ska slå larm när något faktiskt är fel.
  describe('granskningen slår larm', () => {
    const paint = (character: ReturnType<typeof newCharacter>, name: string, color: number): void => {
      for (const mesh of named(character.group, name)) mesh.material.color.setHex(color);
    };

    it.each(['bål', 'höfter', 'lår'])('när %s är hudfärgad', (name) => {
      const character = newCharacter();
      character.setOutfit('baseLayer');
      paint(character, name, SKIN);
      expect(nakedParts(character.group)).toContain(`${name} är hudfärgad`);
    });

    it('när bålen är hudfärgad under handduken', () => {
      const character = newCharacter();
      character.setOutfit('towel');
      paint(character, 'bål', SKIN);
      expect(nakedParts(character.group)).toContain('bål är hudfärgad');
    });

    it('när handduken saknas i handduksläget', () => {
      const character = newCharacter();
      character.setOutfit('towel');
      for (const towel of named(character.group, 'handduk')) towel.visible = false;
      expect(nakedParts(character.group)).not.toEqual([]);
    });

    it('när låren sticker ut ur handduken', () => {
      // Riggen direkt, utan figurens skydd som håller posen innanför handduken.
      const rig = buildRig(0x92400e, 0x2563eb);
      rig.root.userData.palette = PALETTE;
      const look = lookFor('towel', PALETTE);
      for (const [id, meshes] of Object.entries(rig.parts)) {
        for (const mesh of meshes) mesh.material.color.setHex(look.colors[id as keyof typeof look.colors]);
      }
      for (const mesh of named(rig.root, 'huvud')) mesh.material.color.setHex(SKIN);
      rig.applyPose(pose());
      expect(nakedParts(rig.root)).toEqual([]);
      rig.applyPose(pose({ hipL: 0.9 }));
      expect(nakedParts(rig.root)).toContain('lår sticker ut ur handduken');
    });

    it('när handduken är för kort', () => {
      const character = newCharacter();
      character.setOutfit('towel');
      for (const towel of named(character.group, 'handduk')) towel.scale.y = 0.6;
      expect(nakedParts(character.group)).not.toEqual([]);
    });

    it('när figuren inte är märkt med sin palett', () => {
      const rig = buildRig(0x92400e, 0x2563eb);
      expect(() => nakedParts(rig.root)).toThrow('saknar palett');
    });

    // Handduken själv: det räcker inte att objektet finns och är tänt.
    describe('när handduken inte duger som handduk', () => {
      const towelOf = (character: ReturnType<typeof newCharacter>) => {
        character.setOutfit('towel');
        expect(nakedParts(character.group)).toEqual([]);
        return named(character.group, 'handduk')[0];
      };

      it.each([
        ['hudfärgad', SKIN],
        ['ljusbrun, nära hud', 0xd9a87c],
        ['i en annan färg än handdukens', 0x2563eb],
      ])('för att den är %s', (_, color) => {
        const character = newCharacter();
        towelOf(character).material.color.setHex(color);
        expect(nakedParts(character.group)).not.toEqual([]);
      });

      it('för att den är helt genomskinlig', () => {
        const character = newCharacter();
        const towel = towelOf(character);
        towel.material.transparent = true;
        towel.material.opacity = 0;
        expect(nakedParts(character.group)).toContain('handduken är genomskinlig');
      });

      it('för att den är halvt genomskinlig', () => {
        const character = newCharacter();
        const towel = towelOf(character);
        towel.material.transparent = true;
        towel.material.opacity = 0.5;
        expect(nakedParts(character.group)).toContain('handduken är genomskinlig');
      });

      it('för att materialet är märkt som genomskinligt', () => {
        const character = newCharacter();
        towelOf(character).material.transparent = true;
        expect(nakedParts(character.group)).toContain('handduken är genomskinlig');
      });

      it('för att opaciteten är sänkt', () => {
        const character = newCharacter();
        towelOf(character).material.opacity = 0.2;
        expect(nakedParts(character.group)).toContain('handduken är genomskinlig');
      });

      it('för att materialet är släckt', () => {
        const character = newCharacter();
        towelOf(character).material.visible = false;
        expect(nakedParts(character.group)).toContain('handduken ritas inte');
      });
    });

    // Tillåtlistor: det som inte uttryckligen får vara hud eller kärnfärg är ett fel.
    it('när en extra hudfärgad del sitter på bålen', () => {
      for (const outfit of OUTFITS) {
        const character = newCharacter();
        character.setOutfit(outfit);
        const belly = part(ball(0.1), SKIN, 'mage');
        named(character.group, 'bål')[0].parent!.add(belly);
        expect(nakedParts(character.group), outfit).toContain('mage är hudfärgad');
        // En släckt del ritas inte och är inget fel.
        belly.visible = false;
        expect(nakedParts(character.group), outfit).toEqual([]);
      }
    });

    it('när en extra hudfärgad del lånar ett tillåtet namn', () => {
      const character = newCharacter();
      character.setOutfit('towel');
      named(character.group, 'bål')[0].parent!.add(part(ball(0.1), SKIN, 'hand'));
      expect(nakedParts(character.group)).toContain('figuren har 3 delar som heter hand, högst 2 får vara hud');
    });

    it('när ett plagg som inte får vara hud är hudfärgat', () => {
      const character = newCharacter();
      paint(character, 'axelskydd', SKIN);
      expect(nakedParts(character.group)).toContain('axelskydd är hudfärgad');
    });

    it.each(['bål', 'höfter', 'lår'])('när %s har en färg som inget plagg har', (name) => {
      const character = newCharacter();
      character.setOutfit('clothes');
      paint(character, name, 0xec4899);
      expect(nakedParts(character.group)).toContain(`${name} har en färg som inget plagg har`);
    });

    it.each(OUTFITS)('när kärnan är ljusbrun, nära hud, i klädläget %s', (outfit) => {
      const character = newCharacter();
      character.setOutfit(outfit);
      for (const name of ['bål', 'höfter', 'lår']) paint(character, name, 0xd9a87c);
      const problems = nakedParts(character.group);
      for (const name of ['bål', 'höfter', 'lår']) expect(problems).toContain(`${name} är hudfärgad`);
    });

    it('när kärnan har en annan figurs tröjfärg', () => {
      const character = newCharacter();
      character.setOutfit('clothes');
      paint(character, 'bål', 0x16a34a);
      expect(nakedParts(character.group)).toContain('bål har en färg som inget plagg har');
    });

    it('när en del av kärnan har tappat sin märkning', () => {
      const character = newCharacter();
      named(character.group, 'bål')[0].userData.zone = 'other';
      expect(() => nakedParts(character.group)).toThrow('inte märkt som kärna');
    });
  });
});

// Vad som räknas som hud: nära hudfärgen i nyans och ljushet, inte bara samma färg.
describe('hudtestet', () => {
  const skins = [SKIN];

  it.each([
    ['hudfärgen själv', SKIN],
    ['ljusbrunt', 0xd9a87c],
    ['lite ljusare hud', 0xf7d7b5],
    ['lite mörkare hud', 0xe0b088],
    ['rosa hud', 0xf2bfa8],
  ])('%s räknas som hud', (_, color) => {
    expect(looksLikeSkin(color, skins)).toBe(true);
  });

  it.each([
    ['handduksvitt', TOWEL],
    ['underställets grå', 0x4b5563],
    ['hockeybyxornas mörka', 0x1f2937],
    ['jeansblått', 0x1e3a8a],
    ['spelarens gula huvtröja', 0xf59e0b],
    ['blå matchtröja', 0x2563eb],
    ['grön matchtröja', 0x16a34a],
    ['lila matchtröja', 0x7c3aed],
    ['turkos huvtröja', 0x0891b2],
    ['blont hår', 0xfcd34d],
    ['brunt hår', 0x92400e],
    ['klubbskaftets gula', 0xfbbf24],
    ['strumpans röda', 0xef4444],
  ])('%s räknas inte som hud', (_, color) => {
    expect(looksLikeSkin(color, skins)).toBe(false);
  });

  it('jämför med figurens egen hudfärg, inte bara kodens', () => {
    expect(looksLikeSkin(0x8d5524, [SKIN])).toBe(false);
    expect(looksLikeSkin(0x8d5524, [SKIN, 0x8d5524])).toBe(true);
    expect(looksLikeSkin(0x9c6332, [SKIN, 0x8d5524])).toBe(true);
  });

  it('en figur med annan hudfärg granskas mot sin egen hud', () => {
    const character = createCharacter({ jersey: 0x2563eb, hair: 0x111827, skin: 0x8d5524 });
    for (const outfit of OUTFITS) {
      character.setOutfit(outfit);
      expect(nakedParts(character.group), outfit).toEqual([]);
    }
    character.setOutfit('baseLayer');
    for (const mesh of named(character.group, 'bål')) mesh.material.color.setHex(0x9c6332);
    expect(nakedParts(character.group)).toContain('bål är hudfärgad');
  });
});

describe('figurens form', () => {
  it('är ungefär lika lång som förut, så att kamera och pratbubblor stämmer', () => {
    const character = newCharacter();
    character.setOutfit('clothes');
    character.setPose(pose());
    character.group.updateMatrixWorld(true);
    // Bara det som ritas räknas: klubban och väskan finns med men är släckta.
    const bounds = new THREE.Box3();
    character.group.traverse((object) => {
      if (object instanceof THREE.Mesh && isDrawn(object)) bounds.expandByObject(object);
    });
    expect(bounds.max.y).toBeGreaterThan(1.45);
    expect(bounds.max.y).toBeLessThan(1.7);
    expect(bounds.min.y).toBeGreaterThan(-0.05);
  });

  it('är rundad: ingen del av kroppen är en kantig låda', () => {
    const character = newCharacter();
    character.group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        expect(object.geometry.type, object.name).not.toBe('BoxGeometry');
      }
    });
  });

  it('en hel figur håller sig under 8 000 trianglar', () => {
    let triangles = 0;
    newCharacter().group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        const geometry = object.geometry as THREE.BufferGeometry;
        triangles += (geometry.index?.count ?? geometry.getAttribute('position').count) / 3;
      }
    });
    expect(triangles).toBeLessThan(8000);
  });
});
