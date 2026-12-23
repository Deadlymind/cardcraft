"use client";
import { useEffect, useState } from "react";
import { listOf, plural, t } from "@/i18n";
import { toast } from "@/kit";
import { countFaults, hasOtherTypefaces } from "@/lib/card/check";
import { pictureLook } from "@/lib/card/glance";
import { displayDesign } from "@/lib/card/presentation";
import { readTable, writeTable } from "@/lib/card/table";
import type { Contact } from "@/lib/card/contacts";
import { cardOf, MOST_COPIES, MOST_PEOPLE, readTeam, type ReadTeam, type TeamChoice, writeDetail } from "@/lib/card/team";
import type { Measure } from "@/lib/card/text";
import { FIELD_KEYS, FIELD_LABELS, type Design, type FieldKey, type Team, uid } from "@/lib/card/types";
import { desk, edit, put, undo } from "./store";

/** A list to try it with. Nobody on it exists: the numbers and addresses are kept free for examples. */
export const sampleList = (): string =>
  writeTable([
    ["Name", "Title", "Phone", "Email"],
    ["Mira Okafor", t("Studio lead"), "+1 (555) 010-0142", "mira@fieldnote.example"],
    ["Anselm Brandt", t("Letterpress printer"), "+1 (555) 010-0143", "anselm@fieldnote.example"],
    ["Yuki Harrow", t("Paper buyer"), "+1 (555) 010-0144", "yuki@fieldnote.example"],
    ["Theodora Papadimitriou-Vance", t("Production manager"), "+1 (555) 010-0145", "theodora@fieldnote.example"],
    ["Sol Reyes", t("Apprentice"), "+1 (555) 010-0146", "sol@fieldnote.example"],
  ]);

export const fieldNames = (columns: readonly FieldKey[]): string => listOf(columns.map((key) => t(FIELD_LABELS[key])));

/** What somebody should know about a table, in words. Empty when all of it was used as it stands. */
export function remarks({ ignored = [], empty = 0, tooMany = 0, shortened = [], clipped = 0, around }: Partial<ReadTeam>): string {
  return [
    ignored.length ? t("Not used: {columns}.", { columns: listOf(ignored.slice(0, 6)) }) : "",
    empty ? plural(empty, "{count} row without words was left out.", "{count} rows without words were left out.") : "",
    tooMany ? t("Only the first {most} people fit. {count} were left out.", { most: MOST_PEOPLE, count: tooMany }) : "",
    around ? t("“{before}” becomes “{after}”, and so on.", { before: around[0], after: around[1] }) : "",
    shortened.length ? plural(shortened.length, "The spreadsheet has cut off {count} phone number, for example {sample}. Make that column text there and save the list again.", "The spreadsheet has cut off {count} phone numbers, for example {sample}. Make that column text there and save the list again.", { sample: shortened[0] }) : "",
    clipped ? plural(clipped, "{count} person gets {most} cards, the most there can be.", "{count} people get {most} cards each, the most there can be.", { most: MOST_COPIES }) : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export const readList = (text: string, choice?: TeamChoice): ReadTeam => readTeam(readTable(text), choice);

/** Lays a list of people under the design. The list that was there comes back with Undo. */
function putTeam(team: Team, about: string): void {
  edit((design) => ({ ...design, team }));
  put({ panel: "team", props: false, folded: false, person: team.people[0].id, table: null });
  toast.success(plural(team.people.length, "{count} person is on the list", "{count} people are on the list"), { id: "team", description: about || undefined, action: { label: t("Undo"), onClick: undo } });
}

/** Reads a table and makes a card for everybody in it. `choice` is there once somebody has looked at the columns. */
export function takeList(text: string, name?: string, choice?: TeamChoice): boolean {
  const read = readList(text, choice);
  const { team } = read;
  if (!team.people.length) {
    toast.error(t("There is nobody on that list"), { id: "team", description: t("It needs a row for each person, with a name or an email address in it.") });
    return false;
  }
  // A file whose columns are not all clear waits for a look. A wrong column would be wrong on every card.
  if (name && !choice && !read.clear) {
    put({ panel: "team", props: false, folded: false, table: { text, name } });
    return true;
  }
  putTeam(team, [name ?? "", remarks(read)].filter(Boolean).join(". "));
  return true;
}

/** Contacts from an address book. One of them fills in the details on the mat, several are a list of people. */
export function takeContacts(found: readonly Contact[], from: string, asList: boolean): void {
  if (!found.length) {
    toast.error(t("There is no contact in that file"), { id: "team", description: from });
    return;
  }
  if (found.length > 1 || asList) {
    const columns = FIELD_KEYS.filter((key) => key === "name" || found.some((one) => one[key]));
    const people = found.slice(0, MOST_PEOPLE).map((one) => ({ id: uid("p"), copies: 1, details: Object.fromEntries(columns.map((key) => [key, one[key] ?? ""])) }));
    putTeam({ columns, people }, [from, remarks({ tooMany: Math.max(0, found.length - MOST_PEOPLE) })].filter(Boolean).join(". "));
    return;
  }
  const [one] = found;
  const fields = FIELD_KEYS.filter((key) => one[key]);
  const { person } = desk();
  edit((design) => fields.reduce((next, key) => writeDetail(next, next.team?.people.find(({ id }) => id === person), key, one[key] ?? ""), design));
  put({ panel: "details", props: false, folded: false });
  toast.success(t("Your details are filled in"), { id: "team", description: t("{fields}, from {file}", { fields: fieldNames(fields), file: from }), action: { label: t("Undo"), onClick: undo } });
}

/** The list as a table for a spreadsheet, or only its first row. */
export function listAsCsv({ team }: Pick<Design, "team">): string {
  const columns: FieldKey[] = team?.columns.length ? team.columns : ["name", "title", "phone", "email"];
  const header = [...columns.map((key) => FIELD_LABELS[key]), "Copies"];
  return writeTable([header, ...(team?.people ?? []).map((person) => [...columns.map((key) => person.details[key] ?? ""), String(person.copies)])]);
}

export interface TeamCheck {
  /** False for a moment after every change, until all cards have been looked at again. */
  fresh: boolean;
  /** How many things a printer would ask about, for each person. */
  counts: ReadonlyMap<string, number>;
  /** People with a text that another typeface has to set. */
  letters: number;
}

/**
 * Looks at the card of everybody, a few at a time so that the page stays awake. The answer is null until all of
 * them have been looked at once.
 */
export function useTeamCheck(design: Design, measure: Measure | null): TeamCheck | null {
  const [found, setFound] = useState<(Omit<TeamCheck, "fresh"> & { design: Design }) | null>(null);
  useEffect(() => {
    const people = design.team?.people ?? [];
    if (!measure || !people.length) return;
    const counts = new Map<string, number>();
    let letters = 0;
    let next = 0;
    let timer = setTimeout(function some() {
      const until = performance.now() + 8;
      while (next < people.length && performance.now() < until) {
        const person = people[next];
        next += 1;
        const card = displayDesign(cardOf(design, person));
        counts.set(person.id, countFaults(card, { measure, look: pictureLook }));
        if (hasOtherTypefaces(card)) letters += 1;
      }
      if (next < people.length) timer = setTimeout(some, 0);
      else setFound({ design, counts, letters });
    }, 350);
    return () => clearTimeout(timer);
  }, [design, measure]);
  return found && design.team ? { ...found, fresh: found.design === design } : null;
}
