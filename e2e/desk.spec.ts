// The tools of the editor, one after the other.
import { expect, test } from "@playwright/test";
import { bar, card, choice, downloaded, drag, dropped, message, middle, number, onCard, openDesk, panel, props, rail, readPdf, readPng, readZip, stacked, state, stored, torn, windowOf, words } from "./bench";
import { png } from "./samples";
import { covered, overflow, settle, shoot, watch } from "./site";

const layerName = "Name of this layer";
const field = (page: Parameters<typeof props>[0], label: string) => props(page).getByRole("textbox", { name: label, exact: true });

test("a part moves with distances and guides, and one step takes it back", async ({ page }) => {
  await openDesk(page);
  const job = await middle(words(page, "Bookbinder"));
  await page.mouse.click(job.x, job.y);
  await expect(props(page).getByLabel(layerName)).toHaveValue("Job title");
  await settle(page, 150);
  await shoot(page, "desk-text");
  const [left, top] = [await number(field(page, "From the left")), await number(field(page, "From the top"))];
  await drag(page, job, { x: job.x + 130, y: job.y + 34 }, async () => {
    await expect(page.locator(".mat-gap").first()).toBeVisible();
    await shoot(page, "desk-drag");
  });
  await expect(page.locator(".mat-gap")).toHaveCount(0);
  expect(await number(field(page, "From the left"))).toBeGreaterThan(left + 10);
  await bar(page, "Undo").click();
  await expect.poll(() => number(field(page, "From the left"))).toBeCloseTo(left, 1);
  expect(await number(field(page, "From the top"))).toBeCloseTo(top, 1);
  await expect(bar(page, "Undo")).toBeDisabled();

  // Close to the line of another part it comes to rest on that line.
  const phone = await middle(words(page, "+1 (555) 010-0108"));
  const s = (await onCard(page, 1, 0)).x - (await onCard(page, 0, 0)).x;
  await drag(page, phone, { x: phone.x + 3 * s, y: phone.y - 30 * s }, async () => expect(page.locator(".mat-guide")).not.toHaveCount(0));
  await bar(page, "Undo").click();

  // Escape in the middle of a drag puts it back at once.
  await drag(page, phone, { x: phone.x + 60, y: phone.y - 60 }, () => page.keyboard.press("Escape"));
  await expect(bar(page, "Undo")).toBeDisabled();
});

test("parts grow, turn, line up and stay where they are locked", async ({ page }) => {
  await openDesk(page);
  await rail(page, "Add").click();
  await panel(page).getByRole("button", { name: "Rectangle" }).click();
  await expect(field(page, "Width")).toBeVisible();
  const [w, h] = [await number(field(page, "Width")), await number(field(page, "Height"))];
  const corner = await middle(page.locator('[data-handle="se"] .mat-handle'));
  await drag(page, corner, { x: corner.x + 40, y: corner.y + 40 });
  expect(await number(field(page, "Width"))).toBeGreaterThan(w + 2);
  expect(await number(field(page, "Height"))).toBeGreaterThan(h + 2);
  const turn = await middle(page.locator('[data-handle="turn"] circle').last());
  await drag(page, turn, { x: turn.x + 90, y: turn.y + 40 }, () => shoot(page, "desk-turn"));
  expect(Math.abs(await number(field(page, "Rotation")))).toBeGreaterThan(5);

  // Three texts at once.
  await page.keyboard.press("Escape");
  for (const [i, text] of ["Ida Marlow", "Bookbinder", "marlow.example"].entries()) {
    const at = await middle(words(page, text).last());
    if (i) await page.keyboard.down("Shift");
    await page.mouse.click(at.x, at.y);
    if (i) await page.keyboard.up("Shift");
  }
  await expect(props(page).getByRole("heading", { name: "3 elements selected" })).toBeVisible();
  await props(page).getByRole("button", { name: "Align left" }).click();
  await settle(page, 150);
  await shoot(page, "desk-three");
  await rail(page, "Layers").click();
  const lefts = [];
  for (const text of ["Name: Ida Marlow", "Job title: Bookbinder", "Website: marlow.example"]) {
    await panel(page).getByRole("button", { name: text, exact: true }).click();
    lefts.push(await number(field(page, "From the left")));
  }
  expect(Math.max(...lefts) - Math.min(...lefts)).toBeLessThan(0.02);
  // The web address stood on the right before. It keeps to the line on the left from now on.
  await expect(choice(props(page), "Align text left")).toBeChecked();

  await panel(page).getByRole("button", { name: "Lock Website: marlow.example" }).click();
  await panel(page).getByRole("button", { name: "Website: marlow.example", exact: true }).click();
  await settle(page, 150);
  await shoot(page, "desk-layers");
  await page.locator(".mat-room").focus();
  await page.keyboard.press("ArrowRight");
  await expect(message(page, "This part is locked")).toBeVisible();
  await page.keyboard.press("Delete");
  await expect(card(page)).toContainText("marlow.example");
  await page.locator(".k-toasts").getByRole("button", { name: "Unlock" }).first().click();
  await page.locator(".mat-room").focus();
  await page.keyboard.press("Delete");
  await expect(words(page, "marlow.example").filter({ hasNotText: "@" })).toHaveCount(0);
});

