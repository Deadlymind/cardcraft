import { describe, expect, it } from "vitest";
import { qrMatrix, qrPayload } from "./qr";
import { readTable, writeTable } from "./table";
import { cardOf, readTeam } from "./team";
import { templateDesign } from "./templates";
import { readContact, readQr } from "./testing/read-qr";
import type { Details, QrElement } from "./types";

const base = templateDesign("engraved");
const scan = (details: Details, ecc: QrElement["ecc"] = "M") => {
  const matrix = qrMatrix(qrPayload({ mode: "vcard", value: "" }, details), ecc)!;
  return readQr(matrix.size, (row, column) => matrix.dark[row * matrix.size + column]).text;
};

describe("the QR code, read back", () => {
  it.each(["L", "M", "Q", "H"] as const)("says every word again, at strength %s", (ecc) => {
    const names = ["Zoë Müller-Lüdenscheidt", "Nguyễn Thị Ánh", "山田 太郎", "محمد علي", "Анна Каренина", 'O\'Brien "Bob" \\ Backslash', "Ada; Byron", "👩‍💻 Dev"];
    for (const name of names) expect(readContact(scan({ ...base.details, name }, ecc)).FN).toEqual([name]);
  });

  it("holds the contact with every sign in its place", () => {
    const details: Details = { ...base.details, name: "Byron, Ada", title: "R&D <Lead>, 100 %; Berlin", company: "Müller & Söhne", phone: "\u202a+49\u202f170 1234567\u202c", email: "ada+cards@x.example", website: "x.example/a;b?c=1", address: "Hauptstraße 5\n10115 Berlin; Hof, 2. OG", linkedin: "@ada" };
    expect(readContact(scan(details))).toEqual({
      VERSION: ["3.0"],
      N: ["Byron", "Ada", "", "", ""],
      FN: ["Ada Byron"],
      ORG: ["Müller & Söhne"],
      TITLE: ["R&D <Lead>, 100 %; Berlin"],
      TEL: ["+49 170 1234567"],
      EMAIL: ["ada+cards@x.example"],
      URL: ["https://x.example/a;b?c=1"],
      ADR: ["", "", "Hauptstraße 5, 10115 Berlin; Hof, 2. OG", "", "", "", ""],
      "X-SOCIALPROFILE/linkedin": ["https://www.linkedin.com/in/ada"],
    });
  });

  it("is the right one on each of five hundred cards", () => {
    const long = "Wolfeschlegelsteinhausenbergerdorff ".repeat(4).trim();
    const rows = Array.from({ length: 500 }, (_, i) => [
      i === 7 ? long : i === 8 ? "دينا الفارسي" : `Person ${i + 1}, "The ${i % 9}" O'Neil`,
      i % 7 ? `Title ${i}; dept, ${i % 5}` : "",
      i % 5 ? `p${i + 1}@x.example` : "",
      `+1 555 ${String(i).padStart(4, "0")}`,
    ]);
    const { team } = readTeam(readTable(writeTable([["Full name", "Job title", "E-mail", "Phone"], ...rows])));
    expect(team.people).toHaveLength(500);
    const design = { ...base, team };
    for (const [i, person] of team.people.entries()) {
      const { details } = cardOf(design, person);
      const [name, title, email, phone] = rows[i];
      expect([details.name, details.title, details.email, details.phone]).toEqual(rows[i]);
      const contact = readContact(scan(details));
      expect([contact.FN, contact.TITLE ?? [""], contact.EMAIL ?? [""], contact.TEL, contact.ORG]).toEqual([[name], [title], [email], [phone], [base.details.company]]);
    }
  });
});
