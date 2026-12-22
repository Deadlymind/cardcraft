"use client";
import Link from "next/link";
import { type ReactNode, useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { CardSvg } from "@/lib/card/card-svg";
import { resizeDesign } from "@/lib/card/resize";
import { mm } from "@/lib/card/sizes";
import { templateDesign } from "@/lib/card/templates";
import { EMPTY_DETAILS } from "@/lib/card/types";
import { useMeasure } from "@/lib/card/use-measure";
import { useLocale } from "@/use-locale";
import "./pages.css";

const still = () => () => undefined;

/** A card that belongs to nobody, for an address where nobody lives. */
function Nobody() {
  useLocale();
  const measure = useMeasure();
  const address = useSyncExternalStore(
    still,
    () => location.host + location.pathname,
    () => "",
  );
  const base = resizeDesign(templateDesign("engraved"), mm(85), mm(55), "eu");
  const design = { ...base, details: { ...EMPTY_DETAILS, name: t("Nobody"), title: t("No longer at this address"), website: address.replace(/\/$/, "") } };
  return (
    <div className="lost-card" data-user-content="">
      <CardSvg design={design} side="front" measure={measure} aria-hidden="true" />
    </div>
  );
}

function Lost({ title, children, card }: { title: string; children: ReactNode; card?: ReactNode }) {
  return (
    <div className="lost mat">
      <div className="lost-words">
        <h1>{title}</h1>
        {children}
      </div>
      {card}
    </div>
  );
}

export function NotFound() {
  return (
    <Lost title="Page not found" card={<Nobody />}>
      <p>There is no page at this address. It may have moved, or a letter in the link is wrong.</p>
      <p className="lost-links">
        <Link className="btn" href="/">
          Back to the start page
        </Link>
        <Link className="link" href="/editor/">
          Open the editor
        </Link>
      </p>
    </Lost>
  );
}

/** Shown when a page breaks while it runs. */
export function Broken({ again }: { again: () => void }) {
  return (
    <Lost title="This page has stopped">
      <p>Something went wrong that should not happen. Your cards are kept in this browser and come back when the page runs again.</p>
      <p className="lost-links">
        <button type="button" className="btn" onClick={again}>
          Try again
        </button>
        <Link className="link" href="/privacy/">
          See what is saved
        </Link>
      </p>
    </Lost>
  );
}
