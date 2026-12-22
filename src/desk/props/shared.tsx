"use client";
import type { ReactNode } from "react";
import { collectColors } from "@/lib/card/ops";
import type { CardElement } from "@/lib/card/types";
import { patch } from "../store";
import { useView } from "../view";

export function Group({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="group">
      <h3>
        {title}
        {aside}
      </h3>
      {children}
    </section>
  );
}

/** What all parts have in common, or null. */
export const shared = <T extends CardElement, V>(parts: readonly T[], read: (el: T) => V): V | null => {
  const first = read(parts[0]);
  return parts.every((el) => Object.is(read(el), first)) ? first : null;
};

/** Changes all chosen parts at once. The same kind of change within a moment is one step. */
export const setter =
  <T extends CardElement>(parts: readonly T[]) =>
  (how: Partial<T> | ((el: T) => Partial<T>), label?: string): void => {
    const ids = parts.map(({ id }) => id);
    patch(ids, (el) => (typeof how === "function" ? how(el as T) : how) as Partial<CardElement>, label && `${label}-${ids.join()}`);
  };

/** The colours on the card, the most used first. */
export const useColors = (): string[] => {
  const { design } = useView();
  return [...new Set([...collectColors(design), "#ffffff", "#14231f"])].slice(0, 15);
};
