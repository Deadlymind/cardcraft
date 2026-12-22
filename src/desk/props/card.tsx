"use client";
import { ImagePlus } from "lucide-react";
import { useState } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { mixHex } from "@/lib/card/color";
import { recolorDesign, withSide } from "@/lib/card/ops";
import { onStock, STOCKS } from "@/lib/card/papers";
import { CUSTOM_SIZE_LIMITS, MAX_BLEED, MAX_SAFE, SIZE_PRESETS, sizeLabel } from "@/lib/card/sizes";
import type { Background, SideKey } from "@/lib/card/types";
import { Choice, ColorField, LengthField, Pick, SliderField, Switch } from "@/ui/field";
import { setPrefs, usePrefs } from "../prefs";
import { resizeTo, takePreset } from "../sizing";
import { edit, put, undo, useDesk } from "../store";
import { useView } from "../view";
import { Group, useColors } from "./shared";

/** What the ground of one side is made of. */
function Ground({ side, onPicture }: { side: SideKey; onPicture: () => void }) {
  const { shown } = useView();
  const colors = useColors();
  const { background } = shown[side];
  const set = (next: Background, label?: string) => edit((design) => withSide(design, side, (s) => ({ ...s, background: next })), label && `ground-${side}-${label}`);
  const turnInto = (type: Background["type"]) => {
    if (type === background.type) return;
    const color = background.type === "color" ? background.color : background.type === "gradient" ? background.from : "#ffffff";
    if (type === "color") set({ type, color });
    if (type === "gradient") set({ type, kind: "linear", angle: 135, from: color, to: mixHex(color, shown.brand, 0.35) });
    if (type === "image") onPicture();
  };
  return (
    <Group title={side === "front" ? "Ground of the front" : "Ground of the back"}>
      <Choice
        legend="Background type"
        quiet
        value={background.type}
        onChange={turnInto}
        options={[
          { value: "color", label: "Colour" },
          { value: "gradient", label: "Gradient" },
          { value: "image", label: "Image" },
        ]}
      />
      {background.type === "color" && <ColorField label="Background" value={background.color} swatches={colors} onChange={(color) => set({ type: "color", color }, "color")} />}
      {background.type === "gradient" && (
        <>
          <div className="pair">
            <ColorField label="From" value={background.from} swatches={colors} onChange={(from) => set({ ...background, from }, "from")} />
            <ColorField label="To" value={background.to} swatches={colors} onChange={(to) => set({ ...background, to }, "to")} />
          </div>
          <Choice
            legend="Gradient style"
            quiet
            value={background.kind}
            onChange={(kind) => set({ ...background, kind })}
            options={[
              { value: "linear", label: "Linear" },
              { value: "radial", label: "Radial" },
            ]}
          />
          {background.kind === "linear" && <SliderField label="Angle" value={((background.angle % 360) + 360) % 360} min={0} max={359} unit="°" onChange={(angle) => set({ ...background, angle }, "angle")} />}
        </>
      )}
      {background.type === "image" && (
        <>
          <button type="button" className="plain" onClick={onPicture}>
            <ImagePlus size={18} aria-hidden="true" />
            Replace image
          </button>
          <ColorField label="Tint" value={background.tint} swatches={colors} onChange={(tint) => set({ ...background, tint }, "tint")} />
          <SliderField label="Tint strength" value={Math.round(background.tintOpacity * 100)} min={0} max={95} unit="%" onChange={(value) => set({ ...background, tintOpacity: value / 100 }, "strength")} />
        </>
      )}
    </Group>
  );
}

