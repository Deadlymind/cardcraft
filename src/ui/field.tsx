"use client";
import { Check, ChevronDown } from "lucide-react";
import { type CSSProperties, type InputHTMLAttributes, type ReactNode, useId, useState } from "react";
import { locale, t } from "@/i18n";
import { CUSTOM_SIZE_LIMITS, formatLength, fromPt, type Unit } from "@/lib/card/sizes";
import { Menu } from "./menu";
import { readColor, readLength, readNumber } from "./read";
import "./controls.css";

export const figure = (value: number, digits = 0): string => new Intl.NumberFormat(locale(), { maximumFractionDigits: digits, useGrouping: false, numberingSystem: "latn" }).format(value);

interface TypedProps {
  label: string;
  /** Null when the chosen parts differ. */
  value: number | null;
  show: (value: number) => string;
  read: (text: string) => number | undefined;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  /** Words for the limits. */
  limits: string;
  unit?: string;
  quiet?: boolean;
  className?: string;
  disabled?: boolean;
}

/**
 * A number that can be written key by key. While somebody writes, the field keeps their text and only
 * complete numbers within the limits count. Leaving it brings a number back into the limits.
 */
function Typed({ label, value, show, read, onChange, min, max, step, limits, unit, quiet, className = "", disabled }: TypedProps) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const now = typed === null ? (value ?? undefined) : typed.trim() === "" && value === null ? undefined : read(typed);
  const wrong = typed !== null && typed.trim() !== "" && (now === undefined || now < min - 1e-6 || now > max + 1e-6);
  const within = (next: number) => Math.min(max, Math.max(min, next));
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id} className={quiet ? "unseen" : undefined}>
        {label}
      </label>
      <span className="field-box" data-wrong={wrong || undefined}>
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          disabled={disabled}
          placeholder={value === null ? t("Mixed") : undefined}
          value={typed ?? (value === null ? "" : show(value))}
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? `${id}-help` : undefined}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            setTyped(event.target.value);
            const next = read(event.target.value);
            if (next !== undefined && next >= min - 1e-6 && next <= max + 1e-6) onChange(within(next));
          }}
          onBlur={() => {
            if (now !== undefined && wrong) onChange(within(now));
            setTyped(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") setTyped(null);
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            event.preventDefault();
            const by = (event.key === "ArrowUp" ? step : -step) * (event.shiftKey ? 10 : 1);
            setTyped(null);
            onChange(within((now ?? value ?? min) + by));
          }}
        />
        {unit && <i translate="no">{unit}</i>}
      </span>
      {wrong && (
        <small id={`${id}-help`} className="field-help" role="alert">
          {limits}
        </small>
      )}
    </div>
  );
}

interface NumberProps {
  label: string;
  value: number | null;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  digits?: number;
  unit?: string;
  quiet?: boolean;
  className?: string;
  disabled?: boolean;
}

/** A number with its unit. Arrow keys count up and down, Shift takes bigger steps. */
export function NumberField({ min = -1e6, max = 1e6, step = 1, digits = 0, ...rest }: NumberProps) {
  return <Typed {...rest} min={min} max={max} step={step} show={(value) => figure(value, digits)} read={readNumber} limits={t("From {min} to {max}", { min: figure(min, digits), max: figure(max, digits) })} />;
}

interface LengthProps extends Omit<NumberProps, "digits" | "step"> {
  unit: Unit;
}

/** A length in points, shown and written in millimetres or inches. */
export function LengthField({ min = -CUSTOM_SIZE_LIMITS.max * 2, max = CUSTOM_SIZE_LIMITS.max * 2, unit, ...rest }: LengthProps) {
  return (
    <Typed
      {...rest}
      unit={unit}
      min={min}
      max={max}
      step={unit === "mm" ? 72 / 25.4 / 2 : 72 / 32}
      show={(value) => figure(fromPt(value, unit), unit === "mm" ? 2 : 3)}
      read={(text) => readLength(text, unit)}
      limits={t("From {min} to {max}", { min: formatLength(min, unit, false), max: formatLength(max, unit) })}
    />
  );
}

