"use client";

import { useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { browserMeasure, fontsVersion, subscribeFonts } from "@/lib/card/measure";
import { displayDesign } from "@/lib/card/presentation";
import { templateDesign } from "@/lib/card/templates";
import { CardSvg } from "./card-svg";

export function TemplateCard({ id, side, className }: { id: string; side: "front" | "back"; className?: string }) {
  const lang = useLocale();
  useSyncExternalStore(subscribeFonts, fontsVersion, () => 0);
  const design = displayDesign(templateDesign(id), lang);
  return <CardSvg design={design} side={side} measure={lang === "en" ? null : browserMeasure} aria-hidden="true" className={`rounded-[3px] shadow-card ${className ?? ""}`} />;
}

export function CropLabel() {
  useLocale();
  return t("crop marks");
}

export function HeroTitle() {
  const lang = useLocale();
  const compact = lang === "ja" || lang === "zh";
  const end = compact ? "。" : lang === "hi" || lang === "bn" ? "।" : lang === "ur" ? "۔" : ".";
  return (
    <h1 className="mt-5 text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">
      <span translate="no">
        {t("Business cards, ready for the")}{compact ? "" : " "}<span className="text-brand italic">{t("print shop")}</span>{end}
      </span>
    </h1>
  );
}
