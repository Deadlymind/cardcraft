"use client";
import { t } from "@/i18n";
import type { Meaning } from "@/lib/card/columns";
import type { ReadTeam, TeamChoice } from "@/lib/card/team";
import { Pick, Switch } from "@/ui/field";

/** Everything a column can hold, in the order in which it is offered. */
const meanings: readonly { value: Exclude<Meaning, null>; label: string }[] = [
  { value: "name", label: "Name" },
  { value: "first", label: "First name" },
  { value: "last", label: "Last name" },
  { value: "title", label: "Job title" },
  { value: "company", label: "Company" },
  { value: "phone", label: "Phone" },
  { value: "email", label: "Email" },
  { value: "website", label: "Website" },
  { value: "address", label: "Address" },
  { value: "street", label: "Street" },
  { value: "more", label: "Second line of the address" },
  { value: "zip", label: "Postcode" },
  { value: "city", label: "City" },
  { value: "region", label: "State or region" },
  { value: "tagline", label: "Tagline" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "instagram", label: "Instagram" },
  { value: "social", label: "Other handle" },
  { value: "copies", label: "Number of cards" },
];

/** What every column of a table was taken for, with one of its cells. Somebody who knows better chooses something else. */
export function Columns({ read, onChange }: { read: ReadTeam; onChange: (choice: TeamChoice) => void }) {
  const header = read.header !== null;
  const choose = (column: number, value: string) =>
    // A meaning has one column. The one that had it before is free again.
    onChange({ header, meanings: read.meanings.map((meaning, i) => (i === column ? ((value || null) as Meaning) : meaning === value ? null : meaning)) });
  return (
    <div className="columns">
      <ul>
        {read.samples.map((sample, column) => {
          const name = read.header?.[column]?.trim() || t("Column {number}", { number: column + 1 });
          return sample ? (
            <li key={column} data-unused={read.meanings[column] === null || undefined}>
              <span data-user-content="">
                <b dir="auto">{name}</b>
                <small dir="auto">{sample}</small>
              </span>
              <Pick quiet label={t("What stands in “{column}”", { column: name })} value={read.meanings[column] ?? ""} onChange={(value) => choose(column, value)}>
                <option value="">{t("Not used")}</option>
                {meanings.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {t(label)}
                  </option>
                ))}
              </Pick>
            </li>
          ) : null;
        })}
      </ul>
      <Switch label="The first row names the columns" checked={header} onChange={(on) => onChange({ header: on })} />
    </div>
  );
}