/** A slider with its number beside it. */
export function SliderField({ label, value, onChange, min, max, step = 1, digits = 0, unit }: Required<Pick<NumberProps, "label" | "value" | "onChange" | "min" | "max">> & Pick<NumberProps, "step" | "digits" | "unit">) {
  const at = value ?? min;
  return (
    <div className="slider">
      <NumberField label={label} value={value} onChange={onChange} min={min} max={max} step={step} digits={digits} unit={unit} />
      <input
        type="range"
        aria-label={t(label)}
        min={min}
        max={max}
        step={step}
        value={at}
        style={{ "--part": Math.min(1, Math.max(0, (at - min) / (max - min))) } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

interface TextProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "onFocus" | "onBlur"> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** Several lines. */
  rows?: number;
  aside?: ReactNode;
}

export function TextField({ label, value, onChange, onFocus, onBlur, rows, aside, className = "", ...rest }: TextProps) {
  const id = useId();
  const common = { id, value, "data-user-content": "", onFocus, onBlur };
  return (
    <div className={`field ${className}`}>
      <span className="field-head">
        <label htmlFor={id}>{label}</label>
        {aside}
      </span>
      <span className="field-box">
        {rows ? (
          <textarea {...common} rows={rows} dir="auto" placeholder={rest.placeholder} maxLength={rest.maxLength} onChange={(event) => onChange(event.target.value)} />
        ) : (
          <input dir="auto" autoComplete="off" {...rest} {...common} onChange={(event) => onChange(event.target.value)} />
        )}
      </span>
    </div>
  );
}

interface Option<T> {
  value: T;
  label: string;
  icon?: ReactNode;
  plain?: boolean;
}

/** A few choices side by side, one of them on. */
export function Choice<T extends string | number>({ legend, value, options, onChange, quiet, className = "" }: { legend: string; value: T | null; options: readonly Option<T>[]; onChange: (value: T) => void; quiet?: boolean; className?: string }) {
  const name = useId();
  return (
    <fieldset className={`choice ${className}`}>
      <legend className={quiet ? "unseen" : undefined}>{legend}</legend>
      <div className="either">
        {options.map((option) => (
          <label key={option.value} title={option.icon ? t(option.label) : undefined}>
            <input type="radio" name={name} checked={value === option.value} onChange={() => onChange(option.value)} aria-label={option.icon ? t(option.label) : undefined} />
            <span translate={option.plain ? "no" : undefined}>{option.icon ?? option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Something that is either on or off. */
export function Switch({ label, checked, onChange, help, disabled }: { label: string; checked: boolean; onChange: (checked: boolean) => void; help?: string; disabled?: boolean }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span>
        <b>{label}</b>
        {help && <small>{help}</small>}
      </span>
    </label>
  );
}

export function Pick({ label, value, onChange, children, quiet, className = "" }: { label: string; value: string; onChange: (value: string) => void; children: ReactNode; quiet?: boolean; className?: string }) {
  const id = useId();
  return (
    <div className={`field ${className}`}>
      <label htmlFor={id} className={quiet ? "unseen" : undefined}>
        {label}
      </label>
      <span className="field-box field-pick">
        <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
          {children}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </span>
    </div>
  );
}

/**
 * A colour: written as digits, taken from the colours that are on the card already, or mixed in the
 * picker of the system.
 */
export function ColorField({ label, value, onChange, swatches, none, quiet }: { label: string; /** Null when the chosen parts differ, empty for no colour. */ value: string | null; onChange: (value: string) => void; swatches: readonly string[]; /** Offers no colour under this name. */ none?: string; quiet?: boolean }) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const known = value === null ? "" : value === "" ? "" : value.toUpperCase();
  const wrong = typed !== null && typed.trim() !== "" && readColor(typed, true) === undefined;
  return (
    <div className="field color">
      <label htmlFor={id} className={quiet ? "unseen" : undefined}>
        {label}
      </label>
      <span className="field-box" data-wrong={wrong || undefined}>
        <Menu className="color-now" name={t("Choose: {name}", { name: t(label) })} button={<span data-none={value === "" || undefined} data-mixed={value === null || undefined} style={{ background: value || undefined }} />}>
          <div className="color-sheet">
            <p>On this card</p>
            <div className="color-list">
              {none && (
                <button type="button" data-close="" className="swatch" data-none="" aria-pressed={value === ""} aria-label={t(none)} title={t(none)} onClick={() => onChange("")}>
                  <span />
                </button>
              )}
              {swatches.map((color) => (
                <button key={color} type="button" data-close="" className="swatch" aria-pressed={value === color} aria-label={t("Use {color}", { color: color.toUpperCase() })} title={color.toUpperCase()} onClick={() => onChange(color)}>
                  <span style={{ background: color }}>{value === color && <Check size={16} aria-hidden="true" />}</span>
                </button>
              ))}
            </div>
            <label className="color-mix">
              <input type="color" value={value || "#1d5a4b"} onChange={(event) => onChange(event.target.value)} />
              <span>Mix another colour</span>
            </label>
          </div>
        </Menu>
        <input
          id={id}
          type="text"
          translate="no"
          spellCheck={false}
          autoComplete="off"
          maxLength={24}
          placeholder={value === null ? t("Mixed") : value === "" && none ? t(none) : undefined}
          value={typed ?? known}
          aria-invalid={wrong || undefined}
          aria-describedby={wrong ? `${id}-help` : undefined}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            setTyped(event.target.value);
            const next = readColor(event.target.value);
            if (next) onChange(next);
          }}
          onBlur={() => {
            const next = typed === null ? undefined : readColor(typed, true);
            if (next && next !== value) onChange(next);
            setTyped(null);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            const next = typed === null ? undefined : readColor(typed, true);
            if (next) onChange(next);
            setTyped(null);
          }}
        />
      </span>
      {wrong && (
        <small id={`${id}-help`} className="field-help">
          Six digits, such as #1D5A4B
        </small>
      )}
    </div>
  );
}
