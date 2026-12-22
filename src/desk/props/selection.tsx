"use client";
import { AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignHorizontalSpaceBetween, AlignStartHorizontal, AlignStartVertical, AlignVerticalSpaceBetween, ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, Copy, Eye, EyeOff, ImagePlus, Lock, LockOpen, Trash2 } from "lucide-react";
import { useState } from "react";
import { plural, t } from "@/i18n";
import { dpiOf } from "@/lib/card/check";
import { normalizeAngle } from "@/lib/card/geometry";
import { ICON_NAMES, ICONS } from "@/lib/card/icons";
import { partName, restack, type StackMove } from "@/lib/card/ops";
import { qrMatrix, qrPayload } from "@/lib/card/qr";
import { DEFAULT_LOOK, FIELD_LABELS, type CardElement, type IconElement, type ImageElement, type QrElement, type ShapeElement, type TextElement } from "@/lib/card/types";
import { inCode } from "@/lib/card/vcard";
import { Choice, ColorField, figure, LengthField, NumberField, Pick, SliderField, Switch, TextField } from "@/ui/field";
import { type Edge, linedUp, spreadOut } from "../gestures";
import { duplicate, edit, patch, put, remove, useDesk } from "../store";
import { fieldNames } from "../team";
import { useView } from "../view";
import { FindingItem } from "./findings";
import { Group, setter, shared, useColors } from "./shared";
import { TypeGroup } from "./type";

// ---------------------------------------------------------------- for all kinds

const edges: { edge: Edge; label: string; icon: typeof Copy }[] = [
  { edge: "left", label: "Align left", icon: AlignStartVertical },
  { edge: "middle", label: "Centre horizontally", icon: AlignCenterVertical },
  { edge: "right", label: "Align right", icon: AlignEndVertical },
  { edge: "top", label: "Align top", icon: AlignStartHorizontal },
  { edge: "centre", label: "Centre vertically", icon: AlignCenterHorizontal },
  { edge: "bottom", label: "Align bottom", icon: AlignEndHorizontal },
];
const moves: { move: StackMove; label: string; icon: typeof Copy }[] = [
  { move: "front", label: "Bring to front", icon: ArrowUpToLine },
  { move: "forward", label: "Bring forward", icon: ArrowUp },
  { move: "backward", label: "Send backward", icon: ArrowDown },
  { move: "back", label: "Send to back", icon: ArrowDownToLine },
];

