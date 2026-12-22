"use client";
import { useMemo } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { displayDesign } from "@/lib/card/presentation";
import { cardOf } from "@/lib/card/team";
import { applyTemplate, TEMPLATES } from "@/lib/card/templates";
import { Mini } from "@/ui/mini";
import { useLocale } from "@/use-locale";
import { edit, thePerson, undo } from "../store";
import { useView } from "../view";

/** Every template with the details that are on the card now. */
export function TemplatesPanel() {
  const lang = useLocale();
  const { design, shown, measure } = useView();
  const samples = useMemo(() => TEMPLATES.map((template) => ({ template, card: displayDesign(applyTemplate(cardOf(design, thePerson()), template.id), lang) })), [design, lang]);
  return (
    <>
      <h2>Templates</h2>
      <p className="panel-lead">Your details, the size and the name of the card stay as they are.</p>
      <ul className="samples-list">
        {samples.map(({ template, card }) => (
          <li key={template.id} data-upright={template.vertical || undefined}>
            <button
              type="button"
              aria-pressed={shown.template === template.id}
              onClick={() => {
                edit((now) => applyTemplate(now, template.id));
                toast(t("New artwork: {name}", { name: t(template.name) }), { id: "template", description: t("What was on both sides is replaced."), action: { label: t("Undo"), onClick: undo } });
              }}
            >
              <span className="samples-card" data-user-content="">
                <Mini design={card} side="back" measure={measure} />
                <Mini design={card} side="front" measure={measure} />
              </span>
              <b>{template.name}</b>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
