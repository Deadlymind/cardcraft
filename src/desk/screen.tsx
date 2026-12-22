"use client";
import { useState } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { Dialog } from "@/ui/dialog";
import { SliderField } from "@/ui/field";
import { zoomTo } from "./camera";
import { readPrefs, setPrefs } from "./prefs";
import { put } from "./store";
import { useView } from "./view";
import "./preview.css";

/** Every bank card has this size, in millimetres. */
const BANK = { long: 85.6, short: 53.98 };

/** No browser knows how large its pixels are. A bank card against the screen tells it. */
export function ScreenSize() {
  const { shown } = useView();
  // On a phone the card stands upright, or it would be wider than the screen.
  const [upright] = useState(() => innerWidth < 640);
  const [wide, high] = upright ? [BANK.short, BANK.long] : [BANK.long, BANK.short];
  const [width, setWidth] = useState(() => Math.round((readPrefs().screen ?? 96 / 25.4) * wide));
  const scale = width / wide;
  return (
    <Dialog
      title="Real size on this screen"
      className="screen"
      onClose={() => put({ window: null })}
      foot={
        <button
          type="button"
          className="btn"
          onClick={() => {
            setPrefs({ screen: scale });
            put({ window: null });
            zoomTo(shown, (scale * 25.4) / 72);
            toast(t("The card is as large as the real one now"), { id: "screen" });
          }}
        >
          Show the card in real size
        </button>
      }
    >
      <p>{upright ? t("Hold a bank card upright against the screen. Move the slider until the frame is exactly as wide.") : t("Hold a bank card against the screen. Move the slider until the frame is exactly as wide.")}</p>
      <div className="screen-mat mat">
        <div className="screen-card" style={{ width, height: high * scale }}>
          Bank card
        </div>
      </div>
      <SliderField label="Width of the frame" value={width} min={150} max={Math.max(upright ? innerWidth - 24 : 620, width)} unit="px" onChange={(next) => setWidth(Math.round(next))} />
    </Dialog>
  );
}
