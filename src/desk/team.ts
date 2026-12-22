"use client";
import { useEffect, useState } from "react";
import { locale, plural, t } from "@/i18n";
import { toast } from "@/kit";
import { checkDesign } from "@/lib/card/check";
import { pictureLook } from "@/lib/card/glance";
import { displayDesign } from "@/lib/card/presentation";
import { readTable, writeTable } from "@/lib/card/table";
import { cardOf, MOST_PEOPLE, readTeam, type ReadTeam } from "@/lib/card/team";
import type { Measure } from "@/lib/card/text";
import { FIELD_LABELS, type Design, type FieldKey } from "@/lib/card/types";
import { edit, put, undo } from "./store";

/** A list to try it with. Nobody on it exists: the numbers and addresses are kept free for examples. */
export const SAMPLE_LIST = `Name,Title,Phone,Email
Mira Okafor,Studio lead,+1 (555) 010-0142,mira@fieldnote.example
Anselm Brandt,Letterpress printer,+1 (555) 010-0143,anselm@fieldnote.example
Yuki Harrow,Paper buyer,+1 (555) 010-0144,yuki@fieldnote.example
Theodora Papadimitriou-Vance,Production manager,+1 (555) 010-0145,theodora@fieldnote.example
Sol Reyes,Apprentice,+1 (555) 010-0146,sol@fieldnote.example`;

export const list = (words: readonly string[]): string => new Intl.ListFormat(locale(), { type: "conjunction" }).format(words);
export const fieldNames = (columns: readonly FieldKey[]): string => list(columns.map((key) => t(FIELD_LABELS[key])));

/** What was left out of a table, in words. Empty when everything was used. */
export function leftOut({ ignored, empty, tooMany }: ReadTeam): string {
  return [
    ignored.length ? t("Not used: {columns}.", { columns: list(ignored.slice(0, 6)) }) : "",
    empty ? plural(empty, "{count} row without words was left out.", "{count} rows without words were left out.") : "",
    tooMany ? t("Only the first {most} people fit. {count} were left out.", { most: MOST_PEOPLE, count: tooMany }) : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export const readList = (text: string): ReadTeam => readTeam(readTable(text));

/** Puts a list of people on the card. The list that was there comes back with Undo. */
export function takeList(text: string, name?: string): boolean {
  const read = readList(text);
  const { team } = read;
  if (!team.people.length) {
    toast.error(t("There is nobody on that list"), { id: "team", description: t("It needs a row for each person, with a name or an email address in it.") });
    return false;
  }
  edit((design) => ({ ...design, team }));
  put({ panel: "team", props: false, folded: false, person: team.people[0].id });
  toast.success(plural(team.people.length, "{count} person is on the list", "{count} people are on the list"), {
    id: "team",
    description: [name ?? "", leftOut(read)].filter(Boolean).join(". ") || undefined,
    action: { label: t("Undo"), onClick: undo },
  });
  return true;
}

/** The list as a table for a spreadsheet, or only its first row. */
export function listAsCsv({ team }: Pick<Design, "team">): string {
  const columns: FieldKey[] = team?.columns.length ? team.columns : ["name", "title", "phone", "email"];
  const header = [...columns.map((key) => FIELD_LABELS[key]), "Copies"];
  return writeTable([header, ...(team?.people ?? []).map((person) => [...columns.map((key) => person.details[key] ?? ""), String(person.copies)])]);
}

/**
 * Looks at the card of everybody, a few at a time so that the page stays awake. The answer says how many
 * things a printer would ask about for each person, and is null until all have been looked at.
 */
export function useTeamCheck(design: Design, measure: Measure | null): ReadonlyMap<string, number> | null {
  const [found, setFound] = useState<{ design: Design; counts: ReadonlyMap<string, number> } | null>(null);
  useEffect(() => {
    const people = design.team?.people ?? [];
    if (!measure || !people.length) return;
    const counts = new Map<string, number>();
    let next = 0;
    let timer = setTimeout(function some() {
      const until = performance.now() + 8;
      while (next < people.length && performance.now() < until) {
        const person = people[next];
        next += 1;
        counts.set(person.id, checkDesign(displayDesign(cardOf(design, person)), { measure, look: pictureLook }).filter(({ note }) => !note).length);
      }
      if (next < people.length) timer = setTimeout(some, 0);
      else setFound({ design, counts });
    }, 350);
    return () => clearTimeout(timer);
  }, [design, measure]);
  return found && found.design.team === design.team ? found.counts : null;
}
