"use client";
import { AlignCenter, AlignLeft, AlignRight, Check, ChevronDown, Unlink2 } from "lucide-react";
import { locale, t } from "@/i18n";
import { cssFamily, fontFamily, FONTS, nearestWeight, WEIGHT_NAMES } from "@/lib/card/fonts";
import { patchElements } from "@/lib/card/ops";
import { writeDetail } from "@/lib/card/team";
import { FIELD_LABELS, type TextElement } from "@/lib/card/types";
import { Choice, ColorField, NumberField, Pick, SliderField, Switch, TextField } from "@/ui/field";
import { Menu } from "@/ui/menu";
import { TYPE_SIZE } from "../gestures";
import { desk, edit, put, thePerson } from "../store";
import { useView } from "../view";
import { Group, setter, shared, useColors } from "./shared";

/** The typefaces, each one written in itself. */
function Typeface({ value, onChange }: { value: string | null; onChange: (font: string) => void }) {
  const now = value ? fontFamily(value) : null;
  return (
    <div className="field">
      <span className="field-title">Font</span>
      <Menu
        className="typeface"
        name={now ? t("Font: {name}", { name: now.name }) : t("Font: mixed")}
        button={
          <>
            <span translate="no" style={{ fontFamily: now ? `"${cssFamily(now.id)}"` : undefined }}>
              {now?.name ?? t("Mixed")}
            </span>
            <ChevronDown size={16} aria-hidden="true" />
          </>
        }
      >
        <div className="typefaces" translate="no">
          {FONTS.map((font) => (
            <button key={font.id} type="button" data-close="" aria-pressed={font.id === value} style={{ fontFamily: `"${cssFamily(font.id)}"` }} onClick={() => onChange(font.id)}>
              {font.name}
              {font.id === value && <Check size={17} aria-hidden="true" />}
            </button>
          ))}
        </div>
      </Menu>
    </div>
  );
}

/** What stands in one text: its own words, or a detail of the card. */
function Words({ el }: { el: TextElement }) {
  const { shown } = useView();
  if (el.initials)
    return (
      <p className="linked">
        <span>{el.initials === "name" ? t("The initials of the name") : t("The initials of the company")}</span>
        <button type="button" className="words" onClick={() => edit((design) => patchElements(design, desk().side, [el.id], () => ({ initials: el.initials === "name" ? "company" : "name" }) as Partial<TextElement>))}>
          {el.initials === "name" ? "Use the company" : "Use the name"}
        </button>
      </p>
    );
  if (!el.field) return <TextField label="Text content" rows={2} maxLength={2000} value={el.text} onChange={(text) => edit((design) => patchElements(design, desk().side, [el.id], () => ({ text, sampleText: undefined }) as Partial<TextElement>), `text-${el.id}`)} />;
  const { field } = el;
  return (
    <>
      <TextField label={FIELD_LABELS[field]} rows={field === "address" || field === "tagline" ? 2 : undefined} maxLength={400} value={shown.details[field]} onFocus={() => put({ hint: field })} onBlur={() => put({ hint: null })} onChange={(value) => edit((design) => writeDetail(design, thePerson(), field, value), `detail-${field}`)} />
      <p className="linked">
        <span>{t("Linked to {field}", { field: t(FIELD_LABELS[field]) })}</span>
        <button
          type="button"
          className="words"
          title={t("The words stay, and no longer follow the detail")}
          onClick={() => edit((design) => patchElements(design, desk().side, [el.id], () => ({ field: undefined, text: shown.details[field] }) as Partial<TextElement>))}
        >
          <Unlink2 size={15} aria-hidden="true" /> Unlink
        </button>
      </p>
    </>
  );
}

export function TypeGroup({ parts }: { parts: TextElement[] }) {
  const set = setter(parts);
  const colors = useColors();
  const font = shared(parts, (el) => el.font);
  const weights = font ? fontFamily(font).weights : [];
  const weight = shared(parts, (el) => nearestWeight(el.font, el.weight));
  return (
    <>
      {parts.length === 1 && (
        <Group title="Text">
          <Words el={parts[0]} />
        </Group>
      )}
      <Group title="Type">
        <div className="pair">
          <Typeface value={font} onChange={(next) => set((el) => ({ font: next, weight: nearestWeight(next, el.weight) }))} />
          <Pick label="Weight" value={weight === null || !font ? "" : String(weight)} onChange={(next) => set({ weight: Number(next) })}>
            {(weight === null || !font) && <option value="">{t("Mixed")}</option>}
            {weights.map((one) => (
              <option key={one} value={one}>
                {one === 300 && locale() !== "en" ? t("Light weight") : t(WEIGHT_NAMES[one] ?? String(one))}
              </option>
            ))}
          </Pick>
          <NumberField label="Size" value={shared(parts, (el) => el.size)} min={TYPE_SIZE.min} max={TYPE_SIZE.max} step={0.5} digits={2} unit="pt" onChange={(size) => set({ size }, "size")} />
          <ColorField label="Colour" value={shared(parts, (el) => el.color)} swatches={colors} onChange={(color) => set({ color }, "color")} />
        </div>
        <div className="row">
          <Choice
            legend="Text alignment"
            quiet
            value={shared(parts, (el) => el.align)}
            onChange={(align) => set({ align })}
            options={[
              { value: "left", label: "Align text left", icon: <AlignLeft size={19} /> },
              { value: "center", label: "Centre text", icon: <AlignCenter size={19} /> },
              { value: "right", label: "Align text right", icon: <AlignRight size={19} /> },
            ]}
          />
          <button type="button" className="sign" aria-label="All capitals" title={t("All capitals")} aria-pressed={shared(parts, (el) => Boolean(el.upper)) === true} onClick={() => set({ upper: parts.every((el) => el.upper) ? undefined : true })}>
            <span aria-hidden="true" translate="no" className="capitals">
              AA
            </span>
          </button>
        </div>
        <SliderField label="Letter spacing" value={shared(parts, (el) => Math.round(el.spacing * 1000) / 10)} min={-10} max={60} step={1} digits={1} unit="%" onChange={(value) => set({ spacing: value / 100 }, "spacing")} />
        <SliderField label="Line height" value={shared(parts, (el) => el.lineHeight)} min={0.7} max={3} step={0.05} digits={2} onChange={(lineHeight) => set({ lineHeight: Math.round(lineHeight * 100) / 100 }, "leading")} />
        <Switch label="Keep it on one line" help={t("Words that are too long get smaller instead of breaking.")} checked={parts.every((el) => el.fit)} onChange={(on) => set({ fit: on || undefined })} />
      </Group>
    </>
  );
}
