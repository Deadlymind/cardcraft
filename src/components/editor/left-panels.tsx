"use client";

import { t as tr } from "@/i18n";
import { useLocale } from "@/use-locale";
import { cardError, displayDesign } from "@/lib/card/presentation";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { Circle, Copy, Download, FileUp, ImagePlus, Minus, Plus, QrCode, RectangleHorizontal, RectangleVertical, Square, Trash2, Type, Upload } from "lucide-react";
import { CardSvg } from "@/components/card/card-svg";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { downloadText } from "@/lib/card/export/download";
import { newIcon, newImage, newQr, newShape, newText } from "@/lib/card/factory";
import { ICONS, ICON_NAMES } from "@/lib/card/icons";
import { fileToImage } from "@/lib/card/image";
import { browserMeasure } from "@/lib/card/measure";
import { collectColors, parseDesignFile, recolorDesign, resizeDesign, serializeDesign, setDetail } from "@/lib/card/ops";
import { CUSTOM_SIZE_LIMITS, MAX_BLEED, MAX_SAFE, SIZE_PRESETS, sizeLabel } from "@/lib/card/sizes";
import { deleteDesign, saveDesign, setCurrentId } from "@/lib/card/storage";
import { TEMPLATES, applyTemplate, createDesign, templateDesign } from "@/lib/card/templates";
import { FIELD_KEYS, FIELD_LABELS, uid, type Background, type Design, type FieldKey } from "@/lib/card/types";
import { fileStem } from "@/lib/card/vcard";
import { cn } from "@/lib/utils";
import { ColorField, Field, LengthField, NumberField, Section, Segmented } from "./controls";
import { editor, library, setPrefs, useDisplayDesign, useEditor, useLibrary, usePrefs } from "./store";

const IMAGE_TYPES = "image/png,image/jpeg,image/webp,image/gif,image/svg+xml,image/avif";

async function pickImage(file: File | undefined) {
  if (!file) return null;
  if (!file.type.startsWith("image/")) {
    toast.error("That file is not an image");
    return null;
  }
  try {
    return await fileToImage(file);
  } catch (error) {
    toast.error(cardError(error, "Could not open that image"));
    return null;
  }
}

// ---------------------------------------------------------------------------------------------