/** Everything about the card itself. It shows while no part is chosen. */
export function CardProps({ onGround }: { onGround: () => void }) {
  const { design, shown, unit } = useView();
  const side = useDesk((s) => s.side);
  const prefs = usePrefs();
  const colors = useColors();
  const [own, setOwn] = useState(false);
  const upright = shown.height > shown.width + 0.01;
  const square = Math.abs(shown.height - shown.width) < 0.01;
  const preset = !own && SIZE_PRESETS.some(({ id }) => id === shown.sizeId) ? shown.sizeId : "custom";
  const paper = shown.front.background.type === "color" && shown.back.background.type === "color" && shown.front.background.color === shown.back.background.color ? shown.front.background.color : null;
  return (
    <div className="props">
      <header data-line="">
        <h2>The card</h2>
        <span className="props-size" translate="no">
          {sizeLabel(shown.width, shown.height, unit)}
        </span>
      </header>
      <Group title="Paper">
        <div className="papers" role="group" aria-label="Lay the card on another paper">
          {STOCKS.map((stock) => (
            <button
              key={stock.id}
              type="button"
              aria-pressed={paper === stock.color}
              onClick={() => {
                edit((now) => onStock(now, stock.color));
                toast(t("New paper: {paper}", { paper: t(stock.name) }), { id: "paper", description: t("Inks that could not be read on it were changed."), action: { label: t("Undo"), onClick: undo } });
              }}
            >
              <span style={{ background: stock.color }} aria-hidden="true" />
              {stock.name}
            </button>
          ))}
        </div>
        <button type="button" className="words" onClick={() => put({ window: "preview" })}>
          Thickness, edge and foil
        </button>
      </Group>
      <Ground side={side} onPicture={onGround} />
      <Group title="Brand colour">
        <ColorField label="Swap the brand colour everywhere" value={design.brand} swatches={colors} onChange={(color) => edit((now) => recolorDesign(now, color), "brand")} />
        <p className="fine">Recolours both sides in one step. Tints and shades of the old colour follow; neutrals stay as they are.</p>
      </Group>
      <Group title="Size">
        <Pick
          label="Card size"
          value={preset}
          onChange={(id) => {
            setOwn(id === "custom");
            takePreset(id);
          }}
        >
          {SIZE_PRESETS.map((one) => (
            <option key={one.id} value={one.id}>
              {`${t(one.name)}, ${sizeLabel(one.width, one.height, unit)}`}
            </option>
          ))}
          <option value="custom">{t("Custom size")}</option>
        </Pick>
        {preset === "custom" && (
          <div className="pair">
            <LengthField label="Width" unit={unit} value={shown.width} {...CUSTOM_SIZE_LIMITS} onChange={(width) => resizeTo(width, shown.height, "custom")} />
            <LengthField label="Height" unit={unit} value={shown.height} {...CUSTOM_SIZE_LIMITS} onChange={(height) => resizeTo(shown.width, height, "custom")} />
          </div>
        )}
        {!square && (
          <Choice
            legend="Orientation"
            value={upright ? "vertical" : "horizontal"}
            onChange={() => resizeTo(shown.height, shown.width, shown.sizeId)}
            options={[
              { value: "horizontal", label: "Horizontal" },
              { value: "vertical", label: "Vertical" },
            ]}
          />
        )}
        <div className="pair">
          <LengthField label="Bleed" unit={unit} value={shown.bleed} min={0} max={MAX_BLEED} onChange={(bleed) => edit((now) => ({ ...now, bleed }), "bleed")} />
          <LengthField label="Safe margin" unit={unit} value={shown.safe} min={0} max={MAX_SAFE} onChange={(safe) => edit((now) => ({ ...now, safe }), "safe")} />
        </div>
      </Group>
      <Group title="On the mat">
        <Choice
          legend="Units"
          value={prefs.unit}
          onChange={(next) => setPrefs({ unit: next })}
          options={[
            { value: "mm", label: "Millimetres" },
            { value: "in", label: "Inches" },
          ]}
        />
        <Switch label="Show bleed and trim line" checked={prefs.showBleed} onChange={(showBleed) => setPrefs({ showBleed })} />
        <Switch label="Show safe margin" checked={prefs.showSafe} onChange={(showSafe) => setPrefs({ showSafe })} />
        <Switch label="Snap while dragging" help={t("Hold Alt to move freely for a moment.")} checked={prefs.snap} onChange={(snap) => setPrefs({ snap })} />
      </Group>
    </div>
  );
}
