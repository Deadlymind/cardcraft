"use client";
import { IdCard, Layers, LayoutTemplate, SlidersHorizontal, SquarePlus, UsersRound } from "lucide-react";
import { type ChangeEvent, lazy, Suspense, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { t } from "@/i18n";
import { useIntake } from "@/kit";
import { checkDesign } from "@/lib/card/check";
import { pictureLook, usePictures } from "@/lib/card/glance";
import { displayDesign } from "@/lib/card/presentation";
import { cardOf } from "@/lib/card/team";
import { useMeasure } from "@/lib/card/use-measure";
import { useLocale } from "@/use-locale";
import { Bar } from "./bar";
import { DeskCommands } from "./commands";
import { EVERYTHING, type Purpose, SEVERAL, TAKES, takeAny, takeFor } from "./files";
import { Foot } from "./foot";
import { openDesk } from "./keeping";
import { Mat } from "./mat";
import { AddPanel } from "./panels/add";
import { DetailsPanel } from "./panels/details";
import { LayersPanel } from "./panels/layers";
import { TeamPanel } from "./panels/team";
import { TemplatesPanel } from "./panels/templates";
import { PersonStrip } from "./person";
import { usePrefs } from "./prefs";
import { CardProps } from "./props/card";
import { CheckPanel } from "./props/findings";
import { Selection } from "./props/selection";
import { markVisitor } from "./returning";
import { desk, type Panel, put, useDesk } from "./store";
import { DeskView, type View } from "./view";
import "@/ui/controls.css";
import "./desk.css";

const load = { cards: () => import("./cards"), export: () => import("./export"), preview: () => import("./preview"), screen: () => import("./screen") };
const Cards = lazy(() => load.cards().then(({ Cards }) => ({ default: Cards })));
const Export = lazy(() => load.export().then(({ Export }) => ({ default: Export })));
const Preview = lazy(() => load.preview().then(({ Preview }) => ({ default: Preview })));
const ScreenSize = lazy(() => load.screen().then(({ ScreenSize }) => ({ default: ScreenSize })));

const tabs: { panel: Panel; title: string; icon: typeof IdCard }[] = [
  { panel: "details", title: "Details", icon: IdCard },
  { panel: "templates", title: "Templates", icon: LayoutTemplate },
  { panel: "add", title: "Add", icon: SquarePlus },
  { panel: "layers", title: "Layers", icon: Layers },
  { panel: "team", title: "Team", icon: UsersRound },
];

/** The same widths as in desk.css: below the first one a column takes turns, below the second one it is a sheet. */
const NARROW = "(max-width: 1180px)";
const PHONE = "(max-width: 820px)";
const heed = (query: string) => (listener: () => void) => {
  const list = matchMedia(query);
  list.addEventListener("change", listener);
  return () => list.removeEventListener("change", listener);
};
const heedNarrow = heed(NARROW);
const useNarrow = () => useSyncExternalStore(heedNarrow, () => matchMedia(NARROW).matches, () => false);

function Rail() {
  const panel = useDesk((s) => s.panel);
  const props = useDesk((s) => s.props);
  const folded = useDesk((s) => s.folded);
  const some = useDesk((s) => s.picked.length > 0);
  const checking = useDesk((s) => s.checking);
  const narrow = useNarrow();
  /** A tap on the open tab folds the sheet away, so the card has the whole screen. */
  const choose = (on: boolean, next: Parameters<typeof put>[0]) => put(on && matchMedia(PHONE).matches ? { folded: !desk().folded } : { ...next, folded: false });
  return (
    <div className="rail" role="group" aria-label="Panels">
      {tabs.map(({ panel: own, title, icon: Sign }) => {
        const on = panel === own && !(props && narrow);
        return (
          <button key={own} type="button" aria-pressed={on} data-folded={(on && folded) || undefined} onClick={() => choose(on, { panel: own, props: false })}>
            <Sign size={22} aria-hidden="true" />
            <span>{title}</span>
          </button>
        );
      })}
      <button type="button" className="rail-props" aria-pressed={props} data-folded={(props && folded) || undefined} onClick={() => choose(props, { props: true })}>
        <SlidersHorizontal size={22} aria-hidden="true" />
        <span>{checking ? "Check" : some ? "Edit" : "Card"}</span>
      </button>
    </div>
  );
}

export function Desk() {
  const lang = useLocale();
  const measure = useMeasure();
  const { unit } = usePrefs();
  const design = useDesk((s) => s.line.now);
  const personId = useDesk((s) => s.person);
  const panel = useDesk((s) => s.panel);
  const props = useDesk((s) => s.props);
  const folded = useDesk((s) => s.folded);
  const checking = useDesk((s) => s.checking);
  const opened = useDesk((s) => s.opened);
  const some = useDesk((s) => s.picked.length > 0);
  const open = useDesk((s) => s.window);

  const shown = useMemo(() => displayDesign(cardOf(design, design.team?.people.find(({ id }) => id === personId) ?? null), lang), [design, personId, lang]);
  // The number grows with every picture whose colours are known.
  const pictures = usePictures(design);
  const looked = useDeferredValue(shown);
  const findings = useMemo(() => (measure ? checkDesign(looked, { measure, look: pictures < 0 ? undefined : pictureLook }) : []), [looked, measure, pictures]);
  const view = useMemo<View>(() => ({ design, shown, measure, unit, findings }), [design, shown, measure, unit, findings]);

  // Before the first paint: a card of one's own should not begin as the sample.
  useLayoutEffect(markVisitor, []);
  useEffect(openDesk, []);
  // The windows are light, but the page is lighter without them. They arrive once it is awake.
  useEffect(() => {
    const timer = setTimeout(() => {
      for (const one of Object.values(load)) void one().catch(() => undefined);
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  const field = useRef<HTMLInputElement>(null);
  const purpose = useRef<Purpose>("add");
  const ask = useCallback((next: Purpose) => {
    purpose.current = next;
    if (!field.current) return;
    field.current.accept = TAKES[next];
    field.current.multiple = SEVERAL.includes(next);
    field.current.click();
  }, []);
  const picked = (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.currentTarget.files ?? [])];
    // The same file can then be chosen twice in a row.
    event.currentTarget.value = "";
    void takeFor(purpose.current, files, measure);
  };
  const intake = useIntake({ accept: EVERYTHING, multiple: true, dropText: t("Drop a picture, a contact, a list of people or a card file"), onFiles: (files, how) => void takeAny(files, how, measure) });

  return (
    <DeskView value={view}>
      <div className="desk-room" data-props={props || undefined} data-folded={folded || undefined} data-opened={opened || undefined}>
        <h1 className="unseen">Card editor</h1>
        <Bar />
        <Rail />
        <section className="desk-side desk-panel" key={panel} aria-label="Panel">
          {panel === "details" && <DetailsPanel onFile={() => ask("contact")} />}
          {panel === "templates" && <TemplatesPanel />}
          {panel === "add" && <AddPanel onPicture={() => ask("add")} />}
          {panel === "layers" && <LayersPanel />}
          {panel === "team" && <TeamPanel onFile={() => ask("list")} />}
        </section>
        <Mat>
          <PersonStrip />
          <Tip />
          <Foot />
        </Mat>
        <section className="desk-side desk-props" key={checking ? "check" : some ? "part" : "card"} aria-label="Properties">
          {checking ? <CheckPanel /> : some ? <Selection onPicture={() => ask("replace")} /> : <CardProps onGround={() => ask("ground")} />}
        </section>
      </div>
      <Suspense fallback={null}>
        {open === "cards" && <Cards onFile={() => ask("card")} />}
        {open === "export" && <Export />}
        {open === "preview" && <Preview />}
        {open === "screen" && <ScreenSize />}
      </Suspense>
      <DeskCommands onFile={ask} />
      <input ref={field} type="file" hidden onChange={picked} />
      {intake.field}
    </DeskView>
  );
}

/** What can be done here, until somebody has done something. A narrow mat shows only the first sentence. */
function Tip() {
  const touched = useDesk((s) => s.touched);
  const some = useDesk((s) => s.picked.length > 0);
  if (touched || some) return null;
  return (
    <p className="mat-tip">
      <span className="mat-tip-mouse">Drag a part to move it.</span>
      <span className="mat-tip-mouse">Double-click words to write on the card.</span>
      <span className="mat-tip-touch">Tap words twice to write on the card.</span>
    </p>
  );
}
