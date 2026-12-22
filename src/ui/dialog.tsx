"use client";
import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import "./controls.css";

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** The buttons at the lower edge, always in sight. */
  foot?: ReactNode;
  className?: string;
}

/** A window over the page. It opens when it is rendered. */
export function Dialog({ title, onClose, children, foot, className = "" }: Props) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  /** The pointer went down outside the paper. Text that is selected beyond its edge does not close the window. */
  const outside = useRef(false);
  useEffect(() => {
    const own = dialog.current;
    if (own && !own.open) own.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className={`dialog ${className}`}
      aria-labelledby={id}
      onClose={(event) => event.target === event.currentTarget && onClose()}
      onPointerDown={(event) => {
        outside.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (outside.current && event.target === event.currentTarget) event.currentTarget.close();
      }}
    >
      <div className="dialog-paper">
        <header>
          <h2 id={id}>{title}</h2>
          <button type="button" className="sign" aria-label="Close" onClick={() => dialog.current?.close()}>
            <X size={22} aria-hidden="true" />
          </button>
        </header>
        <div className="dialog-body">{children}</div>
        {foot && <footer>{foot}</footer>}
      </div>
    </dialog>
  );
}
