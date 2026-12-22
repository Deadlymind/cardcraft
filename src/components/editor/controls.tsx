"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

import { useId, useState, type ReactNode } from "react";
import { Ban } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { normalizeHex } from "@/lib/card/color";
import { fromPt, toPt, type Unit } from "@/lib/card/sizes";
import { cn } from "@/lib/utils";

export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("space-y-3 border-b border-border/60 px-4 py-4 last:border-b-0", className)}>
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h3 className="font-sans text-xs font-semibold tracking-wide text-muted-foreground uppercase">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Field({ label, htmlFor, children, className }: { label: string; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("grid min-w-0 gap-1.5", className)}>
      <Label htmlFor={htmlFor} className="text-xs text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Decimal places shown. */
  digits?: number;
  suffix?: string;
  className?: string;
  disabled?: boolean;
  /** Report the value only when editing ends (blur or Enter), for changes that must not run on half-typed numbers. */
  lazy?: boolean;
}

/** A labelled number input that only reports valid, clamped numbers and tolerates half-typed text. */
export function NumberField({ label, value, onChange, min = -Infinity, max = Infinity, step = 1, digits = 2, suffix, className, disabled, lazy }: NumberFieldProps) {
  const id = useId();
  const shown = String(+value.toFixed(digits));
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (text: string) => {
    const n = Number(text.replace(",", "."));
    if (text.trim() !== "" && Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
  };
  return (
    <Field label={label} htmlFor={id} className={className}>
      <div className="relative">
        <Input
          id={id}
          type="number"
          dir="ltr"
          inputMode="decimal"
          disabled={disabled}
          value={draft ?? shown}
          min={Number.isFinite(min) ? min : undefined}
          max={Number.isFinite(max) ? max : undefined}
          step={step}
          onChange={(e) => {
            setDraft(e.target.value);
            if (!lazy) commit(e.target.value);
          }}
          onBlur={() => {
            if (lazy && draft !== null) commit(draft);
            setDraft(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className={cn("h-8 tabular-nums", suffix && (suffix.length > 2 ? "pr-12" : "pr-8"))}
        />
        {suffix && <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-muted-foreground">{suffix}</span>}
      </div>
    </Field>
  );
}

/** A number field for a length stored in points and shown in millimetres or inches. */
export function LengthField({ unit, value, onChange, min, max, ...rest }: Omit<NumberFieldProps, "suffix" | "step" | "digits"> & { unit: Unit }) {
  return (
    <NumberField
      {...rest}
      value={fromPt(value, unit)}
      onChange={(v) => onChange(toPt(v, unit))}
      min={min === undefined ? undefined : fromPt(min, unit)}
      max={max === undefined ? undefined : fromPt(max, unit)}
      step={unit === "mm" ? 0.5 : 0.01}
      digits={unit === "mm" ? 2 : 3}
      suffix={t(unit)}
    />
  );
}

interface ColorFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Offer "no colour" (stored as an empty string). */
  allowNone?: boolean;
  /** Quick picks, usually the colours already on the card. */
  swatches?: string[];
  className?: string;
}

export function ColorField({ label, value, onChange, allowNone, swatches, className }: ColorFieldProps) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  useLocale();
  const hex = normalizeHex(value) ?? "#000000";
  return (
    <Field label={label} htmlFor={id} className={className}>
      <div className="flex items-center gap-1.5">
        <label
          className={cn(
            "relative size-8 shrink-0 overflow-hidden rounded-md border shadow-xs focus-within:ring-3 focus-within:ring-ring/50",
            !value && "bg-[repeating-conic-gradient(var(--muted)_0_25%,transparent_0_50%)] bg-size-[10px_10px]",
          )}
          style={value ? { backgroundColor: hex } : undefined}
        >
          <span className="sr-only">{t(label === "Colour" ? "Colour picker" : label === "Swap the brand colour everywhere" ? "Brand colour picker" : `${label} colour picker`)}</span>
          <input type="color" value={hex} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </label>
        <Input
          id={id}
          dir="ltr"
          value={draft ?? (value ? hex : "")}
          placeholder={allowNone ? "None" : "#000000"}
          spellCheck={false}
          maxLength={7}
          onChange={(e) => {
            setDraft(e.target.value);
            const next = normalizeHex(e.target.value);
            if (next) onChange(next);
          }}
          onBlur={() => setDraft(null)}
          className="h-8 min-w-0 font-mono text-xs"
        />
        {allowNone && (
          <button
            type="button"
            aria-label={`No ${label.toLowerCase()}`}
            aria-pressed={!value}
            title="None"
            onClick={() => onChange("")}
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-md border text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
              !value && "border-foreground/40 bg-muted text-foreground",
            )}
          >
            <Ban className="size-3.5" />
          </button>
        )}
      </div>
      {swatches && swatches.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {swatches.slice(0, 10).map((c) => (
            <button
              key={c}
              type="button"
              aria-label={t("Use {color}", { color: c })}
              title={c}
              onClick={() => onChange(c)}
              className={cn("size-5 rounded-full border border-foreground/15 outline-none focus-visible:ring-3 focus-visible:ring-ring/50", c === hex && value && "ring-2 ring-foreground/50")}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      )}
    </Field>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
}

/** A small group of mutually exclusive toggle buttons. */
export function Segmented<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: SegmentOption<T>[]; onChange: (value: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex min-h-8 items-stretch rounded-lg bg-muted p-[3px]", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          aria-label={o.icon ? o.label : undefined}
          title={o.icon ? o.label : undefined}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex min-h-[26px] min-w-8 flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-normal [overflow-wrap:anywhere] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 [&_svg]:size-3.5",
            o.value === value && "bg-background text-foreground shadow-xs",
          )}
        >
          {o.icon ?? o.label}
        </button>
      ))}
    </div>
  );
}
