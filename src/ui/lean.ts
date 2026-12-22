"use client";
import { type RefObject, useCallback, useEffect, useRef } from "react";

/**
 * Moves a card in space towards where it should be, and stops when it is there. Every change can be
 * interrupted by the next. The values are written as CSS variables, so nothing has to render again.
 */
export interface Pose {
  /** Degrees around the horizontal axis, the vertical axis and the line of sight. */
  x: number;
  y: number;
  z: number;
  /** 0 shows the front, 180 the back. */
  turn: number;
  /** Height above the mat in pixels. */
  lift: number;
}

const write = (el: HTMLElement, pose: Pose) => {
  el.style.setProperty("--x", `${pose.x.toFixed(2)}deg`);
  el.style.setProperty("--y", `${(pose.y + pose.turn).toFixed(2)}deg`);
  el.style.setProperty("--z", `${pose.z.toFixed(2)}deg`);
  el.style.setProperty("--lift", `${pose.lift.toFixed(1)}px`);
  el.style.setProperty("--up", (pose.lift / 44).toFixed(3));
  // The light comes from the upper left.
  el.style.setProperty("--shade", Math.max(0, pose.x * 0.0035 - pose.y * 0.001).toFixed(3));
  const shift = `translate(${(pose.y * 5).toFixed(1)} ${(pose.x * 3 - 40).toFixed(1)})`;
  for (const foil of el.querySelectorAll("[data-foil]")) foil.setAttribute("gradientTransform", shift);
};

export function useLean(ref: RefObject<HTMLElement | null>, rest: Pose): (to: Partial<Pose>) => void {
  const now = useRef(rest);
  const goal = useRef(rest);
  const frame = useRef(0);

  const move = useCallback(
    (to: Partial<Pose>) => {
      goal.current = { ...goal.current, ...to };
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        now.current = goal.current;
        if (ref.current) write(ref.current, now.current);
        return;
      }
      if (frame.current) return;
      let before = performance.now();
      const step = (time: number) => {
        const el = ref.current;
        // The same pace on every screen, however often it draws.
        const part = 1 - Math.exp(-Math.min(64, time - before) / 85);
        before = time;
        const at = { ...now.current };
        let far = 0;
        for (const key of Object.keys(at) as (keyof Pose)[]) {
          const gap = goal.current[key] - at[key];
          at[key] += gap * part;
          far = Math.max(far, Math.abs(gap));
        }
        now.current = far < 0.05 ? goal.current : at;
        if (el) write(el, now.current);
        frame.current = far < 0.05 || !el ? 0 : requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
    [ref],
  );

  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  return move;
}
