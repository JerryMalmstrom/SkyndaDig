import { describe, expect, it, vi } from 'vitest';

// touch.ts importerar en CSS-fil, vilket bara fungerar i webbläsaren.
vi.mock('../src/input/touch.css', () => ({}));

const { PointerOwner, stickVector } = await import('../src/input/touch');

/** Spaken i spelet: 130 px bred med mitten i (100, 500). */
const RECT = { left: 35, top: 435, width: 130, height: 130 };
const RADIUS = 50;

describe('stickVector', () => {
  it('är noll när fingret ligger mitt på spaken', () => {
    expect(stickVector(100, 500, RECT, RADIUS)).toEqual({ x: 0, z: 0 });
  });

  it('växer med avståndet från mitten', () => {
    const v = stickVector(125, 500, RECT, RADIUS);
    expect(v.x).toBeCloseTo(0.5);
    expect(v.z).toBeCloseTo(0);
  });

  it('nedåt på skärmen är +z (mot kameran), uppåt är -z', () => {
    expect(stickVector(100, 520, RECT, RADIUS).z).toBeCloseTo(0.4);
    expect(stickVector(100, 480, RECT, RADIUS).z).toBeCloseTo(-0.4);
  });

  it('blir aldrig längre än 1, hur långt fingret än dras', () => {
    const v = stickVector(400, 100, RECT, RADIUS);
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(1);
    expect(v.x).toBeCloseTo(0.6);
    expect(v.z).toBeCloseTo(-0.8);
  });

  it('är noll när spaken är dold och rektangeln saknar storlek', () => {
    expect(stickVector(300, 600, { left: 0, top: 0, width: 0, height: 0 }, RADIUS)).toEqual({
      x: 0,
      z: 0,
    });
  });

  it('är noll för skräpvärden', () => {
    expect(stickVector(NaN, 500, RECT, RADIUS)).toEqual({ x: 0, z: 0 });
    expect(stickVector(100, 500, RECT, 0)).toEqual({ x: 0, z: 0 });
  });
});

describe('PointerOwner', () => {
  it('första fingret tar kontrollen, ett andra finger nekas', () => {
    const owner = new PointerOwner();
    expect(owner.take(7)).toBe(true);
    expect(owner.take(8)).toBe(false);
    expect(owner.owns(7)).toBe(true);
    expect(owner.owns(8)).toBe(false);
  });

  it('bara ägaren kan släppa', () => {
    const owner = new PointerOwner();
    owner.take(7);
    expect(owner.release(8)).toBe(false);
    expect(owner.owns(7)).toBe(true);
    expect(owner.release(7)).toBe(true);
    expect(owner.owns(7)).toBe(false);
  });

  it('är ledig igen när ägaren har släppt', () => {
    const owner = new PointerOwner();
    owner.take(7);
    owner.release(7);
    expect(owner.take(8)).toBe(true);
  });

  it('clear släpper vem som än äger och berättar vem det var', () => {
    const owner = new PointerOwner();
    expect(owner.clear()).toBeNull();
    owner.take(0);
    expect(owner.clear()).toBe(0);
    expect(owner.owns(0)).toBe(false);
    expect(owner.take(3)).toBe(true);
  });
});
