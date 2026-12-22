"use client";
import { useSyncExternalStore } from "react";
import { boxOf } from "@/lib/card/extent";
import { boundsOf, cornersOf, rotatePoint, unionBounds, type Bounds, type Box, type Point } from "@/lib/card/geometry";
import { formatLength } from "@/lib/card/sizes";
import type { CardElement } from "@/lib/card/types";
import type { Frame, Room } from "./camera";
import type { Handle } from "./gestures";
import type { Live } from "./mat";
import { useView } from "./view";

/** Which handles a part has: words grow from their corners and get wider from their sides. */
export function handlesOf(el: CardElement): Handle[] {
  if (el.type === "text") return ["nw", "ne", "se", "sw", "e", "w"];
  if (el.type === "shape" && el.shape === "line") return ["e", "w"];
  if (el.type === "icon" || el.type === "qr") return ["nw", "ne", "se", "sw"];
  return ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
}

const at: Record<Handle, Point> = { nw: { x: 0, y: 0 }, n: { x: 0.5, y: 0 }, ne: { x: 1, y: 0 }, e: { x: 1, y: 0.5 }, se: { x: 1, y: 1 }, s: { x: 0.5, y: 1 }, sw: { x: 0, y: 1 }, w: { x: 0, y: 0.5 } };
const cursors = ["ns-resize", "nesw-resize", "ew-resize", "nwse-resize"];
const cursorOf = (handle: Handle, rotation: number): string => {
  const angle = Math.atan2(at[handle].x - 0.5, 0.5 - at[handle].y) * (180 / Math.PI) + rotation;
  return cursors[((Math.round(angle / 45) % 4) + 4) % 4];
};

const coarse = "(pointer: coarse)";
const listen = (listener: () => void) => {
  const query = matchMedia(coarse);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};
const useThumbs = () => useSyncExternalStore(listen, () => matchMedia(coarse).matches, () => false);

/** A small label on the mat. */
function Label({ x, y, text, strong }: { x: number; y: number; text: string; strong?: boolean }) {
  const wide = text.length * 6.9 + 12;
  return (
    <g className="mat-label" data-strong={strong || undefined} transform={`translate(${Math.round(x - wide / 2)} ${Math.round(y - 10)})`}>
      <rect width={wide} height={20} rx={1} />
      <text x={wide / 2} y={14} textAnchor="middle">
        {text}
      </text>
    </g>
  );
}

