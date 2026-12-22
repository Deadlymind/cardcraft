"use client";
import { Contact, Plus } from "lucide-react";
import { locale, t } from "@/i18n";
import { toast } from "@/kit";
import { newText } from "@/lib/card/factory";
import { setDetail } from "@/lib/card/ops";
import { personName, writeDetail } from "@/lib/card/team";
import { FIELD_KEYS, FIELD_LABELS, type Design, type FieldKey, type SideKey } from "@/lib/card/types";
import { TextField } from "@/ui/field";
import { addNew, edit, put, thePerson, undo, useDesk } from "../store";
import { useView } from "../view";

const labels: Record<FieldKey, string> = { ...FIELD_LABELS, name: "Full name", company: "Company or studio" };
const examples: Partial<Record<FieldKey, string>> = { title: "What you do", tagline: "A short line about your work", address: "Street, city", instagram: "@handle", social: "Any other handle" };
const kinds: Partial<Record<FieldKey, { type?: string; inputMode?: "tel" | "email" | "url" }>> = { phone: { type: "tel", inputMode: "tel" }, email: { inputMode: "email" }, website: { inputMode: "url" } };

const standsOn = (design: Design, side: SideKey, field: FieldKey): boolean => design[side].elements.some((el) => el.type === "text" && el.field === field && !el.hidden);

function Field({ field }: { field: FieldKey }) {
  const { design, shown, measure } = useView();
  const side = useDesk((s) => s.side);
  const here = standsOn(design, side, field);
  return (
    <div className="detail" data-detail={field}>
      <TextField
        label={labels[field]}
        value={shown.details[field]}
        rows={field === "address" ? 2 : undefined}
        placeholder={examples[field] && t(examples[field])}
        maxLength={400}
        {...kinds[field]}
        spellCheck={field === "tagline"}
        onFocus={() => put({ hint: field })}
        onBlur={() => put({ hint: null })}
        onChange={(value) => edit((now) => writeDetail(now, thePerson(), field, value), `detail-${field}`)}
      />
      {!here && (
        <button type="button" className="sign detail-add" aria-label={side === "front" ? t("Add {field} to the front", { field: t(labels[field]) }) : t("Add {field} to the back", { field: t(labels[field]) })} title={side === "front" ? t("Add to front") : t("Add to back")} onClick={() => addNew((card, on) => newText(card, on, field === "name" ? "heading" : "body", field), measure)}>
          <Plus size={19} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

/** Who the card belongs to. Everything written here is on both sides and in the QR code at once. */
export function DetailsPanel({ onFile }: { onFile: () => void }) {
  const { design, shown } = useView();
  const person = useDesk((s) => s.person);
  const own = design.team?.people.find(({ id }) => id === person);
  const columns = own ? design.team!.columns : [];
  const sample = (shown.sampleFields ?? []).filter((key) => shown.details[key].trim());
  const list = new Intl.ListFormat(locale(), { type: "conjunction" }).format(sample.map((key) => t(FIELD_LABELS[key])));
  return (
    <>
      <h2>{own ? t("Details of {name}", { name: personName(own) || t("nobody yet") }) : t("Your details")}</h2>
      <p className="panel-lead">Write once. Both sides and the QR code follow. The plus puts a detail on the side you see.</p>
      {own && columns.map((key) => <Field key={key} field={key} />)}
      {own && <h3>The same for everybody</h3>}
      {FIELD_KEYS.filter((key) => !columns.includes(key)).map((key) => (
        <Field key={key} field={key} />
      ))}
      <button type="button" className="plain panel-wide" title={t("A .vcf from your phone or your address book")} onClick={onFile}>
        <Contact size={18} aria-hidden="true" />
        Fill in from a contact file
      </button>
      {sample.length > 0 && (
        <div className="panel-note">
          <p>{sample.length === FIELD_KEYS.length ? t("All of these are made up. Write yours over them.") : t("Still made up: {list}", { list })}</p>
          <button
            type="button"
            className="plain"
            onClick={() => {
              edit((now) => sample.reduce((next, key) => setDetail(next, key, ""), now));
              toast(t("The made-up details are gone"), { id: "sample", action: { label: t("Undo"), onClick: undo } });
            }}
          >
            Clear the made-up details
          </button>
        </div>
      )}
    </>
  );
}
