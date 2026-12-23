"use client";
import { useCallback, useEffect, useState } from "react";
import { DesignNote } from "@/design/DesignSwitch";
import { forgetVisitor } from "@/home/visitor";
import { region, t } from "@/i18n";
import { toast } from "@/kit";
import { CardSvg } from "@/lib/card/card-svg";
import { displayDesign } from "@/lib/card/presentation";
import { clearCards, hearCards, listDesigns } from "@/lib/card/storage";
import type { Design } from "@/lib/card/types";
import { useMeasure } from "@/lib/card/use-measure";
import { useLocale } from "@/use-locale";
import "./pages.css";

export function Privacy() {
  return (
    <div className="page privacy">
      <h1>Your card never leaves your device</h1>
      <Drawer />
      <div className="privacy-words">
        <section>
          <h2>What happens to your details and images</h2>
          <p>Your name, job title, phone number, email address and other details are kept in the page and used to draw the card, to build the QR code and to write the contact file. All of that happens on your device.</p>
          <p>When you add a logo, a photo or a list of people, your browser reads the file from your device and stores a copy inside the card. It is never transmitted.</p>
        </section>
        <section>
          <h2>What this browser stores</h2>
          <p>So that you can close the tab and continue later, your cards are saved in this browser, with the details, the pictures and the people on them. The editor also remembers your units, which guides are shown, the settings of your last export and which card was open last. The site keeps your language and your theme.</p>
          <p>The classic design of CardCraft keeps its cards in this browser too. They appear here as copies, and what you change here does not change them there.</p>
          <DesignNote />
          <p>If you use a shared computer, clear your cards when you are done.</p>
        </section>
        <section>
          <h2>Data we collect</h2>
          <p>None. There is no account, no database, no advertising and no tracking, and the page loads nothing from other companies.</p>
          <p>As with every website, the server that delivers these pages sees which internet address asks for them. It does not learn what you do here.</p>
        </section>
        <section>
          <h2>QR codes</h2>
          <p>A QR code holds your data directly: your contact details, or the link you chose. It does not point to a service of ours, so nobody counts who scans it and it never expires.</p>
          <p>Anyone who scans a contact code can read what is in it, which is the point of a business card. Leave out what you would not print.</p>
        </section>
      </div>
    </div>
  );
}

/** The cards that lie in the storage of this browser right now, drawn from it. */
function Drawer() {
  const lang = useLocale();
  const measure = useMeasure();
  const [cards, setCards] = useState<Design[] | null>(null);
  const look = useCallback(async () => setCards(await listDesigns()), []);
  useEffect(() => {
    let active = true;
    const read = () => void listDesigns().then((found) => active && setCards(found));
    read();
    // The editor may be open in another tab.
    const leave = hearCards(read);
    return () => {
      active = false;
      leave();
    };
  }, []);

  const clear = async () => {
    try {
      const giveBack = await clearCards();
      forgetVisitor();
      toast.success(t("Your saved cards are gone from this browser."), {
        id: "cleared",
        duration: 20_000,
        action: {
          label: t("Undo"),
          onClick: () => void giveBack().then(look, () => toast.error(t("They could not be put back. The storage of this browser may be full."), { id: "cleared" })),
        },
      });
    } catch {
      toast.error(t("This browser did not allow it. Clear the data of this site in the settings of your browser instead."), { id: "cleared" });
    }
    await look();
  };

  const when = new Intl.DateTimeFormat(region(), { day: "numeric", month: "long", year: "numeric" });
  return (
    <section className="kept mat" aria-labelledby="kept-title">
      <div className="kept-words">
        <h2 id="kept-title">What lies in this browser right now</h2>
        {!cards?.length ? (
          // The place is kept while the storage answers. Nothing is said before it has.
          <p style={cards ? undefined : { visibility: "hidden" }}>No cards. As soon as you change one in the editor, it is kept here.</p>
        ) : (
          <>
            <p>These cards are read from the storage of your browser as you look at them. Nobody else can. Clearing removes them from the classic design as well.</p>
            <button type="button" className="btn" onClick={() => void clear()}>
              Clear saved cards
            </button>
          </>
        )}
        <p className="kept-more">Your settings, language, theme and design stay until you clear the data of this site in your browser.</p>
      </div>
      <ul className="kept-cards" aria-busy={!cards}>
        {cards?.slice(0, 12).map((card) => {
          const shown = displayDesign(card, lang);
          return (
            <li key={card.id} data-user-content="">
              <CardSvg design={shown} side="front" measure={measure} aria-hidden="true" />
              <b>{shown.name}</b>
              <small>{when.format(card.updatedAt)}</small>
            </li>
          );
        })}
        {cards && cards.length > 12 && <li className="kept-rest">{t("and {count} more", { count: cards.length - 12 })}</li>}
      </ul>
    </section>
  );
}
