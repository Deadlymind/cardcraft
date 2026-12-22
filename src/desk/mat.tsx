"use client";
import { type CSSProperties, type PointerEvent, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { isWriting } from "@/kit";
import { CardSvg } from "@/lib/card/card-svg";
import { boxOf } from "@/lib/card/extent";
import { boundsOf, centerOf, rotatePoint, unionBounds, type Bounds, type Box, type Point } from "@/lib/card/geometry";
import { elementName, mapElements } from "@/lib/card/ops";
import { isRendered } from "@/lib/card/text";
import type { CardElement, Design } from "@/lib/card/types";
import { type Frame, frameOf, held, LARGEST, look, looking, useLooking, zoomed } from "./camera";
import { angleTo, extentOf, type Gap, gapsOf, grown, type Guide, type Handle, type Lines, linesOf, moveBy, partAt, partsIn, pull, resized, restingLines, tidy, turned, TYPE_SIZE } from "./gestures";
import { Marks } from "./marks";
import { usePrefs } from "./prefs";
import { Ruler, Squares } from "./rulers";
import { sayLocked } from "./commands";
import { desk, drag, drop, grab, letGo, pick, pickAlso, useDesk, write } from "./store";
import { useView, type View } from "./view";
import { Writer } from "./writer";
import "./mat.css";

/** What is drawn while a hand is busy. */
export interface Live {
  guides: Guide[];
  gaps: Gap[];
  frame?: Bounds;
  /** The size or the angle at this moment. */
  size?: { w: number; h: number };
  angle?: number;
}

type Gesture =
  | { kind: "press"; id: string; alone: boolean; from: Point; touch: boolean }
  | { kind: "move"; from: Point; starts: Map<string, Point>; lines: Lines; rest: Lines }
  | { kind: "size"; handle: Handle; shift: Point; parts: { el: CardElement; box: Box }[]; bounds: Bounds; rest: Lines }
  | { kind: "turn"; parts: { el: CardElement; box: Box }[]; centre: Point; from: number }
  | { kind: "frame"; from: Point; base: readonly string[] }
  | { kind: "pan"; from: Point; x: number; y: number }
  | { kind: "pinch"; far: number; scale: number; middle: Point; x: number; y: number };

/** What lies outside the cut: the card with its bleed, less the card. */
const offcut = ({ width: w, height: h, bleed: b }: Design): string => `M${-b} ${-b}h${w + b * 2}v${h + b * 2}h${-w - b * 2}zM0 0v${h}h${w}v${-h}z`;

const linesOfAll = (b: Bounds, own: CardElement[], view: View): Lines =>
  own.length === 1 ? linesOf(own[0], view.shown, view.measure) : { xs: [b.x1, (b.x1 + b.x2) / 2, b.x2], ys: [b.y1, (b.y1 + b.y2) / 2, b.y2] };

/** The cutting mat with the card on it. */
export function Mat({ children }: { children?: React.ReactNode }) {
  const view = useView();
  const { shown, measure, unit } = view;
  const prefs = usePrefs();
  const side = useDesk((s) => s.side);
  const picked = useDesk((s) => s.picked);
  const writing = useDesk((s) => s.writing);
  const hint = useDesk((s) => s.hint);
  const people = Boolean(shown.team?.people.length);
  const { camera, room } = useLooking();
  const [live, setLive] = useState<Live | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const place = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const fingers = useRef(new Map<number, Point>());
  const space = useRef(false);
  const frame: Frame | null = room && frameOf(shown, room, camera, unit);

  /** The latest of everything, for the hand. */
  const now = useRef({ view, frame, snap: prefs.snap });
  useLayoutEffect(() => {
    now.current = { view, frame, snap: prefs.snap };
  });

  useLayoutEffect(() => {
    const el = place.current;
    if (!el) return;
    const read = () => {
      const style = getComputedStyle(el);
      const number = (name: string) => Number.parseFloat(style.getPropertyValue(name)) || 0;
      const { width: w, height: h } = el.getBoundingClientRect();
      if (w && h) look({ room: { w, h, side: number("--side"), top: number("--top"), low: number("--low") } });
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
    // The strip with the names takes some room from the card.
  }, [people]);

  const cancel = useCallback(() => {
    gesture.current = null;
    setLive(null);
    letGo();
  }, []);

  useEffect(() => {
    const el = place.current;
    if (!el) return;
    const wheel = (event: WheelEvent) => {
      const { room: space, camera: from } = looking();
      const card = now.current.view.shown;
      if (!space || !now.current.frame) return;
      const box = el.getBoundingClientRect();
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        // Fingers on a trackpad send many small steps, a wheel sends few large ones.
        const by = Math.exp(-event.deltaY * (Math.abs(event.deltaY) < 40 ? 0.012 : 0.0022));
        look({ camera: zoomed(card, space, from, now.current.frame.s * by, { x: event.clientX - box.left, y: event.clientY - box.top }) });
        return;
      }
      // The whole card is in sight: the wheel belongs to the page.
      if (!from) return;
      event.preventDefault();
      const [dx, dy] = event.shiftKey && !event.deltaX ? [event.deltaY, 0] : [event.deltaX, event.deltaY];
      look({ camera: held(card, space, { ...from, x: from.x - dx, y: from.y - dy }) });
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && gesture.current && event.type === "keydown") {
        event.preventDefault();
        event.stopImmediatePropagation();
        cancel();
      }
      if (event.code !== "Space") return;
      const busy = isWriting(event.target) || (event.target instanceof Element && event.target.closest("button, a, summary, input, select, dialog"));
      space.current = event.type === "keydown" && !busy;
      el.toggleAttribute("data-pan", space.current);
      if (space.current) event.preventDefault();
    };
    const lost = () => {
      space.current = false;
      el.removeAttribute("data-pan");
    };
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", key, true);
    window.addEventListener("keyup", key, true);
    window.addEventListener("blur", lost);
    return () => {
      el.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("keyup", key, true);
      window.removeEventListener("blur", lost);
    };
  }, [cancel]);

  // ---------------------------------------------------------------- the hand

  const pointOf = (event: { clientX: number; clientY: number }): Point => {
    const box = place.current!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  const onCard = (p: Point): Point => {
    const { s, ox, oy } = now.current.frame!;
    return { x: (p.x - ox) / s, y: (p.y - oy) / s };
  };
  const surroundings = () => ({ design: now.current.view.shown, side: desk().side, measure: now.current.view.measure });
  const partsOf = (ids: readonly string[]) => {
    const { shown: card, measure: ruler } = now.current.view;
    return card[desk().side].elements.filter((el) => ids.includes(el.id) && !el.locked).map((el) => ({ el, box: boxOf(el, card, ruler) }));
  };
  /** What the snapping lines are drawn from: the ink of all chosen parts together. */
  const extentOfAll = (parts: { el: CardElement }[]) => unionBounds(parts.map(({ el }) => extentOf(el, now.current.view.shown, now.current.view.measure)));

  const pan = (from: Point) => {
    const { camera: at } = looking();
    gesture.current = { kind: "pan", from, x: at?.x ?? 0, y: at?.y ?? 0 };
  };

  const press = (event: PointerEvent<HTMLDivElement>) => {
    if (!now.current.frame || !(event.target instanceof Element) || event.target.closest("[data-free]")) return;
    const at = pointOf(event);
    const touch = event.pointerType === "touch";
    if (touch) {
      fingers.current.set(event.pointerId, at);
      if (fingers.current.size === 2) {
        cancel();
        const [a, b] = [...fingers.current.values()];
        const { camera: from } = looking();
        gesture.current = { kind: "pinch", far: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), scale: now.current.frame.s, middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, x: from?.x ?? 0, y: from?.y ?? 0 };
        return;
      }
    }
    if (gesture.current || (event.button !== 0 && event.button !== 1)) return;
    place.current?.setPointerCapture(event.pointerId);
    if (event.button === 1 || space.current) {
      event.preventDefault();
      pan(at);
      return;
    }
    const p = onCard(at);
    const handle = event.target.closest<SVGElement>("[data-handle]")?.dataset.handle;
    const { picked: chosen } = desk();
    if (handle) {
      event.preventDefault();
      const parts = partsOf(chosen);
      const bounds = parts.length === 1 ? null : unionBounds(parts.map(({ box }) => boundsOf(box)));
      if (!parts.length) return;
      const box = parts.length === 1 ? parts[0].box : { x: bounds!.x1, y: bounds!.y1, w: bounds!.x2 - bounds!.x1, h: bounds!.y2 - bounds!.y1, rotation: 0 };
      grab();
      if (handle === "turn") {
        const centre = centerOf(box);
        gesture.current = { kind: "turn", parts, centre, from: angleTo(centre, p, { free: true }) };
        return;
      }
      // The hand rarely takes a handle at its exact middle.
      const pulled = rotatePoint(p, centerOf(box), -box.rotation);
      const grip = rotatePoint({ x: handle.includes("e") ? box.x + box.w : handle.includes("w") ? box.x : pulled.x, y: handle.includes("s") ? box.y + box.h : handle.includes("n") ? box.y : pulled.y }, centerOf(box), box.rotation);
      gesture.current = { kind: "size", handle: handle as Handle, shift: { x: grip.x - p.x, y: grip.y - p.y }, parts, bounds: { x1: box.x, y1: box.y, x2: box.x + box.w, y2: box.y + box.h }, rest: restingLines(surroundings(), chosen) };
      return;
    }
    const also = event.shiftKey || event.ctrlKey || event.metaKey;
    const hit = partAt(p, (touch ? 20 : 4) / now.current.frame.s, surroundings());
    if (hit && also) {
      pickAlso(hit.id);
      return;
    }
    if (hit) {
      const alone = chosen.length === 1 && chosen[0] === hit.id;
      if (!chosen.includes(hit.id)) pick([hit.id], { checking: false, props: true });
      gesture.current = { kind: "press", id: hit.id, alone, from: at, touch };
      return;
    }
    // Where there is room for one column only, the panel comes back when nothing is chosen any more.
    const leave = () => pick([], chosen.length ? { props: false } : {});
    if (touch) {
      leave();
      if (looking().camera) pan(at);
      return;
    }
    gesture.current = { kind: "frame", from: p, base: also ? chosen : [] };
    if (!also) leave();
  };

  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const el = place.current;
    const { frame: at, snap } = now.current;
    if (!el || !at) return;
    const here = pointOf(event);
    el.style.setProperty("--hand-x", `${here.x}px`);
    el.style.setProperty("--hand-y", `${here.y}px`);
    if (fingers.current.has(event.pointerId)) fingers.current.set(event.pointerId, here);
    const own = gesture.current;
    const p = onCard(here);
    if (!own) {
      if (event.pointerType === "mouse" && !event.buttons) setOver(event.target instanceof Element && event.target.closest("[data-free], [data-handle]") ? null : (partAt(p, 4 / at.s, surroundings())?.id ?? null));
      return;
    }
    const reach = 5 / at.s;
    const free = !snap || event.altKey;
    const { room: space } = looking();
    switch (own.kind) {
      case "pan": {
        const { shown: card } = now.current.view;
        if (space) look({ camera: held(card, space, { scale: at.s, x: own.x + here.x - own.from.x, y: own.y + here.y - own.from.y }) });
        return;
      }
      case "pinch": {
        const [a, b] = [...fingers.current.values()];
        if (!a || !b || !space) return;
        const { shown: card } = now.current.view;
        const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const next = zoomed(card, space, { scale: own.scale, x: own.x, y: own.y }, (own.scale * Math.hypot(a.x - b.x, a.y - b.y)) / own.far, own.middle);
        look({ camera: held(card, space, { ...next, x: next.x + middle.x - own.middle.x, y: next.y + middle.y - own.middle.y }) });
        return;
      }
      case "frame": {
        const area = { x1: Math.min(own.from.x, p.x), y1: Math.min(own.from.y, p.y), x2: Math.max(own.from.x, p.x), y2: Math.max(own.from.y, p.y) };
        setLive({ guides: [], gaps: [], frame: area });
        const inside = partsIn(area, surroundings());
        pick([...own.base, ...inside.filter((id) => !own.base.includes(id))]);
        return;
      }
      case "press": {
        if (Math.hypot(here.x - own.from.x, here.y - own.from.y) < (own.touch ? 8 : 3)) return;
        const parts = partsOf(desk().picked);
        if (!parts.length) {
          gesture.current = null;
          sayLocked();
          return;
        }
        grab();
        setOver(null);
        gesture.current = {
          kind: "move",
          from: onCard(own.from),
          starts: new Map(parts.map(({ el: one }) => [one.id, { x: one.x, y: one.y }])),
          lines: linesOfAll(extentOfAll(parts)!, parts.map(({ el: one }) => one), now.current.view),
          rest: restingLines(surroundings(), desk().picked),
        };
        follow(event);
        return;
      }
      case "move": {
        const { dx, dy, guides } = moveBy({ dx: p.x - own.from.x, dy: p.y - own.from.y }, own.lines, free ? null : own.rest, { reach, straight: event.shiftKey });
        drag((design) => mapElements(design, desk().side, (one) => {
          const start = own.starts.get(one.id);
          return start ? tidy({ ...one, x: start.x + dx, y: start.y + dy }) : one;
        }));
        const [xs, ys] = [own.lines.xs, own.lines.ys];
        const bounds = { x1: Math.min(...xs) + dx, y1: Math.min(...ys) + dy, x2: Math.max(...xs) + dx, y2: Math.max(...ys) + dy };
        setLive({ guides, gaps: gapsOf(bounds, surroundings(), [...own.starts.keys()]) });
        return;
      }
      case "turn": {
        const angle = angleTo(own.centre, p, { steps: event.shiftKey, free });
        const [first] = own.parts;
        const alone = own.parts.length === 1;
        const by = alone ? angle - first.box.rotation : angleTo(own.centre, p, { free: true }) - own.from;
        const next = new Map(own.parts.map(({ el: one, box }) => [one.id, turned(one, box, event.shiftKey && !alone ? Math.round(by / 15) * 15 : by, own.centre)]));
        drag((design) => mapElements(design, desk().side, (one) => {
          const to = next.get(one.id);
          return to ? tidy({ ...one, x: to.x, y: to.y, rotation: to.rotation }) : one;
        }));
        setLive({ guides: [], gaps: [], angle: alone ? next.get(first.el.id)!.rotation : Math.round(by) });
        return;
      }
      case "size": {
        const [first] = own.parts;
        const to = { x: p.x + own.shift.x, y: p.y + own.shift.y };
        const guides: Guide[] = [];
        const alone = own.parts.length === 1;
        const alike = alone ? (first.el.type === "image" && own.handle.length === 2) !== event.shiftKey : true;
        const { shown: card, measure: ruler } = now.current.view;
        // A straight edge comes to rest on the lines of the others.
        if (alone && !free && !first.box.rotation && !(alike && own.handle.length === 2) && !(first.el.type === "text" && own.handle.length === 2)) {
          for (const [axis, wanted] of [["x", /[ew]/], ["y", /[ns]/]] as const) {
            if (!wanted.test(own.handle)) continue;
            const line = own.rest[axis === "x" ? "xs" : "ys"].reduce<number | null>((best, one) => (Math.abs(one - to[axis]) < Math.abs((best ?? to[axis] + reach) - to[axis]) ? one : best), null);
            if (line === null) continue;
            to[axis] = line;
            guides.push({ axis, at: line });
          }
        }
        let next: Map<string, CardElement>;
        if (alone) next = new Map([[first.el.id, resized(first.el, first.box, own.handle, to, { design: card, measure: ruler, alike })]]);
        else {
          const { x1, y1, x2, y2 } = own.bounds;
          const { scale } = pull({ x: x1, y: y1, w: x2 - x1, h: y2 - y1, rotation: 0 }, own.handle, to, { alike: true, least: 4 });
          const sizes = own.parts.flatMap(({ el: one }) => (one.type === "text" ? [one.size] : []));
          const by = Math.min(sizes.length ? TYPE_SIZE.max / Math.max(...sizes) : 99, Math.max(sizes.length ? TYPE_SIZE.min / Math.min(...sizes) : 0.01, scale));
          const fixed = { x: own.handle.includes("w") ? x2 : x1, y: own.handle.includes("n") ? y2 : y1 };
          next = new Map(own.parts.map(({ el: one }) => [one.id, grown(one, by, fixed)]));
        }
        drag((design) => mapElements(design, desk().side, (one) => {
          const to = next.get(one.id);
          // Only what the hand has changed. The words of a sample stay the ones of the card.
          return to ? tidy({ ...one, x: to.x, y: to.y, w: to.w, h: to.h, ...(to.type === "text" && { size: to.size }), ...(to.type === "shape" && { strokeWidth: to.strokeWidth, radius: to.radius }) } as CardElement) : one;
        }));
        const only = alone ? next.get(first.el.id)! : null;
        const all = only ? null : unionBounds([...next.values()].map((one) => boundsOf(boxOf(one, card, ruler))));
        const box = only && boxOf(only, card, ruler);
        setLive({ guides, gaps: [], size: box ? { w: box.w, h: box.h } : { w: all!.x2 - all!.x1, h: all!.y2 - all!.y1 } });
      }
    }
  };

  const release = (event: PointerEvent<HTMLDivElement>) => {
    fingers.current.delete(event.pointerId);
    const own = gesture.current;
    if (own?.kind === "pinch" && fingers.current.size) return;
    gesture.current = null;
    setLive(null);
    if (event.type === "pointercancel") {
      letGo();
      return;
    }
    if (own?.kind === "press") {
      // A click on one of several leaves this one.
      if (desk().picked.length > 1) pick([own.id]);
      // The second tap on a text goes into it. A mouse has the double click for that.
      else if (own.alone && own.touch) openPart(own.id);
    }
    drop();
  };

  const openPart = (id: string) => {
    const el = desk().line.now[desk().side].elements.find((one) => one.id === id);
    if (el?.type === "text" && !el.initials && !el.locked) write(id);
  };

  const elements = shown[side].elements;
  const chosen = elements.filter((el) => picked.includes(el.id));
  const hinted = hint ? elements.filter((el) => el.type === "text" && el.field === hint && isRendered(el, shown.details)) : [];
  const writer = writing ? elements.find((el) => el.id === writing) : undefined;
  const extent = chosen.length ? unionBounds(chosen.map((el) => extentOf(el, shown, measure))) : null;
  const set = (frame && camera ? { "--s": `${frame.s}px`, "--ox": `${frame.ox}px`, "--oy": `${frame.oy}px` } : {}) as CSSProperties;
  return (
    <div
      ref={place}
      className="mat mat-room"
      role="group"
      tabIndex={0}
      aria-label={side === "front" ? t("The front of the card") : t("The back of the card")}
      aria-describedby="mat-keys"
      data-over={over ? "" : undefined}
      data-people={people || undefined}
      style={{ "--w": shown.width, "--h": shown.height, "--b": shown.bleed, "--most": `${LARGEST}px`, "--square": unit === "mm" ? 72 / 2.54 : 36, ...set } as CSSProperties}
      onPointerDown={press}
      onPointerMove={follow}
      onPointerUp={release}
      onPointerCancel={release}
      onPointerLeave={() => setOver(null)}
      onDoubleClick={(event) => {
        if (!frame || (event.target instanceof Element && event.target.closest("[data-free]"))) return;
        const hit = partAt(onCard(pointOf(event)), 4 / frame.s, surroundings());
        if (hit) openPart(hit.id);
      }}
    >
      <p id="mat-keys" className="unseen">
        Arrow keys move the chosen part. N chooses the next one, Enter writes in a text.
      </p>
      <p className="unseen" aria-live="polite" data-user-content="">
        {chosen.map((el) => elementName(el, shown.details)).join(", ")}
      </p>
      <Squares axis="x" frame={frame} length={room?.w} />
      <Squares axis="y" frame={frame} length={room?.h} />
      <div className="mat-card" data-bleed={prefs.showBleed || undefined} data-user-content="">
        <CardSvg design={shown} side={side} measure={measure} bleed={prefs.showBleed ? shown.bleed : 0} omit={writing ? [writing] : undefined} role="img" aria-label={side === "front" ? t("Front of {name}", { name: shown.name }) : t("Back of {name}", { name: shown.name })}>
          {prefs.showBleed && shown.bleed > 0 && (
            <>
              <path className="mat-offcut" d={offcut(shown)} />
              <rect className="mat-trim" width={shown.width} height={shown.height} />
            </>
          )}
          {prefs.showSafe && shown.safe > 0 && <rect className="mat-safe" x={shown.safe} y={shown.safe} width={shown.width - shown.safe * 2} height={shown.height - shown.safe * 2} />}
        </CardSvg>
      </div>
      {frame && room && <Marks frame={frame} room={room} live={live} over={over} chosen={chosen} hinted={hinted} writing={writing} />}
      {frame && writer?.type === "text" && <Writer key={writer.id} el={writer} frame={frame} />}
      <Ruler axis="x" frame={frame} length={room?.w} unit={unit} chosen={extent && { from: extent.x1, to: extent.x2 }} />
      <Ruler axis="y" frame={frame} length={room?.h} unit={unit} chosen={extent && { from: extent.y1, to: extent.y2 }} />
      <span className="mat-corner" aria-hidden="true" translate="no">
        {unit === "mm" ? "cm" : "in"}
      </span>
      {children}
    </div>
  );
}

