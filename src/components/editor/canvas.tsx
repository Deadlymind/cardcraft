"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import { CardSvg } from "@/components/card/card-svg";
import { cssFamily, fontKey } from "@/lib/card/fonts";
import {
  boundsIntersect,
  boundsOf,
  centerOf,
  normalizeAngle,
  rotatePoint,
  round2,
  snapAxis,
  unionBounds,
  type Bounds,
  type Box,
  type Point,
} from "@/lib/card/geometry";
import { browserMeasure, ensureFonts, fontsVersion, subscribeFonts, usedFontKeys } from "@/lib/card/measure";
import { patchElements, removeElements } from "@/lib/card/ops";
import { elementHeight, isRendered, layoutText, resolveText } from "@/lib/card/text";
import type { CardElement, Design, SideKey, TextElement } from "@/lib/card/types";
import { editor, useEditor, usePrefs } from "./store";

/** Empty space around the bleed, in points, so handles have room. */
const PAD = 22;
const HANDLE_PX = 9;
const SELECT = "#2f7bff";
const GUIDE = "#ff2bd6";
const MIN_SIZE = 2;

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

type Drag =
  | { kind: "move"; start: Point; client: Point; origin: Map<string, Box>; bounds: Bounds; targetsX: number[]; targetsY: number[]; started: boolean }
  | { kind: "resize"; handle: Handle; el: CardElement; box: Box; targetsX: number[]; targetsY: number[]; started: boolean }
  | { kind: "rotate"; el: CardElement; box: Box; started: boolean }
  | { kind: "marquee"; start: Point; keep: string[] };

function boxOf(el: CardElement, design: Design): Box {
  return { x: el.x, y: el.y, w: el.w, h: elementHeight(el, { details: design.details, measure: browserMeasure }), rotation: el.rotation };
}

function handlesFor(el: CardElement): Handle[] {
  if (el.type === "text") return ["nw", "ne", "se", "sw", "e", "w"];
  if (el.type === "icon" || el.type === "qr") return ["nw", "ne", "se", "sw"];
  if (el.type === "shape" && el.shape === "line") return ["e", "w"];
  return ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
}

function handlePoint(handle: Handle, b: Box): Point {
  const x = handle.includes("w") ? b.x : handle.includes("e") ? b.x + b.w : b.x + b.w / 2;
  const y = handle.includes("n") ? b.y : handle.includes("s") ? b.y + b.h : b.y + b.h / 2;
  return { x, y };
}

const CURSORS = ["ns-resize", "nesw-resize", "ew-resize", "nwse-resize"];
const HANDLE_ANGLE: Record<Handle, number> = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 };

function handleCursor(handle: Handle, rotation: number): string {
  const angle = (((HANDLE_ANGLE[handle] + rotation) % 180) + 180) % 180;
  return CURSORS[Math.round(angle / 45) % 4];
}

/** Snap lines: the card's edges, centre and safe margin, plus the edges and centres of other elements. */
function snapTargets(design: Design, side: SideKey, exclude: Set<string>): { x: number[]; y: number[] } {
  const x = [0, design.width / 2, design.width, design.safe, design.width - design.safe];
  const y = [0, design.height / 2, design.height, design.safe, design.height - design.safe];
  for (const el of design[side].elements) {
    if (exclude.has(el.id) || !isRendered(el, design.details)) continue;
    const b = boundsOf(boxOf(el, design));
    x.push(b.x1, (b.x1 + b.x2) / 2, b.x2);
    y.push(b.y1, (b.y1 + b.y2) / 2, b.y2);
  }
  return { x, y };
}

