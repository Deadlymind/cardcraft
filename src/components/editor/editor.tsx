"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Check, CloudOff, Download, IdCard, LayoutTemplate, Loader2, Minus, Plus, Redo2, Shapes, SlidersHorizontal, Undo2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { normalizeDesign, patchElements, restack } from "@/lib/card/ops";
import { getCurrentId, isPersistent, listDesigns, saveDesign, setCurrentId } from "@/lib/card/storage";
import { TEMPLATES, createDesign, hasSampleDetails, templateDesign } from "@/lib/card/templates";
import type { Design } from "@/lib/card/types";
import { Canvas } from "./canvas";
import { Segmented } from "./controls";
import { ExportDialog } from "./export-dialog";
import { Inspector } from "./inspector";
import { Layers } from "./layers";
import { CardPanel, DesignsPanel, DetailsPanel, ElementsPanel, TemplatesPanel } from "./left-panels";
import { editor, library, useDisplayDesign, useEditor } from "./store";

type SaveState = "saved" | "saving" | "memory";
const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 3, 4];

/** True when a design is still exactly what its template produces, so it can be replaced silently. */
function isPristine(design: Design): boolean {
  // Both through the same clean-up as a stored card: a card read back from storage has its keys in another
  // order, so it never looked untouched and every visit from the home page added one more saved card.
  if (!design.sampleName || design.sampleCopy || !hasSampleDetails(design)) return false;
  const fresh = normalizeDesign(templateDesign(design.template));
  const same = normalizeDesign(design);
  if (!fresh || !same) return false;
  const strip = (d: Design) => JSON.stringify([d.front, d.back, d.details, +d.width.toFixed(2), +d.height.toFixed(2)]).replace(/data:image\/[a-z]+;base64,[A-Za-z0-9+/=]+/g, "img");
  return strip(same).replace(/"src":"[^"]*"/g, "") === strip(fresh).replace(/"src":"[^"]*"/g, "");
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.closest('[role="dialog"],[role="menu"],[role="listbox"],[role="combobox"]')) return true;
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
}

function ToolButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} disabled={disabled} onClick={onClick}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

const noopSubscribe = () => () => {};

