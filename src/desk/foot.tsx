"use client";
import { Minus, Plus } from "lucide-react";
import { t } from "@/i18n";
import { Keys } from "@/kit";
import { CardSvg } from "@/lib/card/card-svg";
import { sizeLabel } from "@/lib/card/sizes";
import { Menu } from "@/ui/menu";
import { frameOf, FULL, showAll, useLooking, zoomStep, zoomTo } from "./camera";
import { usePrefs } from "./prefs";
import { pick, put, turn, useDesk } from "./store";
import { useView } from "./view";

/** The two sides of the card as two small cards, the way to the preview, and how close the mat is. */
export function Foot() {
  const { shown, measure, unit } = useView();
  const side = useDesk((s) => s.side);
  const { camera, room } = useLooking();
  const { screen } = usePrefs();
  const percent = room && camera ? Math.round((frameOf(shown, room, camera, unit).s / FULL) * 100) : null;
  return (
    <div className="mat-foot" data-free="">
      <div className="mat-zoom" role="group" aria-label="Zoom">
        <button type="button" aria-label="Zoom out" title={t("Zoom out")} onClick={() => zoomStep(shown, false)}>
          <Minus size={18} aria-hidden="true" />
        </button>
        <Menu className="mat-percent" name={percent === null ? t("Zoom: the whole card") : t("Zoom: {percent} %", { percent })} button={percent === null ? t("Fit") : <span translate="no">{percent} %</span>}>
          <div className="mat-menu">
            <button type="button" data-close="" onClick={showAll}>
              Show the whole card <Keys combination="0" />
            </button>
            {[1, 2, 4, 8].map((times) => (
              <button key={times} type="button" data-close="" onClick={() => zoomTo(shown, FULL * times)}>
                <span translate="no">{times * 100} %</span>
              </button>
            ))}
            <button type="button" data-close="" onClick={() => (screen ? zoomTo(shown, (screen * 25.4) / 72) : put({ window: "screen" }))}>
              Real size on this screen
            </button>
            {screen && (
              <button type="button" data-close="" onClick={() => put({ window: "screen" })}>
                Measure this screen again
              </button>
            )}
          </div>
        </Menu>
        <button type="button" aria-label="Zoom in" title={t("Zoom in")} onClick={() => zoomStep(shown, true)}>
          <Plus size={18} aria-hidden="true" />
        </button>
      </div>
      <div className="mat-sides" role="group" aria-label="Card side">
        {(["front", "back"] as const).map((which) => (
          <button key={which} type="button" aria-pressed={side === which} onClick={() => turn(which)}>
            <span>
              <CardSvg design={shown} side={which} measure={measure} aria-hidden="true" />
            </span>
            {which === "front" ? "Front" : "Back"}
          </button>
        ))}
        <button type="button" aria-haspopup="dialog" title={t("Look at the card from all sides")} onClick={() => put({ window: "preview" })}>
          <span className="mat-space">
            <CardSvg design={shown} side="front" measure={measure} aria-hidden="true" />
          </span>
          3D preview
        </button>
      </div>
      <button type="button" className="mat-size" title={t("Size, paper and guides")} onClick={() => pick([], { props: true, folded: false, checking: false })}>
        <span translate="no">{sizeLabel(shown.width, shown.height, unit)}</span>
      </button>
    </div>
  );
}
