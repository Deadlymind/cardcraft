"use client";

import { t } from "@/i18n";

import { ChevronDown, ChevronUp, Eye, EyeOff, Image as ImageIcon, Lock, QrCode, Shapes, Smile, Type, Unlock } from "lucide-react";
import { elementName, restack } from "@/lib/card/ops";
import { isRendered } from "@/lib/card/text";
import type { CardElement } from "@/lib/card/types";
import { cn } from "@/lib/utils";
import { Section } from "./controls";
import { editor, useDisplayDesign, useEditor } from "./store";

const TYPE_ICON: Record<CardElement["type"], typeof Type> = { text: Type, shape: Shapes, image: ImageIcon, icon: Smile, qr: QrCode };

function RowButton({ label, onClick, children, active }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean }) {
  return (
    <button
      type="button"
      translate="no"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-3.5",
        active && "text-foreground",
      )}
    >
      {children}
    </button>
  );
}

/** The stacking order of the current side, top-most element first. */
export function Layers() {
  const design = useDisplayDesign();
  const { details } = design;
  const side = useEditor((s) => s.side);
  const selection = useEditor((s) => s.selection);
  const ordered = [...design[side].elements].reverse();
  return (
    <Section title={`Layers (${side})`}>
      {ordered.length === 0 ? (
        <p className="text-xs text-muted-foreground">This side is empty. Add text, shapes or a QR code from the Elements tab.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-0.5" aria-label="Layers, top first">
          {ordered.map((el, index) => {
            const Icon = TYPE_ICON[el.type];
            const selected = selection.includes(el.id);
            const name = elementName(el, details);
            const faded = !isRendered(el, details);
            return (
              <li key={el.id} className={cn("group flex items-center gap-0.5 rounded-md pr-0.5", selected ? "bg-brand-soft" : "hover:bg-muted/60")}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={(e) => (e.shiftKey || e.metaKey || e.ctrlKey ? editor.toggleSelect(el.id) : editor.select([el.id]))}
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                    faded && "text-muted-foreground",
                  )}
                >
                  <Icon className={cn("size-3.5 shrink-0", selected ? "text-brand" : "text-muted-foreground")} />
                  <span translate="no" dir="auto" className="truncate">{name}</span>
                </button>
                <RowButton label={t("Bring {name} forward", { name })} onClick={() => index > 0 && editor.commit((d) => restack(d, side, [el.id], "forward"))}>
                  <ChevronUp />
                </RowButton>
                <RowButton label={t("Send {name} backward", { name })} onClick={() => index < ordered.length - 1 && editor.commit((d) => restack(d, side, [el.id], "backward"))}>
                  <ChevronDown />
                </RowButton>
                <RowButton label={el.hidden ? t("Show {name}", { name }) : t("Hide {name}", { name })} active={el.hidden} onClick={() => editor.patch([el.id], () => ({ hidden: el.hidden ? undefined : true }))}>
                  {el.hidden ? <EyeOff /> : <Eye />}
                </RowButton>
                <RowButton label={el.locked ? t("Unlock {name}", { name }) : t("Lock {name}", { name })} active={el.locked} onClick={() => editor.patch([el.id], () => ({ locked: el.locked ? undefined : true }))}>
                  {el.locked ? <Lock /> : <Unlock />}
                </RowButton>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