export function Editor() {
  const params = useSearchParams();
  const templateParam = params.get("template");
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
  const [ready, setReady] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [zoom, setZoom] = useState(1);
  const [exporting, setExporting] = useState(false);
  const started = useRef(false);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persistent = useRef(true);

  const { name } = useDisplayDesign();
  const side = useEditor((s) => s.side);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);

  const saveNow = useCallback(async () => {
    if (pending.current) {
      clearTimeout(pending.current);
      pending.current = null;
    }
    const design = { ...editor.get().design, updatedAt: Date.now() };
    try {
      await saveDesign(design);
      library.upsert(design);
      setSaveState(persistent.current ? "saved" : "memory");
    } catch {
      setSaveState("memory");
    }
  }, []);

  // Open the last card (or start one from the template named in the link).
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      persistent.current = await isPersistent();
      const saved = await listDesigns();
      library.set(saved);
      const current = saved.find((d) => d.id === getCurrentId()) ?? saved[0];
      let design = current ?? createDesign("minimal");
      if (templateParam && TEMPLATES.some((t) => t.id === templateParam)) {
        const fresh = createDesign(templateParam);
        // Do not pile up untouched cards when someone tries several templates from the home page.
        design = current && isPristine(current) ? { ...fresh, id: current.id } : fresh;
        const url = new URL(window.location.href);
        url.searchParams.delete("template");
        window.history.replaceState(null, "", url);
      }
      editor.load(design);
      setCurrentId(design.id);
      setSaveState(persistent.current ? "saved" : "memory");
      setReady(true);
      if (!current || design !== current) await saveDesign({ ...design, updatedAt: Date.now() }).then(() => library.upsert(design)).catch(() => undefined);
    })();
  }, [templateParam]);

  // Autosave shortly after every change.
  useEffect(() => {
    if (!ready) return;
    let last = editor.get().design;
    const unsubscribe = editor.subscribe(() => {
      const design = editor.get().design;
      if (design === last) return;
      last = design;
      setSaveState((s) => (s === "memory" ? s : "saving"));
      if (pending.current) clearTimeout(pending.current);
      pending.current = setTimeout(() => void saveNow(), 500);
    });
    const flush = () => {
      if (pending.current) void saveNow();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      unsubscribe();
      flush();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [ready, saveNow]);

  const openDesign = useCallback(
    async (design: Design) => {
      if (pending.current) await saveNow();
      editor.load(design);
      setCurrentId(design.id);
    },
    [saveNow],
  );

  // Keyboard shortcuts for the canvas.
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const state = editor.get();
      const selected = editor.selected();
      const unlocked = selected.filter((el) => !el.locked).map((el) => el.id);
      const key = e.key.toLowerCase();
      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) editor.redo();
        else editor.undo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        editor.redo();
        return;
      }
      if (mod && key === "a") {
        e.preventDefault();
        editor.select(state.design[state.side].elements.filter((el) => !el.locked && !el.hidden).map((el) => el.id));
        return;
      }
      if (mod && key === "d") {
        e.preventDefault();
        editor.duplicate();
        return;
      }
      if (mod && key === "c") {
        if (editor.copy()) toast.message("Copied");
        return;
      }
      if (mod && key === "x") {
        if (editor.copy()) editor.remove(unlocked);
        return;
      }
      if (mod && key === "v") {
        if (editor.paste()) e.preventDefault();
        return;
      }
      if (mod || selected.length === 0) return;
      if (e.key === "Escape") {
        editor.select([]);
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        editor.remove(unlocked);
        return;
      }
      // A focused button, tab or slider keeps its own keys: Enter presses the button, arrows move the slider or tab.
      const node = e.target instanceof HTMLElement ? e.target : null;
      const onButton = Boolean(node?.closest('button,a[href],[role="switch"]'));
      const onWidget = Boolean(node?.closest('[role="slider"],[role="tablist"],[role="radiogroup"]'));
      if (e.key === "Enter" && !onButton && selected.length === 1 && selected[0].type === "text" && !selected[0].locked) {
        e.preventDefault();
        editor.setEditing(selected[0].id);
        return;
      }
      if (e.key === "]" || e.key === "[") {
        editor.commit((d) => restack(d, state.side, unlocked, e.key === "]" ? "forward" : "backward"));
        return;
      }
      if (e.key.startsWith("Arrow") && !onWidget && unlocked.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : e.altKey ? 0.25 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        editor.commit((d) => patchElements(d, state.side, unlocked, (el) => ({ x: el.x + dx, y: el.y + dy })), "nudge");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ready]);

  if (!mounted || !ready) {
    return (
      <div className="flex min-h-[70dvh] items-center justify-center gap-2 text-sm text-muted-foreground" role="status">
        <Loader2 className="size-4 animate-spin" /> Opening the editor…
      </div>
    );
  }

  const zoomStep = (direction: 1 | -1) => {
    const index = ZOOMS.reduce((best, z, i) => (Math.abs(z - zoom) < Math.abs(ZOOMS[best] - zoom) ? i : best), 0);
    setZoom(ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, index + direction))]);
  };

  return (
    <div className="flex flex-col lg:h-[calc(100dvh-3.5rem)] lg:min-h-[620px]">
      <h1 className="sr-only">Business card editor</h1>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border/60 bg-background px-3 py-2" role="toolbar" aria-label="Editor">
        <Input
          aria-label="Card name"
          dir="auto"
          value={name}
          maxLength={80}
          onChange={(e) => editor.commit((d) => ({ ...d, sampleName: undefined, sampleCopy: undefined, name: e.target.value }), "name")}
          onBlur={(e) => {
            if (!e.target.value.trim()) editor.commit((d) => ({ ...d, sampleName: true, name: "Untitled card" }));
          }}
          className="h-8 w-40 font-medium sm:w-48"
        />
        <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex" role="status" data-testid="save-state">
          {saveState === "saving" ? (
            <>
              <Loader2 className="size-3 animate-spin" /> Saving…
            </>
          ) : saveState === "saved" ? (
            <>
              <Check className="size-3 text-brand" /> Saved in this browser
            </>
          ) : (
            <>
              <CloudOff className="size-3" /> Not saved: storage is unavailable
            </>
          )}
        </span>
        <div className="ms-auto flex flex-wrap items-center gap-x-2 gap-y-2">
          <Segmented
            label="Card side"
            value={side}
            onChange={(s) => editor.setSide(s)}
            options={[
              { value: "front", label: "Front" },
              { value: "back", label: "Back" },
            ]}
          />
          <div className="flex items-center">
            <ToolButton label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={() => editor.undo()}>
              <Undo2 />
            </ToolButton>
            <ToolButton label="Redo (Ctrl+Shift+Z)" disabled={!canRedo} onClick={() => editor.redo()}>
              <Redo2 />
            </ToolButton>
          </div>
          <div className="flex items-center">
            <ToolButton label="Zoom out" disabled={zoom <= ZOOMS[0]} onClick={() => zoomStep(-1)}>
              <Minus />
            </ToolButton>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="sm" className="min-w-14 tabular" aria-label={`Zoom ${Math.round(zoom * 100)} percent. Reset to fit.`} onClick={() => setZoom(1)}>
                  {zoom === 1 ? "Fit" : `${Math.round(zoom * 100)}%`}
                </Button>
              </TooltipTrigger>
              <TooltipContent>Fit the card to the window</TooltipContent>
            </Tooltip>
            <ToolButton label="Zoom in" disabled={zoom >= ZOOMS[ZOOMS.length - 1]} onClick={() => zoomStep(1)}>
              <Plus />
            </ToolButton>
          </div>
          <Button size="sm" className="bg-brand text-brand-foreground hover:bg-brand/90" onClick={() => setExporting(true)}>
            <Download /> Export
          </Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)_auto] xl:grid-cols-[320px_minmax(0,1fr)_300px] xl:grid-rows-1">
        <div className="order-1 h-[46dvh] min-h-64 border-b border-border/60 lg:order-2 lg:h-auto lg:min-h-0 lg:border-b-0">
          <Canvas zoom={zoom} />
        </div>

        <aside aria-label="Design tools" className="order-2 min-w-0 border-border/60 lg:order-1 lg:row-span-2 lg:overflow-y-auto lg:border-r xl:row-span-1">
          <Tabs defaultValue="templates" className="gap-0">
            <div className="sticky top-0 z-10 border-b border-border/60 bg-background px-2 py-2">
              <TabsList className="grid h-auto w-full grid-cols-5 group-data-horizontal/tabs:h-auto">
                <TabsTrigger value="templates" className="flex-col gap-1 py-1.5 text-[11px]">
                  <LayoutTemplate /> Templates
                </TabsTrigger>
                <TabsTrigger value="details" className="flex-col gap-1 py-1.5 text-[11px]">
                  <UserRound /> Details
                </TabsTrigger>
                <TabsTrigger value="elements" className="flex-col gap-1 py-1.5 text-[11px]">
                  <Shapes /> Elements
                </TabsTrigger>
                <TabsTrigger value="card" className="flex-col gap-1 py-1.5 text-[11px]">
                  <SlidersHorizontal /> Card
                </TabsTrigger>
                <TabsTrigger value="designs" className="flex-col gap-1 py-1.5 text-[11px]">
                  <IdCard /> My cards
                </TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="templates">
              <TemplatesPanel />
            </TabsContent>
            <TabsContent value="details">
              <DetailsPanel />
            </TabsContent>
            <TabsContent value="elements">
              <ElementsPanel />
            </TabsContent>
            <TabsContent value="card">
              <CardPanel />
            </TabsContent>
            <TabsContent value="designs">
              <DesignsPanel onOpen={(d) => void openDesign(d)} />
            </TabsContent>
          </Tabs>
        </aside>

        <aside
          aria-label="Selection and layers"
          className="order-3 min-w-0 border-t border-border/60 lg:col-start-2 lg:max-h-[40dvh] lg:overflow-y-auto xl:col-start-3 xl:max-h-none xl:border-t-0 xl:border-l"
        >
          <Inspector />
          <Layers />
        </aside>
      </div>
      <ExportDialog open={exporting} onOpenChange={setExporting} />
    </div>
  );
}