test("words are written on the card itself, and the other side follows", async ({ page }) => {
  await openDesk(page);
  const name = await middle(words(page, "Ida Marlow"));
  await page.mouse.dblclick(name.x, name.y);
  const writer = page.locator(".mat-writer");
  await expect(writer).toBeFocused();
  // The letters do not jump when somebody begins to write.
  const field = (await writer.boundingBox())!;
  expect(Math.abs(field.y + field.height / 2 - name.y)).toBeLessThan(6);
  await page.keyboard.type("Wilhelmina Ferreira-Oyelaran");
  await shoot(page, "desk-writing");
  await page.keyboard.press("Enter");
  await expect(card(page)).toContainText("Wilhelmina Ferreira-Oyelaran");
  await expect(panel(page).getByLabel("Full name", { exact: true })).toHaveValue("Wilhelmina Ferreira-Oyelaran");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(card(page)).toContainText("WF");
  await settle(page, 200);
  await shoot(page, "desk-back");

  // A text of its own: the letters go in at once, and an empty one leaves nothing behind.
  await rail(page, "Add").click();
  await settle(page, 150);
  await shoot(page, "desk-add");
  const before = await page.locator(".mat-card text").count();
  await panel(page).getByRole("button", { name: "Heading" }).click();
  await expect(writer).toBeFocused();
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Escape");
  await expect(page.locator(".mat-card text")).toHaveCount(before);
  await panel(page).getByRole("button", { name: "Body text" }).click();
  await page.keyboard.type("Closed on Mondays");
  await page.keyboard.press("Escape");
  await expect(card(page)).toContainText("Closed on Mondays");
});

test("another template keeps the details, and nothing is lost", async ({ page }) => {
  await openDesk(page);
  await panel(page).getByLabel("Full name", { exact: true }).fill("Nora Field");
  await rail(page, "Templates").click();
  // Twelve templates, and an empty card.
  await expect(panel(page).getByRole("listitem")).toHaveCount(13);
  await settle(page, 200);
  await shoot(page, "desk-templates");
  await panel(page).getByRole("button", { name: "Classic" }).click();
  await expect(card(page)).toContainText("Nora Field");
  await expect(panel(page).getByRole("button", { name: "Classic" })).toHaveAttribute("aria-pressed", "true");
  await expect(message(page, "New artwork: Classic")).toBeVisible();
  await page.locator(".k-toasts").getByRole("button", { name: "Undo" }).first().click();
  await expect(panel(page).getByRole("button", { name: "Engraved" })).toHaveAttribute("aria-pressed", "true");

  // An address with a template opens a card of its own and leaves the other one alone.
  await expect(state(page)).toHaveText("Saved in this browser");
  await openDesk(page, "/editor/?template=bold");
  await expect(card(page)).toContainText("JONAS VALE");
  expect(new URL(page.url()).search).toBe("");
  await expect(state(page)).toHaveText("Saved once you change it");
  expect((await stored(page)).map(({ details }) => details.name)).toEqual(["Nora Field"]);
});

