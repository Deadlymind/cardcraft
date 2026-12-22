import { describe, expect, it } from "vitest";
import { readContacts } from "./contacts";
import { EMPTY_DETAILS } from "./types";
import { buildVCard } from "./vcard";

const file = (...lines: string[]) => ["BEGIN:VCARD", ...lines, "END:VCARD", ""].join("\r\n");

describe("contact files", () => {
  it("come back the way they were written here", () => {
    const details = { ...EMPTY_DETAILS, name: "Zoë Müller-Lunt, PhD", title: "Head of paper; and ink", company: "Marlow, Daughter & a rather long name for a company that needs a second line", phone: "+1 (555) 010-0108", email: "zoe@marlow.example", website: "marlow.example", address: "6 Thread Street, Millbrook", linkedin: "linkedin.com/in/zoe", instagram: "@zoe.prints", social: "@zoe@print.example" };
    expect(readContacts(buildVCard(details))).toEqual([Object.fromEntries(Object.entries(details).filter(([, value]) => value))]);
  });

  it("from an iPhone give the number and the address for work", () => {
    const [one] = readContacts(
      file(
        "VERSION:3.0",
        "N:Okafor;Mira;;;",
        "ORG:Okafor Studio;Second floor;",
        "item1.TEL;type=pref:+44 20 7946 0142",
        "TEL;type=HOME;type=VOICE:+44 20 7946 0001",
        "TEL;type=WORK;type=VOICE:+44 20 7946 0155",
        "TEL;type=WORK;type=FAX;type=pref:+44 20 7946 0156",
        "EMAIL;type=INTERNET;type=HOME;type=pref:mira@home.example",
        "EMAIL;type=INTERNET;type=WORK:mira@okafor.example",
        "item2.ADR;type=WORK;type=pref:;;12 Chancery Row\\, 2nd floor;London;;WC2A 1AA;United Kingdom",
        "item3.URL;type=pref:https://okafor.example/",
        "X-SOCIALPROFILE;type=linkedin;x-user=mira:https://www.linkedin.com/in/mira",
        "BDAY:1985-04-12",
        "NOTE:Prefers calls after ten",
        "PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQSkZJRgABAQ",
        " AAAQABAAD/2wBDAAMC",
      ),
    );
    expect(one).toEqual({ name: "Mira Okafor", company: "Okafor Studio", phone: "+44 20 7946 0155", email: "mira@okafor.example", website: "okafor.example", address: "12 Chancery Row, 2nd floor, London WC2A 1AA, United Kingdom", linkedin: "linkedin.com/in/mira" });
  });

  it("of version 2.1 come with coded letters on several lines", () => {
    const [one] = readContacts(file("VERSION:2.1", "N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:M=C3=BCller;J=C3=B6rg;;;", "FN;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:J=C3=B6rg=20=", "M=C3=BCller", "TEL;CELL:+49 30 5550 0171", "ADR;WORK:;;Hauptstr. 5;Berlin;;10115;"));
    expect(one).toEqual({ name: "Jörg Müller", phone: "+49 30 5550 0171", address: "Hauptstr. 5, 10115 Berlin" });
  });

  it("of version 4.0 may name the scheme and the language", () => {
    const [one] = readContacts(file("VERSION:4.0", "FN;LANGUAGE=en:Sol Reyes", 'TEL;VALUE=uri;PREF=1;TYPE="voice,work":tel:+1-555-010-0146', "ADR;TYPE=work:;;77 Span Road;Duluth;MN;55802;USA", "URL:http://old.example/shop"));
    expect(one).toEqual({ name: "Sol Reyes", phone: "+1-555-010-0146", address: "77 Span Road, Duluth, MN 55802, USA", website: "http://old.example/shop" });
  });

  it("may hold a whole address book, and empty entries don't count", () => {
    const book = file("VERSION:3.0", "FN:One") + file("VERSION:3.0", "N:;;;;") + file("VERSION:3.0", "N:Vogt;Lena;;;", "TITLE:Editor");
    expect(readContacts(book)).toEqual([{ name: "One" }, { name: "Lena Vogt", title: "Editor" }]);
    for (const text of ["", "Name,Phone\nA,1", "BEGIN:VCARD\nFN:Cut off"]) expect(readContacts(text), text).toEqual([]);
  });
});
