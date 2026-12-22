"use client";
import { type ReactNode, useId, useRef, useState } from "react";
import "./controls.css";

interface Props {
  /** What the button shows. */
  button: ReactNode;
  /** Its name, when it only shows a sign. */
  name?: string;
  className?: string;
  children: ReactNode;
}

/** A button that opens a small sheet beside it. A click on anything marked `data-close` closes it again. */
export function Menu({ button, name, className = "", children }: Props) {
  const id = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  // Many of these lie on one page, so the sheet stays empty until somebody opens it.
  const [open, setOpen] = useState(false);

  // Below the button when there is room, above it when there is not, and never outside the window.
  const place = () => {
    const box = opener.current?.getBoundingClientRect();
    const menu = sheet.current;
    if (!box || !menu) return;
    const { offsetWidth: width, offsetHeight: height } = menu;
    const below = box.bottom + 6 + height <= innerHeight - 8 || box.top < height + 14;
    const left = document.dir === "rtl" ? box.right - width : box.left;
    menu.style.top = `${Math.max(8, Math.min(innerHeight - height - 8, below ? box.bottom + 6 : box.top - 6 - height))}px`;
    menu.style.left = `${Math.max(8, Math.min(left, innerWidth - width - 8))}px`;
    menu.style.visibility = "";
  };
  return (
    <>
      <button ref={opener} type="button" className={className} popoverTarget={id} aria-label={name} title={name} aria-expanded={open}>
        {button}
      </button>
      <div
        ref={sheet}
        id={id}
        popover="auto"
        className="menu"
        onBeforeToggle={(event) => {
          if (event.newState !== "open") return;
          // It has no size before it is open, so it stays unseen until it has found its place.
          event.currentTarget.style.visibility = "hidden";
          setOpen(true);
        }}
        onToggle={(event) => {
          if (event.newState !== "open") {
            setOpen(false);
            return;
          }
          place();
          requestAnimationFrame(place);
        }}
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("[data-close]")) sheet.current?.hidePopover();
        }}
      >
        {open && children}
      </div>
    </>
  );
}
