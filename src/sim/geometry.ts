import type { Rect, Vec2 } from './types';

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function pointInRect(p: Vec2, r: Rect): boolean {
  return p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ;
}

export function circleHitsRect(center: Vec2, radius: number, r: Rect): boolean {
  const nearestX = clamp(center.x, r.minX, r.maxX);
  const nearestZ = clamp(center.z, r.minZ, r.maxZ);
  return Math.hypot(center.x - nearestX, center.z - nearestZ) < radius;
}
