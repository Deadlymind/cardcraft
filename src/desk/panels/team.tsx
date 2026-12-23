"use client";
import { ChevronDown, FileInput, Plus, Trash2, UsersRound } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { plural, t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { MOST_COPIES, newPerson, patchPerson, personName, type TeamChoice } from "@/lib/card/team";
import { FIELD_LABELS, type FieldKey, type Person } from "@/lib/card/types";
import { NumberField, TextField } from "@/ui/field";
import { edit, put, undo, useDesk } from "../store";
import { fieldNames, listAsCsv, readList, remarks, sampleList, takeList, useTeamCheck } from "../team";
import { useView } from "../view";
import { Columns } from "./columns";

/** What becomes of a table, and what its columns hold. The columns are open as long as one of them is not clear. */
function Reading({ text, choice, onChoice }: { text: string; choice?: TeamChoice; onChoice: (choice: TeamChoice) => void }) {
  const read = readList(text, choice);
  const count = read.team.people.length;
  const [open, setOpen] = useState(!read.clear);
  return (
    <>
      <p className="paste-read" role="status">
        {count ? plural(count, "{count} person with {columns}.", "{count} people with {columns}.", { columns: fieldNames(read.team.columns) }) : t("There is nobody on that list yet.")} {remarks(read)}
      </p>
      {(open || !read.clear || choice) && read.meanings.length > 0 ? (
        <Columns read={read} onChange={onChoice} />
      ) : (
        <button type="button" className="words" onClick={() => setOpen(true)}>
          Look at the columns
        </button>
      )}
    </>
  );
}
const peopleIn = (text: string, choice?: TeamChoice): number => (text.trim() ? readList(text, choice).team.people.length : 0);

/** A file whose columns are not all clear. Nothing is on the cards yet. */
function FromFile({ text, name }: { text: string; name: string }) {
  const [choice, setChoice] = useState<TeamChoice>();
  const title = useRef<HTMLHeadingElement>(null);
  const count = peopleIn(text, choice);
  // The file was chosen somewhere else, so whoever listens or uses the keyboard is brought here.
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  return (
    <div className="paste">
      <h2 ref={title} tabIndex={-1}>
        What stands in the columns?
      </h2>
      <p className="panel-lead">
        <bdi data-user-content="">{name}</bdi>
      </p>
      <Reading text={text} choice={choice} onChoice={setChoice} />
      <button type="button" className="btn" aria-disabled={!count} onClick={() => count > 0 && takeList(text, name, choice ?? {})}>
        {count ? plural(count, "Make {count} card", "Make {count} cards") : "Make the cards"}
      </button>
      <button type="button" className="plain" onClick={() => put({ table: null })}>
        Cancel
      </button>
    </div>
  );
}

/** Paste a table, see at once what becomes of it, and use it. */
function Paste({ onFile, onDone }: { onFile: () => void; onDone?: () => void }) {
  const id = useId();
  const [text, setText] = useState("");
  const [choice, setChoice] = useState<TeamChoice>();
  const count = peopleIn(text, choice);
  return (
    <div className="paste">
      <label htmlFor={id}>Paste rows from a spreadsheet</label>
      <span className="field-box">
        <textarea
          id={id}
          rows={5}
          dir="auto"
          spellCheck={false}
          data-user-content=""
          placeholder={`Mira Okafor\t${t("Studio lead")}\tmira@fieldnote.example`}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setChoice(undefined);
          }}
        />
      </span>
      {text.trim() !== "" && <Reading text={text} choice={choice} onChoice={setChoice} />}
      <button
        type="button"
        className="btn"
        aria-disabled={!count}
        onClick={() => {
          if (count && takeList(text, undefined, choice)) onDone?.();
          else if (!count) document.getElementById(id)?.focus();
        }}
      >
        {count ? plural(count, "Make {count} card", "Make {count} cards") : "Make the cards"}
      </button>
      <button type="button" className="plain" onClick={onFile}>
        <FileInput size={18} aria-hidden="true" />
        Open a CSV or contact file
      </button>
    </div>
  );
}