function TextEditor({ el, design, scale, outer }: { el: TextElement; design: Design; scale: number; outer: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const side = useEditor((s) => s.side);
  const value = el.field ? design.details[el.field] : el.text;
  const layout = layoutText(el, resolveText(el, design.details), browserMeasure);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.focus({ preventScroll: true });
    node.select();
  }, []);

  const finish = () => {
    const state = editor.get();
    const current = state.design[state.side].elements.find((e) => e.id === el.id);
    editor.setEditing(null);
    if (current?.type === "text" && !current.field && !current.text.trim()) editor.commit((d) => removeElements(d, side, [el.id]));
  };

  return (
    <textarea
      ref={ref}
      aria-label="Edit text"
      value={value}
      spellCheck={false}
      onChange={(e) => {
        const text = e.target.value;
        if (el.field) {
          const field = el.field;
          editor.commit((d) => ({ ...d, details: { ...d.details, [field]: text } }), `type-${el.id}`);
        } else {
          editor.commit((d) => patchElements(d, side, [el.id], () => ({ text })), `type-${el.id}`);
        }
      }}
      onBlur={finish}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) e.currentTarget.blur();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute z-10 m-0 resize-none overflow-hidden border-0 bg-transparent p-0 outline-1 outline-dashed"
      style={{
        left: (el.x + outer) * scale,
        top: (el.y + outer) * scale,
        width: el.w * scale,
        height: layout.height * scale + 2,
        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
        transformOrigin: `${(el.w * scale) / 2}px ${(layout.height * scale) / 2}px`,
        fontFamily: `"${cssFamily(el.font)}", sans-serif`,
        fontWeight: Number(fontKey(el.font, el.weight).split("-").pop()),
        fontSize: el.size * scale,
        lineHeight: el.lineHeight,
        letterSpacing: `${el.spacing}em`,
        textAlign: el.align,
        textTransform: el.upper ? "uppercase" : undefined,
        color: el.color,
        caretColor: el.color,
        outlineColor: SELECT,
        outlineOffset: 2,
        fontKerning: "none",
        fontVariantLigatures: "none",
        whiteSpace: "pre-wrap",
      }}
    />
  );
}