test("the print check finds mistakes, shows them and puts them right", async ({ page }) => {
  await openDesk(page);
  await expect(bar(page, "Print check")).toHaveAccessibleName(/Nothing to look at/);
  const mail = await middle(words(page, "ida@marlow.example"));
  await page.mouse.click(mail.x, mail.y);
  await field(page, "Size").fill("3");
  await expect(bar(page, "Print check")).toHaveAccessibleName(/1 thing to look at/);
  const site = await middle(words(page, "marlow.example").filter({ hasNotText: "@" }));
  await page.mouse.click(site.x, site.y);
  await field(page, "From the top").fill("49");
  await expect(bar(page, "Print check")).toHaveAccessibleName(/[23] things to look at/);
  await page.keyboard.press("Escape");
  await bar(page, "Print check").click();
  const list = props(page).getByRole("listitem");
  await expect(list.filter({ hasText: "3 pt" })).toBeVisible();
  await settle(page, 200);
  await shoot(page, "desk-check");
  // The finding leads to its part.
  await list.filter({ hasText: "3 pt" }).getByRole("button").first().click();
  await expect(page.locator(".mat-chosen")).toHaveCount(1);
  await props(page).getByRole("button", { name: /^Fix (them all|\d of them)$/ }).click();
  await expect(props(page).getByText("Nothing a printer would ask about.")).toBeVisible();
  await expect(bar(page, "Print check")).toHaveAccessibleName(/Nothing to look at/);
  await bar(page, "Undo").click();
  await expect(bar(page, "Print check")).toHaveAccessibleName(/things to look at/);
});

test("a team gets a card for each person, in one PDF, on sheets or in a ZIP", async ({ page }) => {
  await openDesk(page);
  await rail(page, "Team").click();
  await panel(page).getByRole("button", { name: "Try it with five made-up people" }).click();
  await expect(page.locator(".mat-person")).toContainText("Mira Okafor");
  await page.getByRole("button", { name: "Next person" }).click();
  await expect(card(page)).toContainText("Anselm Brandt");
  await expect(panel(page).getByText("The print check has nothing to say about any of them.")).toBeVisible();
  await settle(page, 200);
  await shoot(page, "desk-team");
  // A list from a spreadsheet takes its place, and says what it made of it.
  await panel(page).getByRole("button", { name: "Use another list" }).click();
  await panel(page).getByLabel("Paste rows from a spreadsheet").fill("Name\tPosition\tE-mail\tShoe size\nLena Vogt\tEditor\tlena@press.example\t38\nTariq Aziz\tProofreader\ttariq@press.example\t44\nLena Vogt\tPublisher\tlv@press.example\t40\n");
  await expect(panel(page).getByRole("status").last()).toContainText("3 people");
  await expect(panel(page).getByRole("status").last()).toContainText("Shoe size");
  await panel(page).getByRole("button", { name: "Make 3 cards" }).click();
  await expect(card(page)).toContainText("Lena Vogt");

  await panel(page).getByRole("button", { name: "Export 3 cards" }).click();
  const dialog = windowOf(page, "Export your card");
  await expect(dialog.getByRole("radio", { name: "All 3 on the list" })).toBeChecked();
  await settle(page, 400);
  await shoot(page, "export-team");
  const one = await readPdf((await downloaded(page, () => dialog.getByRole("button", { name: "Download PDF" }).click())).bytes);
  expect(one.pages).toHaveLength(12);
  for (const who of ["Lena Vogt", "Tariq Aziz"]) expect(one.words.some((page) => page.includes(who)), who).toBe(true);

  await choice(dialog, "One for each person").check();
  const file = await downloaded(page, () => dialog.getByRole("button", { name: "Download ZIP" }).click());
  expect(file.name).toMatch(/\.zip$/);
  const inside = readZip(file.bytes);
  // Two people of the same name get two files.
  expect(inside.map(({ name }) => name)).toEqual(["lena-vogt.pdf", "tariq-aziz.pdf", "lena-vogt-2.pdf"]);
  expect((await readPdf(inside[1].bytes)).words[0]).toContain("Tariq Aziz");

  await choice(dialog, /^Print sheet/).check();
  await settle(page, 200);
  await shoot(page, "export-sheet-team");
  const sheet = await readPdf((await downloaded(page, () => dialog.getByRole("button", { name: "Download print sheet" }).click())).bytes);
  expect(sheet.pages).toHaveLength(2);
  expect(sheet.pages[0].getSize().width).toBeCloseTo(595.28, 0);
  await choice(dialog, /^Contact file/).check();
  const contacts = readZip((await downloaded(page, () => dialog.getByRole("button", { name: "Download ZIP" }).click())).bytes);
  expect(contacts[1].bytes.toString()).toContain("EMAIL;TYPE=INTERNET,WORK:tariq@press.example");
});

