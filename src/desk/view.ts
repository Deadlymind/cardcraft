"use client";
import { createContext, useContext } from "react";
import type { Finding } from "@/lib/card/check";
import type { Unit } from "@/lib/card/sizes";
import type { Measure } from "@/lib/card/text";
import type { Design } from "@/lib/card/types";

/** What every part of the desk looks at. It is worked out once, in one place. */
export interface View {
  /** The card as it is stored. */
  design: Design;
  /** The card as it is shown: with the details of the person on show, and its sample texts in the language of the page. */
  shown: Design;
  measure: Measure | null;
  unit: Unit;
  findings: readonly Finding[];
}

export const DeskView = createContext<View | null>(null);

export function useView(): View {
  const view = useContext(DeskView);
  if (!view) throw new Error("The desk is not there.");
  return view;
}
