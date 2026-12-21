"use client";

import { locale, t } from "@/i18n";
import { cardError, displayDesign } from "@/lib/card/presentation";

import { useRef } from "react";
import { toast } from "sonner";
import {
  AlignCenter,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignLeft,
  AlignRight,
  AlignStartHorizontal,
  AlignStartVertical,
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  ArrowUpToLine,
  CaseUpper,
  Copy,
  Link2Off,
  Lock,
  MousePointerClick,
  Trash2,
  Unlock,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { FONTS, WEIGHT_NAMES, cssFamily, fontFamily, nearestWeight } from "@/lib/card/fonts";
import { boundsOf, normalizeAngle, round2, unionBounds } from "@/lib/card/geometry";
import { ICONS, ICON_NAMES } from "@/lib/card/icons";
import { fileToImage } from "@/lib/card/image";
import { browserMeasure } from "@/lib/card/measure";
import { collectColors, restack, setDetail, type StackMove } from "@/lib/card/ops";
import { qrMatrix, qrPayload } from "@/lib/card/qr";
import { mm } from "@/lib/card/sizes";
import { elementHeight } from "@/lib/card/text";
import { FIELD_LABELS, type CardElement, type Design, type IconElement, type ImageElement, type QrElement, type ShapeElement, type TextElement } from "@/lib/card/types";
import { ColorField, Field, LengthField, NumberField, Section, Segmented } from "./controls";
import { editor, useDisplayDesign, useEditor, usePrefs } from "./store";

function IconButton({ label, onClick, children, pressed, disabled }: { label: string; onClick: () => void; children: React.ReactNode; pressed?: boolean; disabled?: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant={pressed ? "secondary" : "outline"} size="icon-sm" aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

type AlignMode = "left" | "hcenter" | "right" | "top" | "vcenter" | "bottom";

function alignSelection(mode: AlignMode) {
  const { design: source, side, selection } = editor.get();
  const design = displayDesign(source);
  const items = design[side].elements.filter((e) => selection.includes(e.id) && !e.locked);
  if (items.length === 0) return;
  const ctx = { details: design.details, measure: browserMeasure };
  const bounds = new Map(items.map((el) => [el.id, boundsOf({ x: el.x, y: el.y, w: el.w, h: elementHeight(el, ctx), rotation: el.rotation })]));
  // One element lines up with the card; several line up with each other.
  const frame = items.length === 1 ? { x1: 0, y1: 0, x2: design.width, y2: design.height } : unionBounds([...bounds.values()])!;
  editor.patch(
    items.map((e) => e.id),
    (el) => {
      const b = bounds.get(el.id)!;
      let dx = 0;
      let dy = 0;
      if (mode === "left") dx = frame.x1 - b.x1;
      if (mode === "right") dx = frame.x2 - b.x2;
      if (mode === "hcenter") dx = (frame.x1 + frame.x2) / 2 - (b.x1 + b.x2) / 2;
      if (mode === "top") dy = frame.y1 - b.y1;
      if (mode === "bottom") dy = frame.y2 - b.y2;
      if (mode === "vcenter") dy = (frame.y1 + frame.y2) / 2 - (b.y1 + b.y2) / 2;
      return { x: round2(el.x + dx), y: round2(el.y + dy) };
    },
  );
}

function ArrangeSection({ elements }: { elements: CardElement[] }) {
  const ids = elements.map((e) => e.id);
  const allLocked = elements.every((e) => e.locked);
  const move = (m: StackMove) => {
    const { side } = editor.get();
    editor.commit((d) => restack(d, side, ids, m));
  };
  return (
    <Section title="Arrange">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={elements.length === 1 ? "Align to card" : "Align selection"}>
        <IconButton label="Align left" onClick={() => alignSelection("left")}>
          <AlignStartVertical />
        </IconButton>
        <IconButton label="Centre horizontally" onClick={() => alignSelection("hcenter")}>
          <AlignCenterVertical />
        </IconButton>
        <IconButton label="Align right" onClick={() => alignSelection("right")}>
          <AlignEndVertical />
        </IconButton>
        <IconButton label="Align top" onClick={() => alignSelection("top")}>
          <AlignStartHorizontal />
        </IconButton>
        <IconButton label="Centre vertically" onClick={() => alignSelection("vcenter")}>
          <AlignCenterHorizontal />
        </IconButton>
        <IconButton label="Align bottom" onClick={() => alignSelection("bottom")}>
          <AlignEndHorizontal />
        </IconButton>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <IconButton label="Bring to front" onClick={() => move("front")}>
          <ArrowUpToLine />
        </IconButton>
        <IconButton label="Bring forward" onClick={() => move("forward")}>
          <ArrowUp />
        </IconButton>
        <IconButton label="Send backward" onClick={() => move("backward")}>
          <ArrowDown />
        </IconButton>
        <IconButton label="Send to back" onClick={() => move("back")}>
          <ArrowDownToLine />
        </IconButton>
        <span className="mx-0.5 w-px self-stretch bg-border" />
        <IconButton label={allLocked ? "Unlock" : "Lock"} pressed={allLocked} onClick={() => editor.patch(ids, () => ({ locked: allLocked ? undefined : true }))}>
          {allLocked ? <Lock /> : <Unlock />}
        </IconButton>
        <IconButton label="Duplicate (Ctrl+D)" onClick={() => editor.duplicate()}>
          <Copy />
        </IconButton>
        <IconButton label="Delete" onClick={() => editor.remove(ids)}>
          <Trash2 />
        </IconButton>
      </div>
      <p className="text-xs text-muted-foreground">{elements.length === 1 ? "Align buttons line the element up with the card." : "Align buttons line the selected elements up with each other."}</p>
    </Section>
  );
}

function GeometrySection({ el, design }: { el: CardElement; design: Design }) {
  const { unit } = usePrefs();
  const set = (patch: Partial<CardElement>, tag: string) => editor.patch([el.id], () => patch, `${tag}-${el.id}`);
  const square = el.type === "icon" || el.type === "qr";
  const isLine = el.type === "shape" && el.shape === "line";
  const big = mm(400);
  return (
    <Section title="Position and size">
      <div className="grid grid-cols-2 gap-2">
        <LengthField label="X" unit={unit} value={el.x} min={-big} max={big} onChange={(x) => set({ x }, "x")} />
        <LengthField label="Y" unit={unit} value={el.y} min={-big} max={big} onChange={(y) => set({ y }, "y")} />
        <LengthField label={square ? "Size" : isLine ? "Length" : "Width"} unit={unit} value={el.w} min={1} max={big} onChange={(w) => set(square ? { w, h: w } : { w }, "w")} />
        {el.type !== "text" && !square && <LengthField label={isLine ? "Thickness" : "Height"} unit={unit} value={el.h} min={0.1} max={big} onChange={(h) => set({ h }, "h")} />}
        <NumberField label="Rotation" value={el.rotation} min={-180} max={180} step={1} digits={1} suffix="°" onChange={(r) => set({ rotation: normalizeAngle(r) }, "rot")} />
        <NumberField label="Opacity" value={Math.round(el.opacity * 100)} min={0} max={100} step={5} digits={0} suffix="%" onChange={(o) => set({ opacity: o / 100 }, "op")} />
      </div>
      {el.type === "qr" && el.w < mm(15) && <p className="text-xs text-amber-600 dark:text-amber-400">QR codes smaller than about 15 mm can be hard to scan.</p>}
      {design.safe > 0 && el.type === "text" && (el.x < design.safe - 0.5 || el.x + el.w > design.width - design.safe + 0.5) && (
        <p className="text-xs text-muted-foreground">This text box reaches outside the safe margin.</p>
      )}
    </Section>
  );
}

function TextSection({ el, colors }: { el: TextElement; colors: string[] }) {
  const { details } = useDisplayDesign();
  const set = (patch: Partial<TextElement>, tag?: string) => editor.patch([el.id], () => patch, tag ? `${tag}-${el.id}` : undefined);
  const family = fontFamily(el.font);
  return (
    <Section title="Text">
      {el.field ? (
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
            <span translate="no">{t("Linked to {field}", { field: t(FIELD_LABELS[el.field]) })}</span>
            <button
              type="button"
              onClick={() => set({ field: undefined, text: details[el.field!] })}
              className="inline-flex items-center gap-1 rounded font-medium text-brand outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Link2Off className="size-3" /> Unlink
            </button>
          </div>
          <Textarea
            dir="auto"
            aria-label={FIELD_LABELS[el.field]}
            value={details[el.field]}
            rows={2}
            maxLength={400}
            onChange={(e) => {
              const field = el.field!;
              const value = e.target.value;
              editor.commit((d) => setDetail(d, field, value), `detail-${field}`);
            }}
            className="min-h-0 resize-none text-sm"
          />
        </div>
      ) : (
        <Textarea dir="auto" aria-label="Text content" value={el.text} rows={2} maxLength={2000} onChange={(e) => set({ text: e.target.value }, "text")} className="min-h-0 resize-none text-sm" />
      )}
      <Field label="Font" htmlFor="font-family">
        <Select value={family.id} onValueChange={(font) => set({ font, weight: nearestWeight(font, el.weight) })}>
          <SelectTrigger id="font-family" className="h-8 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(["Sans", "Serif", "Display", "Mono", "Script"] as const).map((category) => (
              <SelectGroup key={category}>
                <SelectLabel>{category}</SelectLabel>
                {FONTS.filter((f) => f.category === category).map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    <span translate="no" style={{ fontFamily: `"${cssFamily(f.id)}", sans-serif` }}>{f.name}</span>
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Weight" htmlFor="font-weight">
          <Select value={String(nearestWeight(family.id, el.weight))} onValueChange={(w) => set({ weight: Number(w) })}>
            <SelectTrigger id="font-weight" className="h-8 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {family.weights.map((w) => (
                <SelectItem key={w} value={String(w)}>
                  <span translate="no">{w === 300 && locale() !== "en" ? t("Light weight") : WEIGHT_NAMES[w] ? t(WEIGHT_NAMES[w]) : w}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <NumberField label="Size" value={el.size} min={3} max={200} step={0.5} digits={2} suffix="pt" onChange={(size) => set({ size }, "size")} />
        <NumberField label="Letter spacing" value={el.spacing * 100} min={-10} max={100} step={1} digits={1} suffix="%" onChange={(v) => set({ spacing: v / 100 }, "spacing")} />
        <NumberField label="Line height" value={el.lineHeight} min={0.7} max={3} step={0.05} digits={2} onChange={(lineHeight) => set({ lineHeight }, "lh")} />
      </div>
      <div className="flex items-center gap-2">
        <Segmented
          label="Text alignment"
          value={el.align}
          onChange={(align) => set({ align })}
          options={[
            { value: "left", label: "Align text left", icon: <AlignLeft /> },
            { value: "center", label: "Centre text", icon: <AlignCenter /> },
            { value: "right", label: "Align text right", icon: <AlignRight /> },
          ]}
        />
        <IconButton label="All capitals" pressed={Boolean(el.upper)} onClick={() => set({ upper: el.upper ? undefined : true })}>
          <CaseUpper />
        </IconButton>
      </div>
      <ColorField label="Colour" value={el.color} swatches={colors} onChange={(color) => set({ color }, "color")} />
      {el.size < 6 && <p className="text-xs text-amber-600 dark:text-amber-400">Text under 6 pt is hard to read in print.</p>}
    </Section>
  );
}

function ShapeSection({ el, colors }: { el: ShapeElement; colors: string[] }) {
  const set = (patch: Partial<ShapeElement>, tag?: string) => editor.patch([el.id], () => patch, tag ? `${tag}-${el.id}` : undefined);
  const isLine = el.shape === "line";
  return (
    <Section title={isLine ? "Line" : el.shape === "ellipse" ? "Ellipse" : "Rectangle"}>
      <ColorField label={isLine ? "Colour" : "Fill"} value={el.fill} allowNone={!isLine} swatches={colors} onChange={(fill) => set({ fill }, "fill")} />
      {!isLine && (
        <>
          <ColorField label="Outline" value={el.stroke} allowNone onChange={(stroke) => set({ stroke, strokeWidth: stroke && !el.strokeWidth ? 1 : el.strokeWidth }, "stroke")} />
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="Outline width" value={el.strokeWidth} min={0} max={40} step={0.25} digits={2} suffix="pt" onChange={(strokeWidth) => set({ strokeWidth }, "sw")} />
            {el.shape === "rect" && <NumberField label="Corner radius" value={el.radius} min={0} max={500} step={1} digits={1} suffix="pt" onChange={(radius) => set({ radius }, "radius")} />}
          </div>
        </>
      )}
      {isLine && (
        <label className="flex items-center justify-between gap-3 text-sm">
          Rounded ends <Switch checked={el.radius > 0} onCheckedChange={(on) => set({ radius: on ? 100 : 0 })} />
        </label>
      )}
    </Section>
  );
}

function ImageSection({ el }: { el: ImageElement }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const set = (patch: Partial<ImageElement>, tag?: string) => editor.patch([el.id], () => patch, tag ? `${tag}-${el.id}` : undefined);
  return (
    <Section title="Image">
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/avif"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose a replacement image"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          try {
            set(await fileToImage(file));
          } catch (error) {
            toast.error(cardError(error, "Could not open that image"));
          }
        }}
      />
      <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
        <Upload /> Replace image
      </Button>
      <Field label="Fit">
        <Segmented
          label="Image fit"
          value={el.fit}
          onChange={(fit) => set({ fit })}
          options={[
            { value: "cover", label: "Fill the box" },
            { value: "contain", label: "Show all" },
          ]}
        />
      </Field>
      <Field label={t("Rounded corners {amount}%", { amount: Math.round(el.radius * 100) })}>
        <Slider aria-label="Rounded corners" value={[Math.round(el.radius * 100)]} min={0} max={100} step={5} onValueChange={([v]) => set({ radius: v / 100 }, "radius")} />
      </Field>
      <p className="text-xs text-muted-foreground tabular">
        {t("{width} × {height} px, about {dpi} DPI at this size.", {
          width: el.naturalWidth,
          height: el.naturalHeight,
          dpi: Math.round((el.fit === "contain" ? Math.max : Math.min)(el.naturalWidth / (el.w / 72), el.naturalHeight / (el.h / 72))),
        })}
      </p>
    </Section>
  );
}

function IconSection({ el, colors }: { el: IconElement; colors: string[] }) {
  const set = (patch: Partial<IconElement>, tag?: string) => editor.patch([el.id], () => patch, tag ? `${tag}-${el.id}` : undefined);
  return (
    <Section title="Icon">
      <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Icon">
        {ICON_NAMES.map((name) => (
          <button
            key={name}
            type="button"
            aria-label={ICONS[name].label}
            aria-pressed={el.icon === name}
            title={ICONS[name].label}
            onClick={() => set({ icon: name })}
            className={`flex aspect-square items-center justify-center rounded-md border outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 ${el.icon === name ? "border-brand bg-brand-soft text-brand" : ""}`}
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={ICONS[name].d} />
            </svg>
          </button>
        ))}
      </div>
      <ColorField label="Colour" value={el.color} swatches={colors} onChange={(color) => set({ color }, "color")} />
      <NumberField label="Line weight" value={el.stroke} min={0.5} max={4} step={0.25} digits={2} onChange={(stroke) => set({ stroke }, "stroke")} />
      {el.field && (
        <p className="text-xs text-muted-foreground">
          {t(`Hidden while the ${FIELD_LABELS[el.field].toLowerCase()} detail is empty.`)}{" "}
          <button type="button" className="font-medium text-brand hover:underline" onClick={() => set({ field: undefined })}>
            Always show
          </button>
        </p>
      )}
    </Section>
  );
}

function QrSection({ el, design }: { el: QrElement; design: Design }) {
  const set = (patch: Partial<QrElement>, tag?: string) => editor.patch([el.id], () => patch, tag ? `${tag}-${el.id}` : undefined);
  const payload = qrPayload(el, design.details);
  const matrix = qrMatrix(payload, el.ecc);
  return (
    <Section title="QR code">
      <Field label="Contains">
        <Segmented
          label="QR code content"
          value={el.mode}
          onChange={(mode) => set({ mode })}
          options={[
            { value: "vcard", label: "Contact (vCard)" },
            { value: "url", label: "Link" },
          ]}
        />
      </Field>
      {el.mode === "url" && (
        <Field label="Link" htmlFor="qr-url">
          <Input dir="ltr" translate="no" id="qr-url" value={el.value} maxLength={2000} placeholder={design.details.website || "example.com"} onChange={(e) => set({ value: e.target.value }, "value")} className="h-8" spellCheck={false} />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-2">
        <ColorField label="Colour" value={el.color} onChange={(color) => set({ color }, "color")} />
        <ColorField label="Background" value={el.background} allowNone onChange={(background) => set({ background }, "bg")} />
      </div>
      <Field label="Error correction" htmlFor="qr-ecc">
        <Select value={el.ecc} onValueChange={(ecc) => set({ ecc: ecc as QrElement["ecc"] })}>
          <SelectTrigger id="qr-ecc" className="h-8 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="L">Low: smallest code</SelectItem>
            <SelectItem value="M">Medium: recommended</SelectItem>
            <SelectItem value="Q">High</SelectItem>
            <SelectItem value="H">Highest: survives damage</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <label className="flex items-center justify-between gap-3 text-sm">
        Quiet zone around the code <Switch checked={el.quiet} onCheckedChange={(quiet) => set({ quiet })} />
      </label>
      <p className="text-xs text-muted-foreground tabular">
        {matrix
          ? t("{size} × {size} modules, {bytes} bytes. Keep the code dark on a light background.", { size: matrix.size, bytes: new TextEncoder().encode(payload).length })
          : payload
            ? "There is too much text for a QR code. Shorten the details or lower the error correction."
            : "Add a link, or fill in the website detail, to generate the code."}
      </p>
    </Section>
  );
}

export function Inspector() {
  const design = useDisplayDesign();
  const side = useEditor((s) => s.side);
  const selection = useEditor((s) => s.selection);
  const elements = design[side].elements.filter((e) => selection.includes(e.id));
  const colors = collectColors(design);

  if (elements.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 px-6 py-10 text-center text-sm text-muted-foreground">
        <MousePointerClick className="size-6 text-brand" />
        <p>Select something on the card to change it. Shift-click to select several, or drag across the canvas.</p>
        <dl className="grid w-full grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-start text-xs">
          <dt className="font-mono">Arrows</dt>
          <dd>Nudge (Shift for bigger steps)</dd>
          <dt dir="ltr" className="font-mono">Ctrl+Z / Y</dt>
          <dd>Undo and redo</dd>
          <dt dir="ltr" className="font-mono">Ctrl+D</dt>
          <dd>Duplicate</dd>
          <dt className="font-mono">Del</dt>
          <dd>Delete</dd>
          <dt className="font-mono">Enter</dt>
          <dd>Edit the selected text</dd>
          <dt dir="ltr" className="font-mono">[ and ]</dt>
          <dd>Send backward, bring forward</dd>
        </dl>
      </div>
    );
  }

  const el = elements.length === 1 ? elements[0] : null;
  return (
    <div>
      {!el && (
        <Section title={t("{count} elements selected", { count: elements.length })}>
          <p className="text-xs text-muted-foreground">Drag to move them together, or use the arrow keys.</p>
        </Section>
      )}
      {el?.type === "text" && <TextSection el={el} colors={colors} />}
      {el?.type === "shape" && <ShapeSection el={el} colors={colors} />}
      {el?.type === "image" && <ImageSection el={el} />}
      {el?.type === "icon" && <IconSection el={el} colors={colors} />}
      {el?.type === "qr" && <QrSection el={el} design={design} />}
      {el && <GeometrySection el={el} design={design} />}
      <ArrangeSection elements={elements} />
    </div>
  );
}
