"use client";
import { CircleCheck, Info } from "lucide-react";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { checkDesign, fixAll, LEAST, type Finding } from "@/lib/card/check";
import { findingText, fixText } from "@/lib/card/check-words";
import { pictureLook } from "@/lib/card/glance";
import { displayDesign } from "@/lib/card/presentation";
import { formatLength, mm } from "@/lib/card/sizes";
import { cardOf } from "@/lib/card/team";
import type { Design, SideKey } from "@/lib/card/types";
import { figure } from "@/ui/field";
import { edit, put, theCard, thePerson, undo, useDesk } from "../store";
import { useTeamCheck } from "../team";
import { useView } from "../view";

/** Turns the card and marks what a finding is about. */
export function showFinding(finding: Finding): void {
  if (finding.kind === "sample") put({ panel: "details", props: false, folded: false });
  else if (finding.side) put({ side: finding.side, picked: finding.ids, writing: null });
  else put({ picked: [], writing: null, checking: false, props: true, folded: false });
}

export function FindingItem({ finding, quiet }: { finding: Finding; /** In the properties of the part itself: there is nothing to select. */ quiet?: boolean }) {
  const { shown, unit } = useView();
  const picked = useDesk((s) => s.picked);
  const text = findingText(finding, shown, unit);
  const chosen = finding.ids.length > 0 && finding.ids.every((id) => picked.includes(id));
  return (
    <li className="finding" data-note={finding.note || undefined} data-chosen={(!quiet && chosen) || undefined}>
      {quiet ? (
        <p data-user-content="">{text}</p>
      ) : (
        <button type="button" data-user-content="" onClick={() => showFinding(finding)}>
          {text}
        </button>
      )}
      {finding.fix && (
        <button
          type="button"
          className="chip"
          onClick={() => {
            edit(finding.fix!.apply);
            toast.success(fixText(finding.fix!.kind, unit), { id: "fix", description: t("Done. The card has changed."), action: { label: t("Undo"), onClick: undo } });
          }}
        >
          {fixText(finding.fix.kind, unit)}
        </button>
      )}
      {finding.kind === "sample" && !quiet && (
        <button type="button" className="chip" onClick={() => showFinding(finding)}>
          Write your details
        </button>
      )}
    </li>
  );
}

const sides: { key: SideKey | null; title: string }[] = [
  { key: null, title: "The whole card" },
  { key: "front", title: "Front" },
  { key: "back", title: "Back" },
];

/** Everything a printer would ring about, side by side with the card. */
export function CheckPanel() {
  const { design, shown, measure, findings, unit } = useView();
  const counts = useTeamCheck(design, measure)?.counts;
  const looked = measure !== null;
  const person = useDesk((s) => s.person);
  const real = findings.filter(({ note }) => !note);
  const fixes = real.filter(({ fix }) => fix).length;
  const others = design.team ? design.team.people.filter(({ id }) => id !== person && (counts?.get(id) ?? 0) > 0).length : 0;
  const repair = () => {
    const who = thePerson();
    const options = { measure, look: pictureLook };
    const seen = (one: Design) => displayDesign(cardOf(one, who));
    const next = fixAll(theCard(), options, seen);
    // One change can settle two things at once.
    const done = real.length - checkDesign(seen(next), options).filter(({ note }) => !note).length;
    edit(() => next);
    toast.success(plural(done, "{count} mistake is fixed", "{count} mistakes are fixed"), { id: "fix", description: t("Look at both sides once more."), action: { label: t("Undo"), onClick: undo } });
  };
  return (
    <div className="check">
      <h2>Print check</h2>
      <div className="check-sum" data-good={(looked && !real.length) || undefined} role="status">
        {real.length || !looked ? null : <CircleCheck size={26} aria-hidden="true" />}
        <p>{!looked ? t("Looking at the card…") : real.length ? plural(real.length, "A printer would ask about {count} thing.", "A printer would ask about {count} things.") : t("Nothing a printer would ask about.")}</p>
        {fixes > 1 && (
          <button type="button" className="plain" onClick={repair}>
            {fixes === real.length ? t("Fix them all") : plural(fixes, "Fix {count} of them", "Fix {count} of them")}
          </button>
        )}
      </div>
      {sides.map(({ key, title }) => {
        const own = findings.filter((finding) => finding.side === key);
        return own.length ? (
          <section key={title}>
            <h3>{title}</h3>
            <ul>
              {own.map((finding) => (
                <FindingItem key={finding.id} finding={finding} />
              ))}
            </ul>
          </section>
        ) : null;
      })}
      {others > 0 && (
        <button type="button" className="words" onClick={() => put({ panel: "team", props: false, folded: false })}>
          {plural(others, "Look at {count} other card of the list too", "Look at {count} other cards of the list too")}
        </button>
      )}
      <div className="check-what">
        <Info size={18} aria-hidden="true" />
        <p>
          {t("It looks for letters under {size} pt, words outside the safe margin of {safe} or below something else, pictures under {dpi} DPI, weak contrast, lines under {line} pt, less than {bleed} of bleed, frames and photos that end close to the cut, and QR codes that phones can't read.", {
            size: LEAST.text,
            safe: formatLength(shown.safe, unit),
            dpi: LEAST.dpi,
            line: figure(LEAST.line, 2),
            bleed: formatLength(unit === "mm" ? mm(2) : 72 * 0.08, unit),
          })}
        </p>
      </div>
    </div>
  );
}
