import { describe, expect, it } from "vitest";
import { readTable, writeTable, decodeText } from "./table";
import { cardOf, MOST_PEOPLE, personName, readHeader, readTeam, uniqueNames, writeDetail } from "./team";
import { templateDesign } from "./templates";

const people = (text: string) => readTeam(readTable(text));

describe("a table", () => {
  it("is read with commas, semicolons or tabs, whatever the cells hold", () => {
    expect(readTable('Name,Job\n"Okafor, Mira","Says ""yes"""\n')).toEqual([["Name", "Job"], ["Okafor, Mira", 'Says "yes"']]);
    expect(readTable("Name;Telefon\r\nJörg;0171, 234")).toEqual([["Name", "Telefon"], ["Jörg", "0171, 234"]]);
    expect(readTable("Name\tAddress\nIda\t\"1 High Street\nLeeds\"")).toEqual([["Name", "Address"], ["Ida", "1 High Street\nLeeds"]]);
  });
  it("comes back as it was written", () => {
    const rows = [["Name", "Motto"], ["Ada, “the first”", 'He said "no"\nand left'], ["", "a;b\tc"]];
    expect(readTable(writeTable(rows))).toEqual(rows);
  });
  it("is decoded from what spreadsheets save", () => {
    const name = "Zoë Müller";
    expect(decodeText(new TextEncoder().encode(`\uFEFF${name}`))).toBe(name);
    const wide = new Uint8Array(2 + name.length * 2);
    wide.set([0xff, 0xfe]);
    [...name].forEach((sign, i) => new DataView(wide.buffer).setUint16(2 + i * 2, sign.charCodeAt(0), true));
    expect(decodeText(wide)).toBe(name);
    expect(decodeText(Uint8Array.from([...name].map((sign) => sign.charCodeAt(0))))).toBe(name);
  });
});

describe("the columns of a team", () => {
  it.each([
    ["Name,Job title,Phone,E-Mail", ["name", "title", "phone", "email"]],
    ["Vorname;Nachname;Funktion;Telefon;Stückzahl", ["first", "last", "title", "phone", "copies"]],
    ["Prénom,Nom,Poste,Courriel", ["first", "last", "title", "email"]],
    ["Имя,Фамилия,Должность,Телефон", ["first", "last", "title", "phone"]],
    ["氏名,役職,電話番号,メール", ["name", "title", "phone", "email"]],
    ["Full Name,Shoe size,Work phone", ["name", null, "phone"]],
  ])("%s", (header, meaning) => {
    const read = readHeader(readTable(header)[0]);
    // "Nom" beside a first name is a family name, whichever way it is told.
    expect(read.map((one, i) => (one === "name" && meaning[i] === "last" ? "last" : one))).toEqual(meaning);
  });

  it("puts names together", () => {
    const { team } = people("First name,Last name,Email\nMira,Okafor,mira@studio.example\nCher,,cher@studio.example");
    expect(team.columns).toEqual(["name", "email"]);
    expect(team.people.map((person) => person.details.name)).toEqual(["Mira Okafor", "Cher"]);
  });

  it("does without names of columns", () => {
    const { team, ignored } = people("Mira Okafor\tDirector\tmira@studio.example\t+1 555 010 0100\nJon Bell\tEngineer\tjon@studio.example\t+1 555 010 0101");
    expect(team.people).toHaveLength(2);
    expect(team.people[1].details).toEqual({ name: "Jon Bell", title: "Engineer", email: "jon@studio.example", phone: "+1 555 010 0101" });
    expect(ignored).toEqual([]);
  });

  it("tells what it left out", () => {
    const { ignored, empty, tooMany, team } = people(`Name,Shoe size,Copies\nMira,38,20\n,41,\n${"Somebody,40,2\n".repeat(MOST_PEOPLE)}`);
    expect(ignored).toEqual(["Shoe size"]);
    expect(empty).toBe(1);
    expect(tooMany).toBe(2);
    expect(team.people[0].copies).toBe(20);
    expect(team.people).toHaveLength(MOST_PEOPLE - 1);
  });

  it("survives nonsense", () => {
    expect(people("").team.people).toEqual([]);
    expect(people("\n\n,,,\n").team.people).toEqual([]);
    expect(people("Name,Copies\nMira,lots\nJon,-4\nIda,9999").team.people.map((person) => person.copies)).toEqual([1, 0, 250]);
  });
});

describe("the card of a person", () => {
  const { team } = people("Name,Phone\nMira Okafor,\nJon Bell,+1 555 010 0101");
  const design = { ...templateDesign("classic"), team };
  it("takes what the list has, also when a cell is empty, and the rest from the card", () => {
    const card = cardOf(design, team.people[0]);
    expect(card.details.name).toBe("Mira Okafor");
    expect(card.details.phone).toBe("");
    expect(card.details.company).toBe(design.details.company);
    expect(card.sampleFields).not.toContain("name");
    expect(cardOf(design, null)).toBe(design);
  });
  it("is written where it belongs", () => {
    const [mira] = team.people;
    const phone = writeDetail(design, mira, "phone", "123");
    expect(phone.team?.people[0].details.phone).toBe("123");
    expect(phone.details.phone).toBe(design.details.phone);
    const title = writeDetail(design, mira, "title", "Director");
    expect(title.details.title).toBe("Director");
  });
  it("gets a file name of its own", () => {
    expect(uniqueNames(["Mira", "mira", "Jon", "Mira 2", "Mira"])).toEqual(["Mira", "mira 2", "Jon", "Mira 2 2", "Mira 3"]);
    expect(personName({ id: "p", copies: 1, details: { email: "a@b.example" } })).toBe("a@b.example");
  });
});