test("a large photo does not cost the last letters before a reload", async ({ page }) => {
  await openDesk(page);
  // Far more than the small copy of a closing page can hold.
  await dropped(page, [png(900, 600, () => [Math.random() * 255, Math.random() * 255, Math.random() * 255, 255], "noise.png")]);
  await expect(page.locator(".mat-card image")).toHaveCount(1);
  await panel(page).getByLabel("Full name", { exact: true }).fill("Nora Field");
  await page.reload();
  await expect(card(page)).toContainText("Nora Field");
  await expect(page.locator(".mat-card image")).toHaveCount(1);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("cardcraft.mat.last.")))).toEqual([]);
});

test("a storage that is too slow for a closing page does not cost the last words", async ({ page }) => {
  // On the first visit nothing arrives in the storage, and nobody says so.
  await page.addInitScript(() => {
    if (sessionStorage.getItem("been here")) return;
    sessionStorage.setItem("been here", "yes");
    IDBObjectStore.prototype.put = () => ({}) as IDBRequest<IDBValidKey>;
    const own = Object.getOwnPropertyDescriptor(IDBTransaction.prototype, "oncomplete")!;
    Object.defineProperty(IDBTransaction.prototype, "oncomplete", {
      ...own,
      set(this: IDBTransaction, hear: unknown) {
        if (this.mode === "readonly") own.set!.call(this, hear);
      },
    });
  });
  await openDesk(page);
  await panel(page).getByLabel("Full name", { exact: true }).fill("Nora Field");
  // The pause after a change is over, so the card is on its way, and the desk waits for an answer.
  await settle(page, 1_200);
  await expect(state(page)).toHaveText("Saving…");
  await page.reload();
  await expect(card(page)).toContainText("Nora Field");
  await expect(state(page)).toHaveText("Saved in this browser");
});

test("pictures come from anywhere, and the wrong files are named", async ({ page }) => {
  await openDesk(page);
  await dropped(page, [png(120, 90, undefined, "stamp.png")]);
  await expect(message(page, "1 picture is on the card")).toBeVisible();
  await expect(page.locator(".mat-card image")).toHaveCount(1);
  await field(page, "Width").fill("30");
  await expect(props(page).locator(".props-findings")).toContainText("DPI");
  await settle(page, 200);
  await shoot(page, "desk-picture");
  await page.keyboard.press("Escape");
  await dropped(page, [{ name: "song.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("ID3") }]);
  await expect(page.locator(".k-toasts")).toContainText("song.mp3");
  await expect(page.locator(".mat-card image")).toHaveCount(1);
  // A picture without a picture in it.
  await dropped(page, [{ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("not a picture") }]);
  await expect(page.locator(".k-toasts")).toContainText("broken.png");
  await expect(page.locator(".mat-card image")).toHaveCount(1);

  // The ground of a side takes one as well.
  await page.locator(".mat-room").focus();
  await page.keyboard.press("Escape");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), choice(props(page), "Image").click()]);
  await chooser.setFiles(png(600, 400));
  await expect(page.locator(".mat-card image")).toHaveCount(2);

  await bar(page, "Export").click();
  const dialog = windowOf(page, "Export your card");
  await choice(dialog, /^Pictures/).check();
  await choice(dialog, "Front").check();
  await settle(page, 300);
  await shoot(page, "export-png");
  const { name, bytes } = await downloaded(page, () => dialog.getByRole("button", { name: "Download PNG" }).click());
  expect(name).toMatch(/-front-300dpi\.png$/);
  expect(readPng(bytes)).toEqual({ width: 1121, height: 671, dpi: 300 });
});

test("paper, size and ground belong to the whole card", async ({ page }) => {
  await openDesk(page);
  await props(page).getByRole("button", { name: "Kraft" }).click();
  await expect(message(page, "New paper: Kraft")).toBeVisible();
  await expect(bar(page, "Print check")).toHaveAccessibleName(/Nothing to look at/);
  await settle(page, 200);
  await shoot(page, "desk-kraft");
  await props(page).getByLabel("Card size").selectOption("eu");
  await expect(page.locator(".props-size")).toHaveText("85 × 55 mm");
  await choice(props(page), "Vertical").click();
  await expect(page.locator(".props-size")).toHaveText("55 × 85 mm");
  await settle(page, 200);
  await shoot(page, "desk-upright");
  await choice(props(page), "Horizontal").click();
  await props(page).getByLabel("Card size").selectOption("custom");
  // Typed key by key: on the way to 100 there is a 1 and a 10, which are no sizes.
  const width = props(page).getByRole("textbox", { name: "Width", exact: true });
  await width.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("100");
  await page.keyboard.press("Enter");
  await expect(page.locator(".props-size")).toHaveText("100 × 55 mm");
  await choice(props(page), "Inches").check();
  await expect(page.locator(".props-size")).toHaveText("3.937 × 2.165 in");
  await choice(props(page), "Gradient").check();
  await expect(page.locator(".mat-card linearGradient")).toHaveCount(1);
  await settle(page, 200);
  await shoot(page, "desk-gradient");
});