function Row({ person, columns, open, found }: { person: Person; columns: readonly FieldKey[]; open: boolean; found: number }) {
  const name = personName(person);
  const { title, company, email } = person.details;
  return (
    <li data-open={open || undefined}>
      <button type="button" className="person" aria-expanded={open} onClick={() => put({ person: open ? null : person.id, picked: [] })}>
        <span>
          <b data-user-content="" dir="auto">
            {name || t("Nobody yet")}
          </b>
          <small data-user-content="" dir="auto">
            {title || company || (email !== name && email) || ""}
          </small>
        </span>
        {found > 0 && (
          <span className="person-found" title={plural(found, "{count} thing to look at", "{count} things to look at")}>
            <span aria-hidden="true" translate="no">
              {found}
            </span>
            <span className="unseen">{plural(found, "{count} thing to look at", "{count} things to look at")}</span>
          </span>
        )}
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {open && (
        <div className="person-fields">
          {columns.map((key) => (
            <TextField
              key={key}
              label={FIELD_LABELS[key]}
              value={person.details[key] ?? ""}
              rows={key === "address" ? 2 : undefined}
              maxLength={400}
              onChange={(value) => edit((design) => patchPerson(design, person.id, { details: { ...person.details, [key]: value } }), `person-${person.id}-${key}`)}
            />
          ))}
          <div className="person-end">
            <NumberField label="Cards on the print sheet" value={person.copies} min={0} max={MOST_COPIES} onChange={(copies) => edit((design) => patchPerson(design, person.id, { copies }), `copies-${person.id}`)} />
            <button
              type="button"
              className="plain"
              onClick={() => {
                edit((design) => (design.team ? { ...design, team: { ...design.team, people: design.team.people.filter(({ id }) => id !== person.id) } } : design));
                toast(t("{name} is off the list", { name: name || t("One person") }), { id: "team", action: { label: t("Undo"), onClick: undo } });
              }}
            >
              <Trash2 size={17} aria-hidden="true" />
              Take off the list
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

/** Many people, one design. */
export function TeamPanel({ onFile }: { onFile: () => void }) {
  const { design, measure } = useView();
  const person = useDesk((s) => s.person);
  const [again, setAgain] = useState(false);
  const [wanted, setWanted] = useState("");
  const table = useDesk((s) => s.table);
  const counts = useTeamCheck(design, measure)?.counts ?? null;
  const { team } = design;
  if (table) return <FromFile key={table.text} {...table} />;
  if (!team?.people.length)
    return (
      <>
        <h2>One design, many people</h2>
        <p className="panel-lead">Give everybody the same card with their own details. The first row can name the columns: name, title, phone, email and so on.</p>
        <Paste onFile={onFile} />
        <div className="panel-note">
          <UsersRound size={22} aria-hidden="true" />
          <p>No list at hand?</p>
          <button type="button" className="plain" onClick={() => takeList(sampleList())}>
            Try it with five made-up people
          </button>
        </div>
      </>
    );
  const words = wanted.trim().toLowerCase();
  const people = words ? team.people.filter(({ details }) => Object.values(details).join(" ").toLowerCase().includes(words)) : team.people;
  const troubled = team.people.filter(({ id }) => (counts?.get(id) ?? 0) > 0).length;
  return (
    <>
      <h2>{plural(team.people.length, "{count} person, one design", "{count} people, one design")}</h2>
      <p className="panel-lead" role="status">
        {counts === null ? t("Looking at every card…") : troubled ? plural(troubled, "The print check has something to say about {count} card. Open it to see what.", "The print check has something to say about {count} cards. Open them to see what.") : t("The print check has nothing to say about any of them.")}
      </p>
      {team.people.length > 12 && <TextField label="Find a person" value={wanted} type="search" onChange={setWanted} />}
      <ul className="people">
        {people.map((one) => (
          <Row key={one.id} person={one} columns={team.columns} open={person === one.id} found={counts?.get(one.id) ?? 0} />
        ))}
      </ul>
      {people.length === 0 && <p className="panel-lead">Nobody on the list matches that.</p>}
      <button type="button" className="btn people-export" onClick={() => put({ window: "export" })}>
        {plural(team.people.length, "Export {count} card", "Export {count} cards")}
      </button>
      <div className="people-end">
        <button
          type="button"
          className="plain"
          onClick={() => {
            const fresh = newPerson(team.columns);
            edit((now) => (now.team ? { ...now, team: { ...now.team, people: [...now.team.people, fresh] } } : now));
            setWanted("");
            put({ person: fresh.id });
          }}
        >
          <Plus size={18} aria-hidden="true" />
          Add a person
        </button>
        <button type="button" className="plain" onClick={(event) => event.detail < 2 && save(new Blob([listAsCsv(design)], { type: "text/csv" }), fileName(`${design.name} ${t("list")}`, "csv"))}>
          Save the list as CSV
        </button>
        <button type="button" className="plain" aria-expanded={again} onClick={() => setAgain(!again)}>
          Use another list
        </button>
        {again && <Paste onFile={onFile} onDone={() => setAgain(false)} />}
        <button
          type="button"
          className="plain"
          onClick={() => {
            edit((now) => ({ ...now, team: undefined }));
            toast(t("The list is gone. The card shows your details again."), { id: "team", action: { label: t("Undo"), onClick: undo } });
          }}
        >
          Remove the list
        </button>
      </div>
    </>
  );
}
