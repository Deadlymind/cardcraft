"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { plural, t } from "@/i18n";
import { personName } from "@/lib/card/team";
import { put, useDesk } from "./store";
import { useView } from "./view";

/** Whose card lies on the mat, when it is one of many. */
export function PersonStrip() {
  const { design } = useView();
  const id = useDesk((s) => s.person);
  const people = design.team?.people ?? [];
  if (!people.length) return null;
  const at = people.findIndex((one) => one.id === id);
  const show = (next: number) => put({ person: people[next]?.id ?? null });
  return (
    <div className="mat-person" data-free="">
      <button type="button" aria-label="Previous person" title={at > 0 ? t("Previous person") : at === 0 ? t("Show the design itself") : t("This is the design itself")} disabled={at < 0} onClick={() => show(at - 1)}>
        <ChevronLeft size={19} aria-hidden="true" />
      </button>
      <button type="button" className="mat-person-name" title={t("Show the list")} onClick={() => put({ panel: "team", props: false, folded: false })}>
        <b data-user-content="" dir="auto">
          {at < 0 ? t("The design itself") : personName(people[at]) || t("Nobody yet")}
        </b>
        <span data-user-content="">{at < 0 ? plural(people.length, "for {count} person", "for {count} people") : t("{number} of {count}", { number: at + 1, count: people.length })}</span>
      </button>
      <button type="button" aria-label="Next person" title={at < people.length - 1 ? t("Next person") : t("This is the last one")} disabled={at >= people.length - 1} onClick={() => show(at + 1)}>
        <ChevronRight size={19} aria-hidden="true" />
      </button>
    </div>
  );
}