function Arrange({ parts }: { parts: CardElement[] }) {
  const { shown, measure } = useView();
  const side = useDesk((s) => s.side);
  const room = { design: shown, side, measure };
  const put_ = (moved: ReturnType<typeof linedUp>) => patch([...moved.keys()], (el) => moved.get(el.id)! as Partial<CardElement>);
  const free = parts.filter((el) => !el.locked).length;
  return (
    <Group title={parts.length > 1 ? "Line them up" : "Line it up"}>
      <div className="signs" role="group" aria-label={parts.length > 1 ? t("Line the chosen parts up with each other") : t("Line it up with the safe margin, and the second time with the edge")}>
        {edges.map(({ edge, label, icon: Sign }) => (
          <button key={edge} type="button" className="sign" aria-label={label} title={t(label)} disabled={!free} onClick={() => put_(linedUp(parts, edge, room))}>
            <Sign size={19} aria-hidden="true" />
          </button>
        ))}
        {parts.length > 2 && (
          <>
            <button type="button" className="sign" aria-label="The same space across" title={t("The same space across")} onClick={() => put_(spreadOut(parts, "x", room))}>
              <AlignHorizontalSpaceBetween size={19} aria-hidden="true" />
            </button>
            <button type="button" className="sign" aria-label="The same space down" title={t("The same space down")} onClick={() => put_(spreadOut(parts, "y", room))}>
              <AlignVerticalSpaceBetween size={19} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      <div className="signs" role="group" aria-label="Order">
        {moves.map(({ move, label, icon: Sign }) => (
          <button key={move} type="button" className="sign" aria-label={label} title={t(label)} onClick={() => edit((design) => restack(design, side, parts.map(({ id }) => id), move))}>
            <Sign size={19} aria-hidden="true" />
          </button>
        ))}
      </div>
    </Group>
  );
}

function Place({ parts }: { parts: CardElement[] }) {
  const { unit } = useView();
  const set = setter(parts);
  const [el] = parts;
  const alone = parts.length === 1;
  const square = el.type === "icon" || el.type === "qr";
  const line = el.type === "shape" && el.shape === "line";
  const far = 1200;
  return (
    <Group title="Position and size">
      {alone && (
        <div className="pair">
          <LengthField label="From the left" unit={unit} value={el.x} min={-far} max={far} onChange={(x) => set({ x }, "x")} />
          <LengthField label="From the top" unit={unit} value={el.y} min={-far} max={far} onChange={(y) => set({ y }, "y")} />
          <LengthField label={square ? "Size" : line ? "Length" : "Width"} unit={unit} value={el.w} min={1} max={far} onChange={(w) => set(square ? { w, h: w } : { w }, "w")} />
          {el.type !== "text" && !square && <LengthField label={line ? "Thickness" : "Height"} unit={unit} value={el.h} min={0.1} max={far} onChange={(h) => set({ h }, "h")} />}
          <NumberField label="Rotation" value={el.rotation} min={-180} max={180} digits={1} unit="°" onChange={(rotation) => set({ rotation: normalizeAngle(rotation) }, "turn")} />
        </div>
      )}
      <SliderField label="Opacity" value={shared(parts, (one) => Math.round(one.opacity * 100))} min={0} max={100} unit="%" onChange={(value) => set({ opacity: value / 100 }, "opacity")} />
    </Group>
  );
}

/** Foil or raised varnish on a part. The finish itself is chosen once for the card, in the 3D preview. */
function Finish({ parts }: { parts: CardElement[] }) {
  const { design } = useView();
  const look = design.look ?? DEFAULT_LOOK;
  const ids = parts.map(({ id }) => id);
  const on = look.finish !== "none" && ids.every((id) => look.parts.includes(id));
  const toggle = (next: boolean) =>
    edit((now) => {
      const own = now.look ?? DEFAULT_LOOK;
      const rest = own.parts.filter((id) => !ids.includes(id));
      return { ...now, look: { ...own, finish: own.finish === "none" ? "foil" : own.finish, parts: next ? [...rest, ...ids] : rest } };
    });
  return (
    <Group title="Finish">
      <Switch label={look.finish === "raised" ? t("Raised varnish") : t("Foil")} help={t("Printers ask for a page of its own for it. The PDF brings one along.")} checked={on} onChange={toggle} />
      <button type="button" className="words" onClick={() => put({ window: "preview" })}>
        Look at it in the 3D preview
      </button>
    </Group>
  );
}

// ---------------------------------------------------------------- one kind each

function ShapeGroup({ parts }: { parts: ShapeElement[] }) {
  const set = setter(parts);
  const colors = useColors();
  const lines = parts.every((el) => el.shape === "line");
  const stroke = shared(parts, (el) => el.stroke);
  return (
    <Group title={lines ? "Line" : "Colour and outline"}>
      <ColorField label={lines ? "Colour" : "Fill"} value={shared(parts, (el) => el.fill)} none={lines ? undefined : "No fill"} swatches={colors} onChange={(fill) => set({ fill }, "fill")} />
      {!lines && (
        <>
          <ColorField label="Outline" value={stroke} none="No outline" swatches={colors} onChange={(color) => set((el) => ({ stroke: color, strokeWidth: color && !el.strokeWidth ? 1 : el.strokeWidth }), "stroke")} />
          <div className="pair">
            <NumberField label="Outline width" value={shared(parts, (el) => el.strokeWidth)} min={0} max={40} step={0.25} digits={2} unit="pt" onChange={(strokeWidth) => set({ strokeWidth }, "width")} />
            {parts.every((el) => el.shape === "rect") && <NumberField label="Corner radius" value={shared(parts, (el) => el.radius)} min={0} max={500} digits={1} unit="pt" onChange={(radius) => set({ radius }, "radius")} />}
          </div>
        </>
      )}
      {lines && <Switch label="Rounded ends" checked={parts.every((el) => el.radius > 0)} onChange={(on) => set({ radius: on ? 100 : 0 })} />}
    </Group>
  );
}

function ImageGroup({ el, onPicture }: { el: ImageElement; onPicture: () => void }) {
  const set = setter([el]);
  return (
    <Group title="Picture">
      <button type="button" className="plain" onClick={onPicture}>
        <ImagePlus size={18} aria-hidden="true" />
        Replace image
      </button>
      <Choice
        legend="Image fit"
        value={el.fit}
        onChange={(fit) => set({ fit })}
        options={[
          { value: "cover", label: "Fill the box" },
          { value: "contain", label: "Show all" },
        ]}
      />
      <SliderField label="Rounded corners" value={Math.round(el.radius * 100)} min={0} max={100} unit="%" onChange={(value) => set({ radius: value / 100 }, "radius")} />
      <p className="fine">{t("{width} × {height} px, about {dpi} DPI at this size.", { width: el.naturalWidth, height: el.naturalHeight, dpi: Math.floor(dpiOf(el, el, el.fit)) })}</p>
    </Group>
  );
}

function IconGroup({ parts }: { parts: IconElement[] }) {
  const set = setter(parts);
  const colors = useColors();
  const icon = shared(parts, (el) => el.icon);
  const [el] = parts;
  return (
    <Group title="Icon">
      <div className="icon-tiles" role="group" aria-label="Icon">
        {ICON_NAMES.map((name) => (
          <button key={name} type="button" aria-label={ICONS[name].label} title={t(ICONS[name].label)} aria-pressed={icon === name} onClick={() => set({ icon: name })}>
            <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={ICONS[name].d} />
            </svg>
          </button>
        ))}
      </div>
      <div className="pair">
        <ColorField label="Colour" value={shared(parts, (one) => one.color)} swatches={colors} onChange={(color) => set({ color }, "color")} />
        <NumberField label="Line weight" value={shared(parts, (one) => one.stroke)} min={0.5} max={4} step={0.25} digits={2} onChange={(stroke) => set({ stroke }, "stroke")} />
      </div>
      {parts.length === 1 && el.field && (
        <p className="linked">
          <span>{t(`Hidden while the ${FIELD_LABELS[el.field].toLowerCase()} detail is empty.`)}</span>
          <button type="button" className="words" onClick={() => set({ field: undefined })}>
            Always show
          </button>
        </p>
      )}
    </Group>
  );
}

function QrGroup({ el }: { el: QrElement }) {
  const { shown } = useView();
  const set = setter([el]);
  const colors = useColors();
  const payload = qrPayload(el, shown.details);
  const matrix = qrMatrix(payload, el.ecc);
  return (
    <Group title="QR code">
      <Choice
        legend="QR code content"
        value={el.mode}
        onChange={(mode) => set({ mode })}
        options={[
          { value: "vcard", label: "Contact (vCard)" },
          { value: "url", label: "Link" },
        ]}
      />
      {el.mode === "url" && <TextField label="Link" value={el.value} dir="ltr" translate="no" inputMode="url" spellCheck={false} maxLength={2000} placeholder={shown.details.website || "example.com"} onChange={(value) => set({ value }, "value")} />}
      <p className="fine">
        {matrix
          ? t("{size} × {size} squares, {bytes} bytes.", { size: matrix.size, bytes: new TextEncoder().encode(payload).length })
          : payload
            ? t("There is too much text for a QR code. Shorten the details or lower the error correction.")
            : t("Add a link, or fill in the website detail, to generate the code.")}
      </p>
      {el.mode === "vcard" && matrix && <p className="fine">{t("Who reads it gets: {fields}.", { fields: fieldNames(inCode(shown.details)) })}</p>}
      <div className="pair">
        <ColorField label="Colour" value={el.color} swatches={colors} onChange={(color) => set({ color }, "color")} />
        <ColorField label="Background" value={el.background} none="No background" swatches={colors} onChange={(background) => set({ background }, "ground")} />
      </div>
      <Pick label="Error correction" value={el.ecc} onChange={(ecc) => set({ ecc: ecc as QrElement["ecc"] })}>
        <option value="L">{t("Low: smallest code")}</option>
        <option value="M">{t("Medium: recommended")}</option>
        <option value="Q">{t("High")}</option>
        <option value="H">{t("Highest: survives damage")}</option>
      </Pick>
      <Switch label="Quiet zone around the code" checked={el.quiet} onChange={(quiet) => set({ quiet })} />
    </Group>
  );
}

// ---------------------------------------------------------------- everything about the choice

/** The name of a layer, to write over. Empty again, it follows what is on the card. */
function Title({ el }: { el: CardElement }) {
  const { shown } = useView();
  const [typed, setTyped] = useState<string | null>(null);
  const name = partName(el, shown.details);
  const done = () => {
    if (typed !== null && typed.trim() !== name) edit((design) => ({ ...design, front: renamed(design.front), back: renamed(design.back) }));
    setTyped(null);
  };
  const renamed = (side: typeof shown.front) => (side.elements.some(({ id }) => id === el.id) ? { ...side, elements: side.elements.map((one) => (one.id === el.id ? { ...one, label: typed!.trim().slice(0, 80) || undefined, sampleLabel: undefined } : one)) } : side);
  return (
    <input
      className="props-name"
      type="text"
      aria-label="Name of this layer"
      dir="auto"
      autoComplete="off"
      spellCheck={false}
      maxLength={80}
      data-user-content=""
      value={typed ?? name}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={done}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") setTyped(null);
      }}
    />
  );
}