test("the preview shows thickness, edge and foil, and the PDF brings a page for it", async ({ page }) => {
  await openDesk(page);
  await page.getByRole("button", { name: "3D preview" }).click();
  const dialog = windowOf(page, "3D preview");
  // However the card is turned, none of its corners leaves the mat.
  const whole = async () => {
    await settle(page, 600);
    const [room, box] = await dialog.locator(".preview-stage").evaluate((stage) => [stage, stage.querySelector(".preview-card")!].map((el) => el.getBoundingClientRect().toJSON()));
    expect(box.top).toBeGreaterThan(room.top);
    expect(box.bottom).toBeLessThan(room.bottom);
    expect(box.height).toBeGreaterThan(room.height / 2);
  };
  await whole();
  await shoot(page, "preview-front");
  await dialog.getByRole("group", { name: "The card in space" }).focus();
  for (const way of ["ArrowUp", "ArrowUp", "ArrowUp", "ArrowLeft", "ArrowLeft", "ArrowLeft"]) await page.keyboard.press(way);
  await whole();
  await choice(dialog, "Edge").check();
  await dialog.getByRole("textbox", { name: "Paper thickness" }).fill("1.8");
  await expect(dialog.getByText("Several sheets glued together")).toBeVisible();
  await dialog.getByRole("textbox", { name: "Colour of the edge" }).fill("#c79a3b");
  await whole();
  await shoot(page, "preview-edge");
  await choice(dialog, "Raised varnish").check();
  await dialog.getByRole("checkbox", { name: "Ida Marlow" }).check();
  await dialog.getByRole("button", { name: "Done" }).click();
  await bar(page, "Export").click();
  const out = windowOf(page, "Export your card");
  await expect(out.getByText("Varnish on the front")).toBeVisible();
  const { words: found, pages } = await readPdf((await downloaded(page, () => out.getByRole("button", { name: "Download PDF" }).click())).bytes);
  expect(pages).toHaveLength(4);
  expect(found[2]).toEqual(["Ida Marlow"]);
});

test("cards are made, doubled, deleted and brought back", async ({ page }) => {
  await openDesk(page);
  await panel(page).getByLabel("Full name", { exact: true }).fill("First Person");
  await page.getByLabel("Card name").fill("The first one");
  await expect(state(page)).toHaveText("Saved in this browser");
  await bar(page, "My cards").click();
  const cards = windowOf(page, "My cards");
  await cards.getByRole("button", { name: "New card" }).click();
  await expect(message(page, "New card created")).toBeVisible();
  await expect(card(page)).toContainText("Ida Marlow");
  await page.locator(".k-toasts").getByRole("button", { name: "Back to the last card" }).first().click();
  await expect(card(page)).toContainText("First Person");

  await bar(page, "My cards").click();
  // Some people click everything twice. That makes one copy, and deletes one card.
  await cards.getByRole("button", { name: "Duplicate The first one" }).dblclick();
  await expect(page.getByLabel("Card name")).toHaveValue("The first one copy");
  await expect.poll(async () => (await stored(page)).length).toBe(2);
  await bar(page, "My cards").click();
  await expect(cards.getByRole("listitem")).toHaveCount(2);
  await cards.getByRole("button", { name: "Delete The first one copy" }).dblclick();
  await expect(cards.getByRole("listitem")).toHaveCount(1);
  expect(await stored(page)).toHaveLength(1);
  await page.locator(".k-toasts").getByRole("button", { name: "Undo" }).first().click();
  await expect(cards.getByRole("listitem")).toHaveCount(2);

  const { bytes, name } = await downloaded(page, () => cards.getByRole("button", { name: "Save all as one file" }).click());
  expect(name).toMatch(/\.cardcraft\.json$/);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), cards.getByRole("button", { name: "Open a card file" }).click()]);
  await chooser.setFiles({ name, mimeType: "application/json", buffer: bytes });
  await expect(page.locator(".k-toasts")).toContainText("2 cards opened");
  expect(await stored(page)).toHaveLength(2);
});

