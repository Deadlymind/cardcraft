"use client";
import { Menu, Moon, Sun, X } from "lucide-react";
import { ThemeProvider, useTheme } from "next-themes";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { LanguageMenu } from "@/app/language";
import { DesignSwitch } from "@/design/DesignSwitch";
import { Kit, LoadoutButton } from "@/kit";
import { pages, product } from "./product";
import "./shell.css";

function Links({ onLeave }: { onLeave?: () => void }) {
  const route = usePathname().replace(/\/?$/, "/");
  return pages.map(({ href, title }) => (
    <Link key={href} href={href} aria-current={route === href ? "page" : undefined} onClick={onLeave}>
      {title}
    </Link>
  ));
}

function Header() {
  const menu = useRef<HTMLDialogElement>(null);
  const { resolvedTheme, setTheme } = useTheme();
  const close = () => menu.current?.close();
  return (
    <header className="top">
      <Link href="/" className="brand" translate="no">
        {/* Not /icon.svg: the browser may still hold the one of the classic design under that name. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing that needs no loader */}
        <img src="/kit/icons/cardcraft.svg" alt="" width={34} height={34} />
        {product.name}
      </Link>
      <nav className="top-links" aria-label="Pages">
        <Links />
      </nav>
      <div className="top-tools">
        <DesignSwitch here="new" />
        <LanguageMenu />
        <button type="button" className="tool" aria-label="Toggle theme" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
          <Sun className="sun" size={20} aria-hidden="true" />
          <Moon className="moon" size={20} aria-hidden="true" />
        </button>
        <button type="button" className="tool top-menu" aria-label="Menu" aria-haspopup="dialog" onClick={() => menu.current?.showModal()}>
          <Menu size={22} aria-hidden="true" />
        </button>
        <LoadoutButton className="tool" />
      </div>
      <dialog
        ref={menu}
        className="drawer"
        aria-label="Menu"
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        <button type="button" className="tool" aria-label="Close" onClick={close}>
          <X size={22} aria-hidden="true" />
        </button>
        <nav aria-label="Pages">
          <Link href="/" onClick={close}>
            Home
          </Link>
          <Links onLeave={close} />
        </nav>
        <DesignSwitch here="new" row />
      </dialog>
    </header>
  );
}

function Footer() {
  return (
    <footer className="foot">
      <p>Your cards and everybody on them stay on this device.</p>
      <nav aria-label="Footer">
        <Link href="/privacy/">Privacy</Link>
        <Link href="/faq/">FAQ</Link>
        <a href={product.source} target="_blank" rel="noreferrer">
          View source
        </a>
        <a href="https://deadlymind.com/en/loadout" target="_blank" rel="noreferrer" translate="no">
          Loadout
        </a>
      </nav>
    </footer>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const editing = usePathname().startsWith("/editor");
  return (
    <ThemeProvider attribute="class" defaultTheme="system" disableTransitionOnChange>
      <a href="#main" className="skip">
        Skip to the content
      </a>
      <Header />
      <main id="main" tabIndex={-1} className={editing ? "desk" : undefined}>
        {children}
      </main>
      <Footer />
      <Kit app={product.id} pages={[{ href: "/", title: "Home" }, ...pages]} />
    </ThemeProvider>
  );
}
