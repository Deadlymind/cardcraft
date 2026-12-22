"use client";
import { useSyncExternalStore } from "react";
import type { Point } from "@/lib/card/geometry";
import type { Unit } from "@/lib/card/sizes";
import type { Design } from "@/lib/card/types";

/** Where the mat looks. Without a camera it shows the whole card, whatever the size of the window. */
export interface Camera {
  /** Pixels for a point of the card. */
  scale: number;
  /** How far the middle of the card is from the middle of the free space, in pixels. */
  x: number;
  y: number;
}

/** The free space for the card. The same numbers are in mat.css, for the time before the page is awake. */
export interface Room {
  w: number;
  h: number;
  side: number;
  top: number;
  low: number;
}

/** What the card looks like on the screen: pixels for a point, and where its upper left corner is. */
export interface Frame {
  s: number;
  ox: number;
  oy: number;
  /** One square of the mat. */
  cell: number;
}

type Size = Pick<Design, "width" | "height" | "bleed">;

/** A square is a centimetre, or half an inch. */
export const cellOf = (unit: Unit): number => (unit === "mm" ? 72 / 2.54 : 36);
/** 100 % is the size that the browser takes for real. */
export const FULL = 96 / 72;
export const LARGEST = 4.6;
const LIMITS = { min: 0.25, max: 22 };

export const fitScale = (size: Size, room: Room): number => {
  const [w, h] = [size.width + size.bleed * 2, size.height + size.bleed * 2];
  return Math.max(0.2, Math.min(LARGEST, (room.w - room.side * 2) / w, (room.h - room.top - room.low) / h));
};

export function frameOf(size: Size, room: Room, camera: Camera | null, unit: Unit): Frame {
  const s = camera?.scale ?? fitScale(size, room);
  return {
    s,
    ox: room.w / 2 + (camera?.x ?? 0) - (s * size.width) / 2,
    oy: room.top + (room.h - room.top - room.low) / 2 + (camera?.y ?? 0) - (s * size.height) / 2,
    cell: s * cellOf(unit),
  };
}

/** Another scale, with the point under the hand staying where it is. */
export function zoomed(size: Size, room: Room, camera: Camera | null, scale: number, at?: Point): Camera {
  const from = camera ?? { scale: fitScale(size, room), x: 0, y: 0 };
  const next = Math.min(LIMITS.max, Math.max(LIMITS.min, scale));
  const middle = { x: room.w / 2, y: room.top + (room.h - room.top - room.low) / 2 };
  const hand = at ?? middle;
  const by = next / from.scale;
  return held(size, room, { scale: next, x: hand.x - middle.x - (hand.x - middle.x - from.x) * by, y: hand.y - middle.y - (hand.y - middle.y - from.y) * by });
}

/** A part of the card always stays in sight. */
export function held(size: Size, room: Room, camera: Camera): Camera {
  const most = (length: number, space: number) => Math.max(0, (length * camera.scale + space) / 2 - 70);
  const [x, y] = [most(size.width, room.w), most(size.height, room.h - room.top - room.low)];
  return { ...camera, x: Math.min(x, Math.max(-x, camera.x)), y: Math.min(y, Math.max(-y, camera.y)) };
}

const steps = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8, 12, 16];
/** The next round number, in the direction that is asked for. */
export const nextStep = (scale: number, up: boolean): number => {
  const now = scale / FULL;
  return FULL * (up ? (steps.find((step) => step > now * 1.02) ?? steps[steps.length - 1]) : (steps.findLast((step) => step < now * 0.98) ?? steps[0]));
};

// ---------------------------------------------------------------------------------------------

interface Looking {
  camera: Camera | null;
  /** Null until the page knows its size. */
  room: Room | null;
}
const first: Looking = { camera: null, room: null };
let now = first;
const listeners = new Set<() => void>();

export const looking = (): Looking => now;
export function look(next: Partial<Looking>): void {
  now = { ...now, ...next };
  for (const listener of listeners) listener();
}
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
export const useLooking = (): Looking => useSyncExternalStore(listen, looking, () => first);

export const showAll = (): void => look({ camera: null });
export function zoomTo(size: Size, scale: number, at?: Point): void {
  if (now.room) look({ camera: zoomed(size, now.room, now.camera, scale, at) });
}
export function zoomStep(size: Size, up: boolean): void {
  if (now.room) zoomTo(size, nextStep(now.camera?.scale ?? fitScale(size, now.room), up));
}
