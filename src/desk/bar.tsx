"use client";
import { ClipboardCheck, CloudOff, Download, GalleryVerticalEnd, Redo2, Undo2 } from "lucide-react";
import { plural, t } from "@/i18n";
import { edit, put, redo, undo, useDesk } from "./store";
import { useView } from "./view";

/** What the browser has kept of the card, in words. Nothing is called saved before it is. */
function State() {
  const saved = useDesk((s) => s.saved);
  const opened = useDesk((s) => s.opened);
  const touched = useDesk((s) => s.touched);
  if (saved.refused)
    return (
      <span className="bar-state" data-bad="">
        <CloudOff size={15} aria-hidden="true" />
        Not saved in this browser
      </span>
    );
  return <span className="bar-state">{!opened ? "" : saved.pending ? "Saving…" : saved.at && touched ? "Saved in this browser" : "Saved once you change it"}</span>;
}

/** The strip above the mat: which card this is, and what happens with it. */
export function Bar() {
  const { shown, findings, measure } = useView();
  const past = useDesk((s) => s.line.past.length);
  const future = useDesk((s) => s.line.future.length);
  const checking = useDesk((s) => s.checking);
  const count = findings.filter(({ note }) => !note).length;
  return (
    <div className="bar">
      <button type="button" className="plain bar-cards" aria-haspopup="dialog" onClick={() => put({ window: "cards" })}>
        <GalleryVerticalEnd size={19} aria-hidden="true" />
        <span>My cards</span>
      </button>
      <div className="bar-name">
        <input type="text" aria-label="Card name" dir="auto" autoComplete="off" spellCheck={false} maxLength={80} data-user-content="" value={shown.name} placeholder={t("Untitled card")} onChange={(event) => edit((design) => ({ ...design, name: event.target.value, sampleName: undefined, sampleCopy: undefined }), "name")} />
        <State />
      </div>
      <div className="bar-steps">
        <button type="button" className="sign" aria-label="Undo" title={past ? t("Undo") : t("Nothing to undo yet")} disabled={!past} onClick={undo}>
          <Undo2 size={21} aria-hidden="true" />
        </button>
        <button type="button" className="sign" aria-label="Redo" title={future ? t("Redo") : t("Nothing to redo")} disabled={!future} onClick={redo}>
          <Redo2 size={21} aria-hidden="true" />
        </button>
      </div>
      <button type="button" className="plain bar-check" data-count={count || undefined} aria-pressed={checking} onClick={() => put({ checking: !checking, props: !checking, folded: false })}>
        <ClipboardCheck size={19} aria-hidden="true" />
        <span className="bar-word">Print check</span>
        <span className="unseen">{count ? plural(count, "{count} thing to look at", "{count} things to look at") : measure ? t("Nothing to look at") : ""}</span>
        <span className="bar-count" aria-hidden="true" translate="no">
          {count}
        </span>
      </button>
      <button type="button" className="btn bar-export" aria-haspopup="dialog" onClick={() => put({ window: "export" })}>
        <Download size={18} aria-hidden="true" />
        Export
      </button>
    </div>
  );
}