export function Selection({ onPicture }: { onPicture: () => void }) {
  const { shown, findings } = useView();
  const side = useDesk((s) => s.side);
  const picked = useDesk((s) => s.picked);
  const parts = shown[side].elements.filter((el) => picked.includes(el.id));
  if (!parts.length) return null;
  const [el] = parts;
  const alone = parts.length === 1;
  const about = findings.filter(({ ids }) => alone && ids.includes(el.id));
  const locked = parts.every((one) => one.locked);
  const hidden = parts.every((one) => one.hidden);
  const ids = parts.map(({ id }) => id);
  const kind = shared(parts, (one) => one.type);
  return (
    <div className="props" key={ids.join()}>
      <header>
        {alone ? <Title el={el} /> : <h2>{plural(parts.length, "{count} element selected", "{count} elements selected")}</h2>}
        <div className="signs">
          <button type="button" className="sign" aria-label="Duplicate" title={t("Duplicate")} onClick={duplicate}>
            <Copy size={18} aria-hidden="true" />
          </button>
          <button type="button" className="sign" aria-label={locked ? "Unlock" : "Lock"} title={locked ? t("Unlock") : t("Lock")} aria-pressed={locked} onClick={() => patch(ids, () => ({ locked: locked ? undefined : true }))}>
            {locked ? <Lock size={18} aria-hidden="true" /> : <LockOpen size={18} aria-hidden="true" />}
          </button>
          <button type="button" className="sign" aria-label={hidden ? "Show" : "Hide"} title={hidden ? t("Show") : t("Hide")} aria-pressed={hidden} onClick={() => patch(ids, () => ({ hidden: hidden ? undefined : true }))}>
            {hidden ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
          <button type="button" className="sign" aria-label="Delete" title={locked ? t("Unlock it first") : t("Delete")} disabled={locked} onClick={() => remove(ids)}>
            <Trash2 size={18} aria-hidden="true" />
          </button>
        </div>
      </header>
      {about.length > 0 && (
        <ul className="props-findings">
          {about.map((finding) => (
            <FindingItem key={finding.id} finding={finding} quiet />
          ))}
        </ul>
      )}
      {kind === "text" && <TypeGroup parts={parts as TextElement[]} />}
      {kind === "shape" && <ShapeGroup parts={parts as ShapeElement[]} />}
      {kind === "icon" && <IconGroup parts={parts as IconElement[]} />}
      {alone && el.type === "image" && <ImageGroup el={el} onPicture={onPicture} />}
      {alone && el.type === "qr" && <QrGroup el={el} />}
      <Arrange parts={parts} />
      <Place parts={parts} />
      <Finish parts={parts} />
      {!alone && <p className="fine">{t("{count} parts move, grow and turn together. Shift and a click adds or takes away one.", { count: figure(parts.length) })}</p>}
    </div>
  );
}
