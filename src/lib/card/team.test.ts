import { describe, expect, it } from "vitest";
import { isHeader, readHeader } from "./columns";
import { readTable, writeTable, decodeText } from "./table";
import { cardOf, MOST_PEOPLE, personName, placeOf, readTeam, uniqueNames, writeDetail } from "./team";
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

  // The tables that people really have: what address books and staff lists write into their first row.
  it.each([
    ["Employee ID,Name,Email\n1041,Ada Byron,ada@x.example", "- name email"],
    ["Contact email,Contact name\nada@x.example,Ada", "email name"],
    ["Company email,Company,Office Phone\na@x.example,Fieldnote,+1 555 010 0100", "email company phone"],
    ["Work Email,Name,Position ID,Position\na@x.example,Ada,77,Printer", "email name - title"],
    ["Title,First Name,Last Name,Job Title\nMrs,Ada,Byron,Mathematician", "- first last title"],
    ["Name,Phone,Mobile\nAda,+1 555 1,+1 555 2", "name phone -"],
    ["Name,Street,ZIP,City,Country\nAda,Hauptstr. 5,10115,Berlin,Germany", "name street zip city -"],
    ["Name,City\nAda,Berlin", "name -"],
    ["Company Main Phone,Business Phone,Mobile Phone,Name\n+1 1111,+1 2222,+1 3333,Ada", "- phone - name"],
    // Google
    ["Name,E-mail 1 - Type,E-mail 1 - Value,Phone 1 - Type,Phone 1 - Value,Organization 1 - Name,Organization 1 - Title,Website 1 - Value\nAda,* Work,a@x.example,Mobile,+1 555 010,Fieldnote,Printer,https://x.example", "name - email - phone company title website"],
    // Outlook
    ["Title,First Name,Middle Name,Last Name,Company,Job Title,Business Street,Business City,Business State,Business Postal Code,Business Country/Region,Assistant's Phone,Business Fax,Business Phone,E-mail Address,Manager's Name,Web Page\nMrs,Ada,K.,Byron,Fieldnote,Printer,1 High St,Leeds,Yorks,LS1,UK,+44 1,+44 2,+44 113 4,a@x.example,Charles,x.example", "- first - last company title street city region zip - - - phone email - website"],
    ["Vorname;Nachname;Telefon geschäftlich;Telefon privat;E-Mail geschäftlich;Straße;PLZ;Ort\nAda;Byron;030 1234;030 9999;a@x.example;Hauptstraße 5;10115;Berlin", "first last phone - email street zip city"],
    ["Prénom;Nom;Téléphone de l'entreprise;Adresse de messagerie;Code postal;Ville;Adresse\nAda;Byron;01 02 03;a@x.example;75001;Paris;1 rue X", "first name phone email zip city address"],
    ["Họ;Tên;Chức vụ;Điện thoại\nNguyễn;Văn An;Thợ in;028 123", "last first title phone"],
    ["工号,姓名,职位,公司电话,手机号码,工作邮箱,公司名称,办公地址\n12,王小明,经理,010-1234,138 0000,a@x.example,某某公司,北京", "- name title phone - email company address"],
    ["الاسم,المسمى الوظيفي,رقم الهاتف,البريد الإلكتروني,اسم الشركة\nمريم,مديرة,123456,a@x.example,شركة", "name title phone email company"],
  ])("%s", (text, meanings) => {
    const [header, ...rows] = readTable(text);
    expect(isHeader(header, rows)).toBe(true);
    expect(readHeader(header, rows).map((one) => one ?? "-").join(" ")).toBe(meanings);
  });

  it("does not take a person for the names of the columns, nor the other way round", () => {
    for (const text of ["Jane Doe,Company Secretary,State Street Bank", "Mira Okafor,Mobile Developer,Fieldnote", "Site Manager,Location Scout", "Handy Smith,Carpenter"]) expect(people(`${text}\nSam Roe,Engineer,Whatever`).header, text).toBeNull();
    for (const text of ["Name", "Name,Department", "Position", "Copies,Name"]) expect(people(`${text}\nAda,Sales,2`).header, text).not.toBeNull();
    // Only for Excel, and a title above the table.
    expect(people("sep=;\nName;Telefon\nJörg;0171 234").team.people.map((one) => one.details)).toEqual([{ name: "Jörg", phone: "0171 234" }]);
    expect(people("Staff list 2026\n\nName,Job title\nAda,Printer").team.people.map((one) => one.details)).toEqual([{ name: "Ada", title: "Printer" }]);
  });

  it("knows a first row in a language that it does not speak, and says that it has guessed", () => {
    const first = (text: string) => {
      const read = people(text);
      return [read.header !== null, read.clear, read.meanings, read.team.people.map((one) => one.details.name)];
    };
    expect(first("Namn;Befattning;E-post\nAda Byron;Tryckare;ada@x.example\nBo Li;Lärling;")).toEqual([true, false, ["name", "title", "email"], ["Ada Byron", "Bo Li"]]);
    expect(first("Név,Beosztás,Mobilszám\nAda Byron,Nyomdász,+36 1 555 0100")).toEqual([true, false, ["name", "title", "phone"], ["Ada Byron"]]);
    // Somebody without an address is no name of a column.
    for (const nothing of ["", "none", "TBA", "n/a", "-"]) expect(first(`Ada Byron,Printer,${nothing}\nBo Li,Binder,bo@x.example`), nothing).toEqual([false, false, ["name", "title", "email"], ["Ada Byron", "Bo Li"]]);
    expect(people("Name,Email\nAda,none\nBo Li,bo@x.example").team.people.map((one) => one.details.email)).toEqual(["", "bo@x.example"]);
    expect(first("Name,Email\nAda,ada@x.example").slice(0, 2)).toEqual([true, true]);
    expect(first("Name,Email,Shoe size\nAda,ada@x.example,38").slice(0, 2)).toEqual([true, false]);
    // A list without names has none to guess.
    expect(people("Email,Job title\nada@x.example,Printer")).toMatchObject({ clear: true, meanings: ["email", "title"] });
  });

  it("goes by what somebody says about the columns", () => {
    const text = "Nimi,Numero,Kaupunki\nAda,+1 555 010 0100,Oslo";
    const { team, header } = readTeam(readTable(text), { header: true, meanings: ["name", "phone", "address"] });
    expect(header).toEqual(["Nimi", "Numero", "Kaupunki"]);
    expect(team.people.map((one) => one.details)).toEqual([{ name: "Ada", phone: "+1 555 010 0100", address: "Oslo" }]);
    expect(readTeam(readTable("Name,Phone\nAda,1"), { header: false }).team.people).toHaveLength(2);
  });

  it("puts names together", () => {
    const { team } = people("First name,Last name,Email\nMira,Okafor,mira@studio.example\nCher,,cher@studio.example");
    expect(team.columns).toEqual(["name", "email"]);
    expect(team.people.map((person) => person.details.name)).toEqual(["Mira Okafor", "Cher"]);
    const names = (text: string) => people(text).team.people.map((person) => person.details.name);
    expect(names("姓,名\n王,小明")).toEqual(["王小明"]);
    expect(names("Họ;Tên\nNguyễn;Văn An")).toEqual(["Nguyễn Văn An"]);
    expect(names("Prénom,Nom\nJean,Dupont\nZoé,Zoé Martin")).toEqual(["Jean Dupont", "Zoé Martin"]);
    // Nearly all of them stand the other way round, so it is a habit of the list and no title.
    const around = people('Name,Position\n"Byron, Ada",Mathematician\n"Li, Bo",Printer\nCher,Singer');
    expect(around.team.people.map((person) => person.details.name)).toEqual(["Ada Byron", "Bo Li", "Cher"]);
    expect(around.around).toEqual(["Byron, Ada", "Ada Byron"]);
    expect(names('Name,Position\n"Ada Byron, CPA",Accountant\n"Bo Li, PhD",Printer')).toEqual(["Ada Byron, CPA", "Bo Li, PhD"]);
  });

  it("puts an address together in the order of its columns", () => {
    expect(placeOf([["street", "Hauptstr. 5"], ["zip", "10115"], ["city", "Berlin"]])).toBe("Hauptstr. 5, 10115 Berlin");
    expect(placeOf([["street", "12 Main St"], ["more", "Floor 2"], ["city", "Springfield"], ["region", "IL"], ["zip", "62701"]])).toBe("12 Main St, Floor 2, Springfield, IL 62701");
    expect(placeOf([["street", "Ringstr. 1"], ["zip", ""], ["city", "Köln"]])).toBe("Ringstr. 1, Köln");
    expect(placeOf([["zip", "100-0001"], ["region", "東京都"], ["city", "千代田区"], ["address", "千代田1-1"]])).toBe("100-0001 東京都千代田区千代田1-1");
    // The whole address, and the town once more beside it.
    expect(placeOf([["address", "1 High St, Springfield, IL 62701"], ["city", "Springfield"], ["zip", "62701"]])).toBe("1 High St, Springfield, IL 62701");
  });

  it("knows what spreadsheets make of numbers and empty cells", () => {
    const { team, shortened } = people("Name,Phone,Email\nAda,4.47911E+11,#N/A\nBo,'+44 113 496 0000,n/a\nNull,-,null");
    expect(team.people.map((one) => one.details)).toEqual([{ name: "Ada", phone: "4.47911E+11", email: "" }, { name: "Bo", phone: "+44 113 496 0000", email: "" }, { name: "Null", phone: "", email: "" }]);
    expect(shortened).toEqual(["4.47911E+11"]);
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
    const some = people('Name,Copies\nMira,lots\nJon,-4\nIda,"1,000"');
    expect(some.team.people.map((person) => person.copies)).toEqual([1, 0, 250]);
    expect(some.clipped).toBe(1);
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