export function TemplatesPanel() {
  useLocale();
  const current = useEditor((s) => s.design.template);
  return (
    <Section title="Templates">
      <p className="text-xs text-muted-foreground">Pick a starting point. Your details, card size and name are kept, and you can undo the switch.</p>
      <div className="grid grid-cols-2 gap-3">
        {TEMPLATES.map((t) => {
          const preview = displayDesign(templateDesign(t.id));
          return (
            <button
              key={t.id}
              type="button"
              aria-pressed={current === t.id}
              onClick={() => {
                editor.commit((d) => applyTemplate(d, t.id));
                editor.select([]);
                void editor.settleImages();
                toast.success(`${t.name} template applied`, { action: { label: "Undo", onClick: () => editor.undo() } });
              }}
              className={cn(
                "group flex flex-col gap-2 rounded-xl border bg-card p-2 text-left outline-none transition-colors hover:border-brand/60 focus-visible:ring-3 focus-visible:ring-ring/50",
                current === t.id && "border-brand ring-1 ring-brand",
              )}
            >
              <span className="flex h-20 items-center justify-center rounded-lg bg-pasteboard p-2">
                <CardSvg design={preview} side="front" aria-hidden="true" className="max-h-full max-w-full rounded-[2px] shadow-sm ring-1 ring-black/5" />
              </span>
              <span className="px-0.5 text-xs font-medium">{t.name}</span>
            </button>
          );
        })}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------

const PLACEHOLDERS: Record<FieldKey, string> = {
  name: "Full name",
  title: "What you do",
  company: "Company or studio",
  phone: "+1 555 010 0100",
  email: "you@example.com",
  website: "example.com",
  address: "Street, city",
  tagline: "A short line about your work",
  linkedin: "in/your-name",
  instagram: "@handle",
  social: "Any other handle",
};

export function DetailsPanel() {
  const { details } = useDisplayDesign();
  const elements = useEditor((s) => s.design[s.side].elements);
  const sideName = useEditor((s) => s.side);
  const shown = new Set(elements.filter((e) => e.type === "text" && e.field).map((e) => (e.type === "text" ? e.field : undefined)));
  return (
    <Section title="Your details">
      <p className="text-xs text-muted-foreground">
        These fill the linked text on both sides of the card, the QR code and the .vcf contact file. Leave a field empty to hide it.
      </p>
      <div className="grid gap-3">
        {FIELD_KEYS.map((key) => {
          const id = `detail-${key}`;
          const set = (value: string) => editor.commit((d) => setDetail(d, key, value), `detail-${key}`);
          return (
            <div key={key} className="grid gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor={id} className="text-xs text-muted-foreground">
                  {FIELD_LABELS[key]}
                </Label>
                {!shown.has(key) && (
                  <button
                    type="button"
                    onClick={() => {
                      const state = editor.get();
                      editor.add([newText(state.design, state.side, key === "name" ? "heading" : "body", key)]);
                      if (!state.design.details[key]) toast.message(tr(`Fill in “${FIELD_LABELS[key]}” to show it on the card`));
                    }}
                    className="rounded text-[11px] font-medium text-brand outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    {tr(`Add to ${sideName}`)}
                  </button>
                )}
              </div>
              {key === "address" ? (
                <Textarea dir="auto" id={id} value={details[key]} placeholder={PLACEHOLDERS[key]} rows={2} maxLength={400} onChange={(e) => set(e.target.value)} className="min-h-0 resize-none text-sm" />
              ) : (
                <Input
                  id={id}
                  value={details[key]}
                  dir={["phone", "email", "website", "linkedin", "instagram"].includes(key) ? "ltr" : "auto"}
                  placeholder={PLACEHOLDERS[key]}
                  maxLength={200}
                  type={key === "email" ? "email" : key === "phone" ? "tel" : "text"}
                  autoComplete="off"
                  onChange={(e) => set(e.target.value)}
                  className="h-8"
                />
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

// ---------------------------------------------------------------------------------------------

function AddButton({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" className="h-9 justify-start gap-2" onClick={onClick}>
      {icon}
      {label}
    </Button>
  );
}

export function ElementsPanel() {
  const fileRef = useRef<HTMLInputElement>(null);
  const add = (make: (design: Design, side: "front" | "back") => ReturnType<typeof newShape>) => {
    const state = editor.get();
    editor.add([make(state.design, state.side)]);
  };
  return (
    <>
      <Section title="Text">
        <div className="grid grid-cols-2 gap-2">
          <AddButton icon={<Type />} label="Heading" onClick={() => add((d, s) => newText(d, s, "heading"))} />
          <AddButton icon={<Type className="size-3!" />} label="Body text" onClick={() => add((d, s) => newText(d, s, "body"))} />
        </div>
        <p className="text-xs text-muted-foreground">Double-click text on the card to edit it in place.</p>
      </Section>
      <Section title="Shapes and lines">
        <div className="grid grid-cols-3 gap-2">
          <AddButton icon={<Square />} label="Box" onClick={() => add((d) => newShape(d, "rect"))} />
          <AddButton icon={<Circle />} label="Ellipse" onClick={() => add((d) => newShape(d, "ellipse"))} />
          <AddButton icon={<Minus />} label="Line" onClick={() => add((d) => newShape(d, "line"))} />
        </div>
      </Section>
      <Section title="Logo or photo">
        <input
          ref={fileRef}
          type="file"
          accept={IMAGE_TYPES}
          className="sr-only"
          tabIndex={-1}
          aria-label="Choose an image"
          onChange={async (e) => {
            const image = await pickImage(e.target.files?.[0]);
            e.target.value = "";
            if (image) add((d) => newImage(d, image));
          }}
        />
        <AddButton icon={<ImagePlus />} label="Upload an image" onClick={() => fileRef.current?.click()} />
        <p className="text-xs text-muted-foreground">PNG, JPEG, WebP, GIF or SVG. The picture is read by your browser and stays on this device.</p>
      </Section>
      <Section title="QR code">
        <div className="grid grid-cols-2 gap-2">
          <AddButton icon={<QrCode />} label="Contact" onClick={() => add((d) => newQr(d, "vcard"))} />
          <AddButton icon={<QrCode />} label="Link" onClick={() => add((d) => newQr(d, "url"))} />
        </div>
        <p className="text-xs text-muted-foreground">Contact codes hold your details as a vCard, so a phone camera can save you in one tap.</p>
      </Section>
      <Section title="Icons">
        <div className="grid grid-cols-6 gap-1.5">
          {ICON_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              aria-label={`Add ${ICONS[name].label} icon`}
              title={ICONS[name].label}
              onClick={() => add((d, s) => newIcon(d, s, name))}
              className="flex aspect-square items-center justify-center rounded-md border outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={ICONS[name].d} />
              </svg>
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------------------------

const BRAND_SWATCHES = ["#e4572e", "#d4a853", "#16a34a", "#0d9488", "#0f5cc0", "#2443ff", "#7c3aed", "#db2777", "#be123c", "#334155"];

function BackgroundControls() {
  useLocale();
  const background = useEditor((s) => s.design[s.side].background);
  const design = useEditor((s) => s.design);
  const fileRef = useRef<HTMLInputElement>(null);
  const colors = collectColors(design);
  const setType = (type: Background["type"]) => {
    if (type === background.type) return;
    if (type === "color") editor.setBackground({ type: "color", color: background.type === "gradient" ? background.from : "#ffffff" });
    else if (type === "gradient") editor.setBackground({ type: "gradient", kind: "linear", angle: 135, from: background.type === "color" ? background.color : "#ffffff", to: design.brand });
    else fileRef.current?.click();
  };
  return (
    <div className="grid gap-3">
      <input
        ref={fileRef}
        type="file"
        accept={IMAGE_TYPES}
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose a background image"
        onChange={async (e) => {
          const image = await pickImage(e.target.files?.[0]);
          e.target.value = "";
          if (image) editor.setBackground({ type: "image", ...image, tint: background.type === "image" ? background.tint : "#000000", tintOpacity: background.type === "image" ? background.tintOpacity : 0 });
        }}
      />
      <Segmented
        label="Background type"
        value={background.type}
        onChange={setType}
        options={[
          { value: "color", label: "Colour" },
          { value: "gradient", label: "Gradient" },
          { value: "image", label: "Image" },
        ]}
      />
      {background.type === "color" && <ColorField label="Colour" value={background.color} swatches={colors} onChange={(color) => editor.setBackground({ type: "color", color }, "bg")} />}
      {background.type === "gradient" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <ColorField label="From" value={background.from} onChange={(from) => editor.setBackground({ ...background, from }, "bg")} />
            <ColorField label="To" value={background.to} onChange={(to) => editor.setBackground({ ...background, to }, "bg")} />
          </div>
          <div className="grid grid-cols-2 items-end gap-2">
            <Field label="Style">
              <Segmented
                label="Gradient style"
                value={background.kind}
                onChange={(kind) => editor.setBackground({ ...background, kind })}
                options={[
                  { value: "linear", label: "Linear" },
                  { value: "radial", label: "Radial" },
                ]}
              />
            </Field>
            <NumberField label="Angle" value={background.angle} min={0} max={360} step={15} digits={0} suffix="°" disabled={background.kind === "radial"} onChange={(angle) => editor.setBackground({ ...background, angle }, "bg")} />
          </div>
        </>
      )}
      {background.type === "image" && (
        <>
          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
            <Upload /> Replace image
          </Button>
          <ColorField label="Tint" value={background.tint} onChange={(tint) => editor.setBackground({ ...background, tint }, "bg")} />
          <Field label={tr("Tint strength {amount}%", { amount: Math.round(background.tintOpacity * 100) })}>
            <Slider aria-label="Tint strength" value={[Math.round(background.tintOpacity * 100)]} min={0} max={90} step={5} onValueChange={([v]) => editor.setBackground({ ...background, tintOpacity: v / 100 }, "bg")} />
          </Field>
        </>
      )}
    </div>
  );
}

export function CardPanel() {
  useLocale();
  const design = useEditor((s) => s.design);
  const side = useEditor((s) => s.side);
  const prefs = usePrefs();
  const swapBase = useRef<{ design: Design; at: number } | null>(null);
  const portrait = design.height > design.width;
  const isCustom = !SIZE_PRESETS.some((p) => p.id === design.sizeId);

  // Fitting a design to a new size scales it down, so going straight back (Vertical then Horizontal,
  // or Europe then US) restores the design as it was instead of shrinking it a second time.
  const lastResize = useRef<{ before: Design; after: Design } | null>(null);
  const setSize = (width: number, height: number, sizeId: string) => {
    const clamp = (v: number) => Math.min(CUSTOM_SIZE_LIMITS.max, Math.max(CUSTOM_SIZE_LIMITS.min, v));
    const w = clamp(width);
    const h = clamp(height);
    const current = editor.get().design;
    const prev = lastResize.current;
    const back = prev !== null && prev.after === current && Math.abs(prev.before.width - w) < 0.01 && Math.abs(prev.before.height - h) < 0.01;
    editor.commit((d) => (back && prev ? { ...prev.before, sizeId } : resizeDesign(d, w, h, sizeId)), `size-${sizeId}`);
    lastResize.current = { before: current, after: editor.get().design };
  };

  const swapBrand = (color: string) => {
    const t = performance.now();
    // While the picker is being dragged, always recolour from the design as it was when the drag
    // began; chaining small swaps would let the tints drift.
    if (!swapBase.current || t - swapBase.current.at > 900) swapBase.current = { design: editor.get().design, at: t };
    else swapBase.current.at = t;
    const base = swapBase.current.design;
    editor.commit((d) => {
      const recolored = recolorDesign(base, color);
      return { ...d, brand: recolored.brand, front: recolored.front, back: recolored.back };
    }, "brand");
  };

  return (
    <>
      <Section title="Brand colour">
        <ColorField label="Swap the brand colour everywhere" value={design.brand} onChange={swapBrand} swatches={BRAND_SWATCHES} />
        <p className="text-xs text-muted-foreground">Recolours both sides in one step. Tints and shades of the old colour follow; neutrals stay as they are.</p>
      </Section>
      <Section title="Card size">
        <Field label="Size" htmlFor="card-size">
          <Select
            value={isCustom ? "custom" : design.sizeId}
            onValueChange={(id) => {
              if (id === "custom") {
                editor.commit((d) => ({ ...d, sizeId: "custom" }));
                return;
              }
              const preset = SIZE_PRESETS.find((p) => p.id === id)!;
              setPrefs({ unit: preset.unit });
              if (portrait) setSize(preset.height, preset.width, id);
              else setSize(preset.width, preset.height, id);
            }}
          >
            <SelectTrigger id="card-size" className="h-8 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SIZE_PRESETS.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name} <span className="text-muted-foreground">{sizeLabel(p.width, p.height, p.unit)}</span>
                </SelectItem>
              ))}
              <SelectItem value="custom">Custom size</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <LengthField label="Width" unit={prefs.unit} value={design.width} min={CUSTOM_SIZE_LIMITS.min} max={CUSTOM_SIZE_LIMITS.max} disabled={!isCustom} lazy onChange={(w) => setSize(w, design.height, "custom")} />
          <LengthField label="Height" unit={prefs.unit} value={design.height} min={CUSTOM_SIZE_LIMITS.min} max={CUSTOM_SIZE_LIMITS.max} disabled={!isCustom} lazy onChange={(h) => setSize(design.width, h, "custom")} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Segmented
            label="Orientation"
            value={portrait ? "portrait" : "landscape"}
            onChange={(o) => {
              if ((o === "portrait") !== portrait) setSize(design.height, design.width, design.sizeId);
            }}
            options={[
              { value: "landscape", label: "Horizontal", icon: <RectangleHorizontal /> },
              { value: "portrait", label: "Vertical", icon: <RectangleVertical /> },
            ]}
          />
          <Segmented
            label="Units"
            value={prefs.unit}
            onChange={(unit) => setPrefs({ unit })}
            options={[
              { value: "mm", label: tr("mm") },
              { value: "in", label: tr("in") },
            ]}
          />
        </div>
        <p translate="no" className="text-xs text-muted-foreground tabular">{tr("Trim size {size}", { size: sizeLabel(design.width, design.height, prefs.unit) })}</p>
      </Section>
      <Section title="Print guides">
        <div className="grid grid-cols-2 gap-2">
          <LengthField label="Bleed" unit={prefs.unit} value={design.bleed} min={0} max={MAX_BLEED} onChange={(bleed) => editor.commit((d) => ({ ...d, bleed }), "bleed")} />
          <LengthField label="Safe margin" unit={prefs.unit} value={design.safe} min={0} max={MAX_SAFE} onChange={(safe) => editor.commit((d) => ({ ...d, safe }), "safe")} />
        </div>
        <label className="flex items-center justify-between gap-3 text-sm">
          Show bleed and trim line <Switch checked={prefs.showBleed} onCheckedChange={(showBleed) => setPrefs({ showBleed })} />
        </label>
        <label className="flex items-center justify-between gap-3 text-sm">
          Show safe margin <Switch checked={prefs.showSafe} onCheckedChange={(showSafe) => setPrefs({ showSafe })} />
        </label>
        <label className="flex items-center justify-between gap-3 text-sm">
          Snap while dragging <Switch checked={prefs.snap} onCheckedChange={(snap) => setPrefs({ snap })} />
        </label>
        <p className="text-xs text-muted-foreground">
          Run backgrounds past the blue trim line to the red bleed edge, and keep text inside the green safe margin. Hold Alt to drag without snapping.
        </p>
      </Section>
      <Section title={`Background (${side})`}>
        <BackgroundControls />
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------------------------

export function DesignsPanel({ onOpen }: { onOpen: (design: Design) => void }) {
  const lang = useLocale();
  const designs = useLibrary();
  const currentId = useEditor((s) => s.design.id);
  const current = useEditor((s) => s.design);
  const importRef = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const list = designs.some((d) => d.id === currentId) ? designs.map((d) => (d.id === currentId ? current : d)) : [current, ...designs];

  const open = async (design: Design) => {
    await saveDesign(design).catch(() => undefined);
    library.upsert(design);
    onOpen(design);
  };

  return (
    <Section
      title="Your cards"
      action={
        <Button
          size="xs"
          variant="outline"
          onClick={() => {
            void open({ ...createDesign(current.template), name: "Untitled card" });
            toast.success("New card created");
          }}
        >
          <Plus /> New
        </Button>
      }
    >
      <p className="text-xs text-muted-foreground">Cards are saved automatically in this browser. Nothing is uploaded; export a file to move a card to another device.</p>
      <ul className="grid grid-cols-1 gap-2">
        {list.map((source) => {
          const d = displayDesign(source);
          return (
            <li key={d.id} className={cn("flex items-center gap-2 rounded-lg border p-1.5", d.id === currentId && "border-brand bg-brand-soft/40")}>
              <button
                type="button"
                onClick={() => d.id !== currentId && onOpen(source)}
                aria-current={d.id === currentId ? "true" : undefined}
                aria-label={tr("Open {name}", { name: d.name })}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="flex h-11 w-16 shrink-0 items-center justify-center rounded bg-pasteboard p-1">
                  <CardSvg design={d} side="front" measure={browserMeasure} aria-hidden="true" className="max-h-full max-w-full rounded-[1px] ring-1 ring-black/5" />
                </span>
                <span className="min-w-0">
                  <span dir="auto" translate="no" className="block truncate text-sm font-medium">{d.name}</span>
                  <span className="block text-[11px] text-muted-foreground">{d.id === currentId ? "Open now" : new Date(d.updatedAt).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" })}</span>
                </span>
              </button>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={tr("Duplicate {name}", { name: d.name })}
                title="Duplicate"
                onClick={() => {
                  void open({
                    ...source,
                    id: uid("d"),
                    name: `${source.name} copy`.slice(0, 80),
                    sampleCopy: { base: source.sampleCopy?.base ?? source.name, count: (source.sampleCopy?.count ?? 0) + 1 },
                    updatedAt: Date.now(),
                  });
                  toast.success("Card duplicated");
                }}
              >
                <Copy />
              </Button>
              {confirming === d.id ? (
                <Button
                  size="xs"
                  variant="destructive"
                  autoFocus
                  onBlur={() => setConfirming(null)}
                  onClick={async () => {
                    setConfirming(null);
                    await deleteDesign(d.id).catch(() => undefined);
                    library.remove(d.id);
                    if (d.id === currentId) {
                      const next = library.get()[0] ?? createDesign("minimal");
                      await open(next);
                    }
                    toast.success("Card deleted");
                  }}
                >
                  Delete?
                </Button>
              ) : (
                <Button size="icon-sm" variant="ghost" aria-label={tr("Delete {name}", { name: d.name })} title="Delete" onClick={() => setConfirming(d.id)}>
                  <Trash2 />
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <input
        ref={importRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-label="Choose a CardCraft file"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (file.size > 40 * 1024 * 1024) return void toast.error("That file is too large to be a card");
          const text = await file.text().catch(() => null);
          if (text === null) return void toast.error(tr("Could not read the file"));
          const design = parseDesignFile(text);
          if (!design) return void toast.error("That is not a CardCraft card file");
          const copy = { ...design, id: uid("d"), updatedAt: Date.now() };
          await open(copy);
          setCurrentId(copy.id);
          toast.success(<span translate="no">{tr("Imported “{name}”", { name: displayDesign(copy).name })}</span>);
        }}
      />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" onClick={() => importRef.current?.click()}>
          <FileUp /> Import JSON
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            const snapshot = displayDesign(editor.get().design);
            downloadText(serializeDesign(snapshot), `${fileStem(snapshot.name, tr("Card"))}.cardcraft.json`, "application/json");
            toast.success("Card file downloaded");
          }}
        >
          <Download /> Export JSON
        </Button>
      </div>
    </Section>
  );
}