export function Canvas({ zoom }: { zoom: number }) {
  const design = useEditor((s) => s.design);
  const side = useEditor((s) => s.side);
  const selection = useEditor((s) => s.selection);
  const editingId = useEditor((s) => s.editingId);
  const prefs = usePrefs();
  useSyncExternalStore(subscribeFonts, fontsVersion, () => 0);

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const [guides, setGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] });
  const [marquee, setMarquee] = useState<Bounds | null>(null);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setViewport({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const fontKeys = usedFontKeys(design).sort().join(",");
  useEffect(() => {
    void ensureFonts(fontKeys ? fontKeys.split(",") : []);
  }, [fontKeys]);

  const outer = design.bleed + PAD;
  const totalW = design.width + outer * 2;
  const totalH = design.height + outer * 2;
  const fit = viewport.w > 0 ? Math.min((viewport.w - 16) / totalW, (viewport.h - 16) / totalH) : 1.5;
  const scale = Math.max(0.3, fit * zoom);
  const px = 1 / scale;

  const elements = design[side].elements;
  const selected = useMemo(() => elements.filter((e) => selection.includes(e.id) && isRendered(e, design.details)), [elements, selection, design.details]);
  const single = selected.length === 1 ? selected[0] : null;
  const editing = editingId ? elements.find((e) => e.id === editingId) : null;

  const toCard = useCallback(
    (e: { clientX: number; clientY: number }): Point => {
      const rect = svgRef.current!.getBoundingClientRect();
      return { x: (e.clientX - rect.left) / scale - outer, y: (e.clientY - rect.top) / scale - outer };
    },
    [scale, outer],
  );

  const capture = (e: ReactPointerEvent) => {
    try {
      svgRef.current?.setPointerCapture(e.pointerId);
    } catch {
      // The pointer is already gone.
    }
  };

  const beginMove = (e: ReactPointerEvent, ids: string[]) => {
    const state = editor.get();
    const movable = state.design[state.side].elements.filter((el) => ids.includes(el.id) && !el.locked);
    if (movable.length === 0) return;
    const origin = new Map(movable.map((el) => [el.id, boxOf(el, state.design)]));
    const bounds = unionBounds([...origin.values()].map(boundsOf))!;
    const targets = snapTargets(state.design, state.side, new Set(origin.keys()));
    drag.current = { kind: "move", start: toCard(e), client: { x: e.clientX, y: e.clientY }, origin, bounds, targetsX: targets.x, targetsY: targets.y, started: false };
    capture(e);
  };

  const onElementDown = (el: CardElement, e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    containerRef.current?.focus({ preventScroll: true });
    const state = editor.get();
    if (e.shiftKey) {
      editor.toggleSelect(el.id);
      return;
    }
    const ids = state.selection.includes(el.id) ? state.selection : [el.id];
    if (ids !== state.selection) editor.select(ids);
    beginMove(e, ids);
  };

  const onBackgroundDown = (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    containerRef.current?.focus({ preventScroll: true });
    const state = editor.get();
    if (e.pointerType !== "mouse") {
      if (!e.shiftKey) editor.select([]);
      return;
    }
    drag.current = { kind: "marquee", start: toCard(e), keep: e.shiftKey ? state.selection : [] };
    if (!e.shiftKey) editor.select([]);
    capture(e);
  };

  const onHandleDown = (handle: Handle | "rotate", e: ReactPointerEvent) => {
    if (e.button !== 0 || !single) return;
    e.stopPropagation();
    const state = editor.get();
    const box = boxOf(single, state.design);
    if (handle === "rotate") drag.current = { kind: "rotate", el: single, box, started: false };
    else {
      const targets = snapTargets(state.design, state.side, new Set([single.id]));
      drag.current = { kind: "resize", handle, el: single, box, targetsX: targets.x, targetsY: targets.y, started: false };
    }
    capture(e);
  };

  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = toCard(e);
    const snapOn = prefs.snap && !e.altKey;
    const threshold = 5 * px;
    const start = () => {
      if (d.kind !== "marquee" && !d.started) {
        d.started = true;
        editor.checkpoint();
      }
    };

    if (d.kind === "marquee") {
      const area = { x1: Math.min(d.start.x, p.x), y1: Math.min(d.start.y, p.y), x2: Math.max(d.start.x, p.x), y2: Math.max(d.start.y, p.y) };
      setMarquee(area);
      const state = editor.get();
      const hit = state.design[state.side].elements
        .filter((el) => !el.locked && isRendered(el, state.design.details) && boundsIntersect(boundsOf(boxOf(el, state.design)), area))
        .map((el) => el.id);
      editor.select([...new Set([...d.keep, ...hit])]);
      return;
    }

    if (d.kind === "move") {
      if (!d.started && Math.hypot(e.clientX - d.client.x, e.clientY - d.client.y) < 3) return;
      start();
      let dx = p.x - d.start.x;
      let dy = p.y - d.start.y;
      if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      const lines: { x: number[]; y: number[] } = { x: [], y: [] };
      if (snapOn) {
        const b = d.bounds;
        const sx = snapAxis([b.x1 + dx, (b.x1 + b.x2) / 2 + dx, b.x2 + dx], d.targetsX, threshold);
        const sy = snapAxis([b.y1 + dy, (b.y1 + b.y2) / 2 + dy, b.y2 + dy], d.targetsY, threshold);
        dx += sx.offset;
        dy += sy.offset;
        if (sx.line !== null) lines.x.push(sx.line);
        if (sy.line !== null) lines.y.push(sy.line);
      }
      setGuides(lines);
      const side_ = editor.get().side;
      editor.apply((design_) =>
        patchElements(design_, side_, [...d.origin.keys()], (el) => {
          const o = d.origin.get(el.id)!;
          return { x: round2(o.x + dx), y: round2(o.y + dy) };
        }),
      );
      return;
    }

    if (d.kind === "rotate") {
      start();
      const c = centerOf(d.box);
      let angle = (Math.atan2(p.y - c.y, p.x - c.x) * 180) / Math.PI + 90;
      if (e.shiftKey) angle = Math.round(angle / 15) * 15;
      else {
        const nearest = Math.round(angle / 45) * 45;
        if (Math.abs(angle - nearest) < 3) angle = nearest;
      }
      const rotation = normalizeAngle(angle);
      editor.apply((design_) => patchElements(design_, editor.get().side, [d.el.id], () => ({ rotation })));
      return;
    }

    // Resize, worked out in the element's own unrotated frame so rotated elements behave.
    start();
    const b = d.box;
    const c0 = centerOf(b);
    const lp = rotatePoint(p, c0, -b.rotation);
    const h = d.handle;
    let left = b.x;
    let right = b.x + b.w;
    let top = b.y;
    let bottom = b.y + b.h;
    if (h.includes("w")) left = Math.min(lp.x, right - MIN_SIZE);
    if (h.includes("e")) right = Math.max(lp.x, left + MIN_SIZE);
    if (h.includes("n")) top = Math.min(lp.y, bottom - MIN_SIZE);
    if (h.includes("s")) bottom = Math.max(lp.y, top + MIN_SIZE);
    const corner = h.length === 2;
    const el = d.el;
    const locked = corner && (el.type === "text" || el.type === "icon" || el.type === "qr" || e.shiftKey);
    const lines: { x: number[]; y: number[] } = { x: [], y: [] };
    if (locked) {
      const f = Math.max((right - left) / b.w, (bottom - top) / b.h, MIN_SIZE / Math.min(b.w, b.h));
      if (h.includes("w")) left = right - b.w * f;
      else right = left + b.w * f;
      if (h.includes("n")) top = bottom - b.h * f;
      else bottom = top + b.h * f;
    } else if (snapOn && !b.rotation) {
      if (h.includes("w") || h.includes("e")) {
        const s = snapAxis([h.includes("w") ? left : right], d.targetsX, threshold);
        if (s.line !== null) {
          if (h.includes("w")) left += s.offset;
          else right += s.offset;
          lines.x.push(s.line);
        }
      }
      if (h.includes("n") || h.includes("s")) {
        const s = snapAxis([h.includes("n") ? top : bottom], d.targetsY, threshold);
        if (s.line !== null) {
          if (h.includes("n")) top += s.offset;
          else bottom += s.offset;
          lines.y.push(s.line);
        }
      }
    }
    setGuides(lines);
    const w = right - left;
    let hh = bottom - top;
    let patch: Partial<CardElement> = {};
    if (el.type === "text") {
      const f = corner ? w / b.w : 1;
      const size = round2(Math.max(2, el.size * f));
      const next: TextElement = { ...el, w, size };
      hh = layoutText(next, resolveText(next, editor.get().design.details), browserMeasure).height;
      if (corner && h.includes("n")) top = bottom - hh;
      patch = { size };
    }
    const centre = rotatePoint({ x: (left + right) / 2, y: top + hh / 2 }, c0, b.rotation);
    patch = { ...patch, x: round2(centre.x - w / 2), y: round2(centre.y - hh / 2), w: round2(w), h: round2(hh) };
    if (el.type === "shape" && el.shape === "line") delete patch.h;
    editor.apply((design_) => patchElements(design_, editor.get().side, [el.id], () => patch));
  };

  const endDrag = (e: ReactPointerEvent) => {
    if (!drag.current) return;
    drag.current = null;
    setGuides({ x: [], y: [] });
    setMarquee(null);
    try {
      svgRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Nothing was captured.
    }
  };

  const singleBox = single ? boxOf(single, design) : null;
  const groupBounds = selected.length > 1 ? unionBounds(selected.map((el) => boundsOf(boxOf(el, design)))) : null;
  const b = design.bleed;
  const ring = `M${-b} ${-b}h${design.width + b * 2}v${design.height + b * 2}h${-(design.width + b * 2)}zM0 0v${design.height}h${design.width}v${-design.height}z`;
  const handleSize = HANDLE_PX * px;

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="application"
      aria-label={`Card canvas, ${side} side. Select elements here or in the Layers list, then use the arrow keys to move them.`}
      data-canvas=""
      className="relative flex h-full w-full items-center justify-center overflow-auto bg-pasteboard outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-inset"
    >
      <div className="relative shrink-0" style={{ width: totalW * scale, height: totalH * scale }}>
        <CardSvg
          ref={svgRef}
          design={design}
          side={side}
          measure={browserMeasure}
          bleed={design.bleed}
          pad={PAD}
          hitAreas
          omit={editingId ? [editingId] : undefined}
          width={totalW * scale}
          height={totalH * scale}
          className="block select-none"
          onPointerDown={onBackgroundDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onDoubleClick={() => {
            // The pointer is captured by the canvas while dragging, so the double-click lands here
            // rather than on the element; the first click has already selected it.
            const picked = editor.selected();
            if (picked.length === 1 && picked[0].type === "text" && !picked[0].locked) editor.setEditing(picked[0].id);
          }}
          elementProps={(el) =>
            el.locked
              ? { style: { pointerEvents: "none" } }
              : {
                  onPointerDown: (e) => onElementDown(el, e),
                  style: { cursor: "move", touchAction: "none" },
                }
          }
        >
          <g pointerEvents="none">
            {prefs.showBleed ? (
              <>
                {b > 0 && <path d={ring} fillRule="evenodd" fill="#ef4444" opacity={0.1} />}
                {b > 0 && <rect x={-b} y={-b} width={design.width + b * 2} height={design.height + b * 2} fill="none" stroke="#ef4444" strokeWidth={px} strokeDasharray={`${4 * px} ${3 * px}`} />}
                <rect x={0} y={0} width={design.width} height={design.height} fill="none" stroke="#0ea5e9" strokeWidth={px} />
              </>
            ) : (
              <>
                {b > 0 && <path d={ring} fillRule="evenodd" fill="var(--pasteboard)" />}
                <rect x={0} y={0} width={design.width} height={design.height} fill="none" stroke="currentColor" strokeOpacity={0.18} strokeWidth={px} />
              </>
            )}
            {prefs.showSafe && design.safe > 0 && (
              <rect
                x={design.safe}
                y={design.safe}
                width={Math.max(0, design.width - design.safe * 2)}
                height={Math.max(0, design.height - design.safe * 2)}
                fill="none"
                stroke="#22c55e"
                strokeWidth={px}
                strokeDasharray={`${3 * px} ${3 * px}`}
              />
            )}
            {guides.x.map((x, i) => (
              <line key={`x${i}`} x1={x} x2={x} y1={-outer} y2={design.height + outer} stroke={GUIDE} strokeWidth={px} />
            ))}
            {guides.y.map((y, i) => (
              <line key={`y${i}`} y1={y} y2={y} x1={-outer} x2={design.width + outer} stroke={GUIDE} strokeWidth={px} />
            ))}
            {selected.map((el) => {
              if (el.id === editingId) return null;
              const box = boxOf(el, design);
              const c = centerOf(box);
              return (
                <rect
                  key={el.id}
                  x={box.x}
                  y={box.y}
                  width={box.w}
                  height={box.h}
                  transform={box.rotation ? `rotate(${box.rotation} ${c.x} ${c.y})` : undefined}
                  fill="none"
                  stroke={SELECT}
                  strokeWidth={1.25 * px}
                  strokeDasharray={el.locked ? `${3 * px} ${2 * px}` : undefined}
                />
              );
            })}
            {groupBounds && (
              <rect
                x={groupBounds.x1}
                y={groupBounds.y1}
                width={groupBounds.x2 - groupBounds.x1}
                height={groupBounds.y2 - groupBounds.y1}
                fill="none"
                stroke={SELECT}
                strokeWidth={px}
                strokeDasharray={`${4 * px} ${3 * px}`}
              />
            )}
            {marquee && <rect x={marquee.x1} y={marquee.y1} width={marquee.x2 - marquee.x1} height={marquee.y2 - marquee.y1} fill={SELECT} fillOpacity={0.1} stroke={SELECT} strokeWidth={px} />}
          </g>
          {single && singleBox && !single.locked && single.id !== editingId && (
            <g transform={singleBox.rotation ? `rotate(${singleBox.rotation} ${centerOf(singleBox).x} ${centerOf(singleBox).y})` : undefined}>
              <line
                x1={singleBox.x + singleBox.w / 2}
                x2={singleBox.x + singleBox.w / 2}
                y1={singleBox.y}
                y2={singleBox.y - 18 * px}
                stroke={SELECT}
                strokeWidth={px}
                pointerEvents="none"
              />
              <circle
                data-handle="rotate"
                cx={singleBox.x + singleBox.w / 2}
                cy={singleBox.y - 18 * px}
                r={handleSize * 0.6}
                fill="#ffffff"
                stroke={SELECT}
                strokeWidth={1.25 * px}
                style={{ cursor: "grab", touchAction: "none" }}
                onPointerDown={(e) => onHandleDown("rotate", e)}
              />
              {handlesFor(single).map((handle) => {
                const p = handlePoint(handle, singleBox);
                return (
                  <rect
                    key={handle}
                    data-handle={handle}
                    x={p.x - handleSize / 2}
                    y={p.y - handleSize / 2}
                    width={handleSize}
                    height={handleSize}
                    rx={handleSize * 0.2}
                    fill="#ffffff"
                    stroke={SELECT}
                    strokeWidth={1.25 * px}
                    style={{ cursor: handleCursor(handle, singleBox.rotation), touchAction: "none" }}
                    onPointerDown={(e) => onHandleDown(handle, e)}
                  />
                );
              })}
            </g>
          )}
        </CardSvg>
        {editing?.type === "text" && <TextEditor key={editing.id} el={editing} design={design} scale={scale} outer={outer} />}
      </div>
    </div>
  );
}