test("the same card in two tabs is one card", async ({ context, page }) => {
  await openDesk(page);
  await panel(page).getByLabel("Full name", { exact: true }).fill("Nora Field");
  await expect(state(page)).toHaveText("Saved in this browser");
  const other = await context.newPage();
  await openDesk(other);
  await expect(card(other)).toContainText("Nora Field");
  await panel(other).getByLabel("Job title", { exact: true }).fill("Surveyor");
  await expect(card(page)).toContainText("Surveyor");
  await panel(page).getByLabel("Company or studio", { exact: true }).fill("Field Notes");
  await expect(panel(other).getByLabel("Company or studio", { exact: true })).toHaveValue("Field Notes");
  await expect(card(other)).toContainText("Surveyor");
  expect(await stored(page)).toHaveLength(1);
});

test("a browser that stores nothing is not called a safe place", async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException("Not here", "SecurityError");
    };
  });
  await openDesk(page);
  await panel(page).getByLabel("Full name", { exact: true }).fill("Nora Field");
  await expect(state(page)).toHaveText("Not saved in this browser");
  await expect(message(page, "This browser does not keep the card")).toBeVisible();
  await bar(page, "My cards").click();
  await expect(windowOf(page, "My cards").getByRole("status")).toContainText("does not store anything here");
});

test("contact files fill in the details, or become a list of people", async ({ page }) => {
  const contact = (name: string, ...lines: string[]) => ({ name: `${name}.vcf`, mimeType: "text/vcard", buffer: Buffer.from(["BEGIN:VCARD", "VERSION:3.0", `FN:${name}`, ...lines, "END:VCARD", ""].join("\r\n")) });
  await openDesk(page);
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), panel(page).getByRole("button", { name: "Fill in from a contact file" }).click()]);
  await chooser.setFiles(contact("Nora Field", "TITLE:Surveyor", "TEL;TYPE=HOME:+44 20 7946 0001", "TEL;TYPE=WORK:+44 20 7946 0155", "NOTE:Private"));
  await expect(message(page, "Your details are filled in")).toBeVisible();
  for (const text of ["Nora Field", "Surveyor", "+44 20 7946 0155"]) await expect(card(page)).toContainText(text);
  await page.locator(".k-toasts").getByRole("button", { name: "Undo" }).first().click();
  await expect(card(page)).toContainText("Ida Marlow");

  await dropped(page, [contact("Lena Vogt", "TITLE:Editor"), contact("Tariq Aziz", "ORG:Night Press;Proofs")]);
  await expect(panel(page).getByRole("heading", { name: "2 people, one design" })).toBeVisible();
  await expect(card(page)).toContainText("Lena Vogt");
  await dropped(page, [{ name: "empty.vcf", mimeType: "text/vcard", buffer: Buffer.from("BEGIN:VCARD\r\nEND:VCARD\r\n") }]);
  await expect(message(page, "There is no contact in that file")).toBeVisible();
  await expect(panel(page).getByRole("heading", { name: "2 people, one design" })).toBeVisible();
});

test("an empty card is filled one detail at a time", async ({ page }) => {
  await openDesk(page);
  await rail(page, "Templates").click();
  await panel(page).getByRole("button", { name: "Empty card" }).click();
  await expect(page.locator(".mat-card text")).toHaveCount(0);
  await panel(page).getByRole("button", { name: "Add Full name to the front" }).click();
  await panel(page).getByRole("button", { name: "Add Phone to the front" }).click();
  await expect(page.locator(".mat-card text")).toHaveCount(2);
  // The second one covers nothing of the first.
  await expect(bar(page, "Print check")).toHaveAccessibleName(/Nothing to look at/);
  await settle(page, 200);
  await shoot(page, "desk-empty");
  for (let i = 0; i < 3; i += 1) await bar(page, "Undo").click();
  await expect(card(page)).toContainText("Bookbinder");
});

test("a double click on the button makes one file", async ({ page }) => {
  await openDesk(page);
  await bar(page, "Export").click();
  const files: string[] = [];
  page.on("download", (file) => files.push(file.suggestedFilename()));
  await windowOf(page, "Export your card").getByRole("button", { name: "Download PDF" }).dblclick();
  await expect.poll(() => files.length).toBe(1);
  await page.waitForTimeout(1500);
  expect(files).toHaveLength(1);
});