/** Everything that lies above the card and is not part of it: the choice, its handles, guides and distances. */
export function Marks({ frame, room, live, over, chosen, hinted, writing }: { frame: Frame; room: Room; live: Live | null; over: string | null; chosen: readonly CardElement[]; /** Where the detail stands that somebody is writing. */ hinted: readonly CardElement[]; writing: string | null }) {
  const { shown, measure, unit } = useView();
  const thumbs = useThumbs();
  const { s, ox, oy } = frame;
  const toScreen = (p: Point): Point => ({ x: ox + p.x * s, y: oy + p.y * s });
  const outline = (box: Box) =>
    `${cornersOf(box)
      .map(toScreen)
      .map(({ x, y }, i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`)
      .join("")}Z`;
  const boxes = chosen.map((el) => ({ el, box: boxOf(el, shown, measure) }));
  const free = boxes.filter(({ el }) => !el.locked);
  const several = free.length > 1;
  const around: Bounds | null = several ? unionBounds(free.map(({ box }) => boundsOf(box))) : null;
  const frameBox: Box | null = around ? { x: around.x1, y: around.y1, w: around.x2 - around.x1, h: around.y2 - around.y1, rotation: 0 } : (free[0]?.box ?? null);
  const busy = live !== null && !live.frame;
  const hovered = !busy && over && !chosen.some(({ id }) => id === over) ? [...shown.front.elements, ...shown.back.elements].find(({ id }) => id === over) : undefined;

  /** Points on the edge of the chosen box, some pixels further out. */
  const out = (box: Box, share: Point, by: number): Point => {
    const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    const p = { x: box.x + box.w * share.x + ((Math.sign(share.x - 0.5) * by) / s), y: box.y + box.h * share.y + (Math.sign(share.y - 0.5) * by) / s };
    return toScreen(rotatePoint(p, c, box.rotation));
  };
  const handles = (): React.ReactNode => {
    if (!frameBox || writing || busy || live?.frame) return null;
    const [w, h] = [frameBox.w * s, frameBox.h * s];
    const small = thumbs ? 62 : 34;
    const list = (several ? (["nw", "ne", "se", "sw"] as const) : handlesOf(free[0].el)).filter((handle) => handle.length === 2 || (handle === "n" || handle === "s" ? w : h) >= small || (free[0].el.type === "shape" && free[0].el.shape === "line") || (free[0].el.type === "text" && !several));
    const reach = thumbs ? 44 : 22;
    const away = thumbs ? 13 : 4;
    // The turning handle stands above the part, or below it where the mat ends.
    const above = out(frameBox, { x: 0.5, y: 0 }, thumbs ? 44 : 30);
    const below = out(frameBox, { x: 0.5, y: 1 }, thumbs ? 44 : 30);
    const up = above.y > 44 && above.y < room.h - 20;
    const turn = up ? above : below;
    const foot = out(frameBox, { x: 0.5, y: up ? 0 : 1 }, 0);
    return (
      <>
        <line className="mat-stem" x1={foot.x} y1={foot.y} x2={turn.x} y2={turn.y} />
        <g className="mat-turn" data-handle="turn">
          <circle cx={turn.x} cy={turn.y} r={reach / 2} className="mat-reach" />
          <circle cx={turn.x} cy={turn.y} r={6} />
        </g>
        {list.map((handle) => {
          const p = out(frameBox, at[handle], 0);
          const hit = out(frameBox, at[handle], away);
          const [wide, high] = handle.length === 2 ? [10, 10] : handle === "n" || handle === "s" ? [14, 6] : [6, 14];
          return (
            <g key={handle} data-handle={handle} style={{ cursor: cursorOf(handle, frameBox.rotation) }}>
              <rect className="mat-reach" x={hit.x - reach / 2} y={hit.y - reach / 2} width={reach} height={reach} />
              <rect className="mat-handle" x={p.x - wide / 2} y={p.y - high / 2} width={wide} height={high} transform={frameBox.rotation ? `rotate(${frameBox.rotation} ${p.x} ${p.y})` : undefined} />
            </g>
          );
        })}
      </>
    );
  };
  const edges = { x1: ox - shown.bleed * s, y1: oy - shown.bleed * s, x2: ox + (shown.width + shown.bleed) * s, y2: oy + (shown.height + shown.bleed) * s };
  return (
    <svg className="mat-marks" width={room.w} height={room.h} aria-hidden="true" translate="no" direction="ltr">
      {hinted.map((el) => (
        <path key={el.id} className="mat-hint" d={outline(boxOf(el, shown, measure))} />
      ))}
      {hovered && <path className="mat-over" d={outline(boxOf(hovered, shown, measure))} />}
      {!writing && boxes.map(({ el, box }) => <path key={el.id} className="mat-chosen" data-locked={el.locked || undefined} data-busy={busy || undefined} d={outline(box)} />)}
      {around && !busy && <path className="mat-around" d={outline(frameBox!)} />}
      {live?.guides.map(({ axis, at: line }) =>
        axis === "x" ? (
          <line key={`x${line}`} className="mat-guide" x1={ox + line * s} x2={ox + line * s} y1={edges.y1 - 14} y2={edges.y2 + 14} />
        ) : (
          <line key={`y${line}`} className="mat-guide" y1={oy + line * s} y2={oy + line * s} x1={edges.x1 - 14} x2={edges.x2 + 14} />
        ),
      )}
      {live?.gaps.map(({ axis, from, to, at: line, even }) => {
        const [a, b] = axis === "x" ? [toScreen({ x: from, y: line }), toScreen({ x: to, y: line })] : [toScreen({ x: line, y: from }), toScreen({ x: line, y: to })];
        const long = Math.abs(axis === "x" ? b.x - a.x : b.y - a.y);
        const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const text = formatLength(to - from, unit, false);
        // A short line has its number beside it.
        const label = axis === "x" ? { x: middle.x, y: long > text.length * 7 + 18 ? middle.y : middle.y - 17 } : { x: long > 26 ? middle.x : middle.x + 26, y: middle.y };
        const tick = axis === "x" ? "v8m0 -4" : "h8m-4 0";
        const back = axis === "x" ? "m0 -4" : "m-4 0";
        return (
          <g key={`${axis}${from}`} className="mat-gap" data-even={even || undefined}>
            <path d={`M${a.x} ${a.y}${back}${tick}M${a.x} ${a.y}L${b.x} ${b.y}M${b.x} ${b.y}${back}${tick}`} />
            <Label x={label.x} y={label.y} text={text} strong={even} />
          </g>
        );
      })}
      {live?.frame && <rect className="mat-frame" x={ox + live.frame.x1 * s} y={oy + live.frame.y1 * s} width={(live.frame.x2 - live.frame.x1) * s} height={(live.frame.y2 - live.frame.y1) * s} />}
      {handles()}
      {frameBox && (live?.size || live?.angle !== undefined) && (
        <Label
          x={toScreen({ x: (boundsOf(frameBox).x1 + boundsOf(frameBox).x2) / 2, y: 0 }).x}
          y={toScreen({ x: 0, y: boundsOf(frameBox).y2 }).y + 24}
          text={live.size ? `${formatLength(live.size.w, unit, false)} × ${formatLength(live.size.h, unit)}` : `${live.angle}°`}
        />
      )}
    </svg>
  );
}