test("a very long name and two hundred people fit", async ({ page }) => {
  test.slow();
  await openDesk(page);
  const long = "Maximiliane-Alexandra von und zu Hohenstein-Wittelsbach-Langenfeld";
  await panel(page).getByLabel("Full name", { exact: true }).fill(long);
  await expect(card(page)).toContainText(long);
  await settle(page, 400);
  await shoot(page, "desk-long-name");
  expect(await overflow(page)).toEqual([]);

  await rail(page, "Team").click();
  const rows = Array.from({ length: 200 }, (_, i) => `Person Number ${i + 1}\tRole ${i % 7}\tperson${i + 1}@press.example`);
  await panel(page).getByLabel("Paste rows from a spreadsheet").fill(["Name\tTitle\tEmail", ...rows].join("\n"));
  await panel(page).getByRole("button", { name: "Make 200 cards" }).click();
  await expect(panel(page).getByRole("heading", { name: "200 people, one design" })).toBeVisible();
  await expect(panel(page).getByText("The print check has nothing to say about any of them.")).toBeVisible({ timeout: 20_000 });
  await panel(page).getByLabel("Find a person").fill("number 187");
  await expect(panel(page).getByRole("listitem")).toHaveCount(1);
  await panel(page).getByRole("button", { name: "Export 200 cards" }).click();
  const dialog = windowOf(page, "Export your card");
  await choice(dialog, /^Print sheet/).check();
  const sheets = await readPdf((await downloaded(page, () => dialog.getByRole("button", { name: "Download print sheet" }).click())).bytes);
  // Ten on a sheet, and the backs behind them.
  expect(sheets.pages).toHaveLength(40);
  expect(sheets.words[0]).toContain("Person Number 1");
  expect(sheets.words[38].filter((word) => word.startsWith("Person Number"))).toEqual(Array.from({ length: 10 }, (_, i) => `Person Number ${191 + i}`));
});

test("small phones have room for long languages", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lang of ["de", "uk", "ar"]) {
    await openDesk(page, `/editor/?lang=${lang}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
    // The name of the app does not run into the buttons beside it.
    expect(await page.locator(".brand").evaluate((brand) => brand.scrollWidth - brand.clientWidth), lang).toBeLessThanOrEqual(0);
    const tabs = page.locator(".rail button:visible");
    const count = await tabs.count();
    expect(count).toBe(6);
    for (let i = count - 1; i >= 0; i -= 1) {
      await tabs.nth(i).click();
      await settle(page, 80);
      expect(await overflow(page), `${lang}, tab ${i}`).toEqual([]);
      expect(await torn(page, ".top, .bar, .rail, .mat-foot, .desk-side button, .desk-side legend"), `${lang}, tab ${i}`).toEqual([]);
    }
    await shoot(page, `desk-320-${lang}`);
    await page.locator(".bar-export").click();
    await settle(page, 300);
    expect(await overflow(page), `${lang}, export`).toEqual([]);
    expect(await torn(page, ".export button, .export label"), `${lang}, export`).toEqual([]);
    await expect(page.locator(".export .btn")).toBeInViewport({ ratio: 0.99 });
    await stacked(page);
    await shoot(page, `export-320-${lang}`);
    await page.keyboard.press("Escape");
  }
});

test("nothing lies over the buttons of a panel", async ({ page }) => {
  await openDesk(page);
  for (const name of ["Details", "Templates", "Add", "Layers", "Team"]) {
    await rail(page, name).click();
    await settle(page, 120);
    expect(await covered(page), name).toEqual([]);
  }
});

test("the desk stays usable in the dark and with long words", async ({ page }) => {
  const problems = watch(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await openDesk(page);
  await rail(page, "Add").click();
  const name = await middle(words(page, "Ida Marlow"));
  await page.mouse.click(name.x, name.y);
  await settle(page, 200);
  await shoot(page, "dark-text");
  await bar(page, "Export").click();
  await settle(page, 400);
  await shoot(page, "dark-export");
  await page.keyboard.press("Escape");
  for (const width of [1181, 1024, 821, 360]) {
    await page.setViewportSize({ width, height: 760 });
    await settle(page, 200);
    expect(await overflow(page), String(width)).toEqual([]);
    await shoot(page, `desk-${width}`);
  }
  expect(problems).toEqual([]);
});
