// What comes back from the printer: the files against the card on the screen, and the steps that lead to them.
import { expect, test, type Page } from "@playwright/test";
import { readPdf as takeApart } from "../src/lib/card/testing/read-pdf";
import { readContact, readQrIn } from "../src/lib/card/testing/read-qr";
import { bar, card, choice, dotsOf, downloaded, dropped, finger, message, middle, number, openDesk, panel, props, rail, state, stored, windowOf, words } from "./bench";
import { png } from "./samples";
import { overflow, settle, shoot, sizes, watch } from "./site";

const field = (page: Page, label: string) => props(page).getByRole("textbox", { name: label, exact: true });
/** The file of the card on the mat. */
async function printed(page: Page) {
  await bar(page, "Export").click();
  const dialog = windowOf(page, "Export your card");
  const { bytes } = await downloaded(page, () => dialog.getByRole("button", { name: "Download PDF" }).click());
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  return { size: bytes.length, pages: await takeApart(bytes) };
}
/** All letters, whatever the order of the lines. */
const letters = (texts: readonly string[]) => [...texts.join("").replace(/\s/g, "")].sort().join("");
const shown = (page: Page) => page.locator(".mat-card text").allTextContents();
/** The card as it is drawn, without the lines of the desk around it. Styles that came with the page have fewer spaces. */
const drawn = (page: Page) => page.locator(".mat-card > svg").evaluate((svg) => `${svg.getAttribute("viewBox")} ${svg.querySelector(":scope > g")!.innerHTML.replace(/;"/g, '"').replace(/([:;]) /g, "$1")}`);

test("every typeface leaves with the card, and a photo keeps its dots", async ({ page }) => {
  // The files of the first two end with letters that have no shape. That once stopped the whole export.
  for (const template of ["bold", "dark", "photo"]) {
    await openDesk(page, `/editor/?template=${template}`);
    const front = letters(await shown(page));
    const { pages } = await printed(page);
    expect(letters(pages[0].words.map(({ text }) => text)), template).toBe(front);
    expect(Object.values(pages[0].trim).map(Math.round), template).toEqual([252, 144]);
    for (const [i, one] of pages.entries()) {
      expect(one.loose, `${template}, page ${i}`).toEqual([]);
      for (const { width, w } of one.pictures) expect(width / (w / 72), `${template}, page ${i}`).toBeGreaterThanOrEqual(300);
    }
    // A strip on the front and the whole back.
    if (template === "photo") expect(pages.map(({ pictures }) => pictures.length)).toEqual([1, 1]);
  }
});

test("a phone reads from the printed code what stands on the card", async ({ page }) => {
  await openDesk(page);
  const written = { "Full name": "Zoë “Zo” O’Neill-Łukasz", "Company or studio": "Smith, Wesson; Söhne \\ Co", Phone: "+49 (0)30 901820", Email: "zoë@bücher.example", Address: "12 Rue de l’Église, 75000 Paris" };
  for (const [label, text] of Object.entries(written)) await panel(page).getByLabel(label, { exact: true }).fill(text);
  await expect(state(page)).toHaveText("Saved in this browser");
  await bar(page, "Export").click();
  const dialog = windowOf(page, "Export your card");
  await choice(dialog, /^Pictures/).check();
  await choice(dialog, "Back").check();
  await choice(dialog, "600 DPI").check();
  const { bytes } = await downloaded(page, () => dialog.getByRole("button", { name: "Download PNG" }).click());
  const [design] = await stored(page);
  const code = design.back.elements.find(({ type }) => type === "qr")!;
  const { at, width } = dotsOf(bytes);
  const scale = width / (design.width + design.bleed * 2);
  const { text } = readQrIn({ x: (code.x + design.bleed) * scale, y: (code.y + design.bleed) * scale, w: code.w * scale }, (x, y) => at(Math.round(x), Math.round(y))[1] < 128);
  const contact = readContact(text);
  expect(contact.FN).toEqual([written["Full name"]]);
  expect(contact.ORG).toEqual([written["Company or studio"]]);
  expect(contact.EMAIL).toEqual([written.Email]);
  expect(contact.TEL).toEqual([written.Phone]);
  expect(contact.ADR.join("")).toBe(written.Address);
});

test("letters that a typeface does not have come from another one, on the screen and in print", async ({ page }) => {
  await openDesk(page, "/editor/?template=bold");
  const name = panel(page).getByLabel("Full name", { exact: true });
  for (const who of ["Nguyễn Thị Ánh Tuyết", "Ольга Пономаренко", "Ελένη Παπαδοπούλου"]) {
    await name.fill(who);
    // This template sets the name in capitals.
    await expect(card(page)).toContainText(new RegExp(who.slice(-3), "iu"));
    const { pages } = await printed(page);
    expect(letters(pages[0].words.map(({ text }) => text)), who).toBe(letters(await shown(page)));
    expect(pages[0].pictures, who).toEqual([]);
  }
  await bar(page, "Print check").click();
  await expect(props(page).getByRole("listitem").filter({ hasText: "because Space Grotesk does not have all of its letters" }).first()).toBeVisible();
  await settle(page, 200);
  await shoot(page, "desk-letters");

  // None of the typefaces has these. The device draws them, and they are printed as shapes in the ink of the text.
  await name.fill("田中 太郎");
  await expect(props(page).getByRole("listitem").filter({ hasText: "This device draws them" }).first()).toBeVisible();
  const { pages } = await printed(page);
  const [shape] = pages[0].pictures;
  expect(shape.stencil).toBe(true);
  expect(shape.width / (shape.w / 72)).toBeGreaterThan(1000);
  expect(shape.inked).toBeGreaterThan(0.01);
  expect(letters(pages[0].words.map(({ text }) => text)) + letters(["田中太郎"])).toHaveLength(letters(await shown(page)).length);
});

test("a photo of more than 30 MB is stored small, and printed sharp", async ({ page }) => {
  test.slow();
  await openDesk(page);
  const size = await page.evaluate(async () => {
    const part = new ImageData(800, 800);
    for (let at = 0; at < part.data.length; at += 65_536) crypto.getRandomValues(part.data.subarray(at, at + 65_536));
    for (let at = 3; at < part.data.length; at += 4) part.data[at] = 255;
    const tile = new OffscreenCanvas(800, 800);
    tile.getContext("2d")!.putImageData(part, 0, 0);
    const photo = new OffscreenCanvas(5600, 3400);
    const pen = photo.getContext("2d")!;
    for (let x = 0; x < 5600; x += 800) for (let y = 0; y < 3400; y += 800) pen.drawImage(tile, x, y);
    const file = new File([await photo.convertToBlob({ type: "image/jpeg", quality: 1 })], "mountains.jpg", { type: "image/jpeg" });
    const transfer = new DataTransfer();
    transfer.items.add(file);
    for (const type of ["dragenter", "dragover", "drop"]) document.body.dispatchEvent(new DragEvent(type, { dataTransfer: transfer, bubbles: true, cancelable: true }));
    return file.size;
  });
  expect(size).toBeGreaterThan(30_000_000);
  await expect(message(page, "1 picture is on the card")).toBeVisible({ timeout: 40_000 });
  await expect(state(page)).toHaveText("Saved in this browser");
  const [design] = await stored(page);
  const photo = design.front.elements.find(({ type }) => type === "image");
  if (photo?.type !== "image") throw new Error("There is no photo on the card.");
  expect([photo.naturalWidth, photo.naturalHeight]).toEqual([2400, 1457]);
  expect(photo.src.length).toBeLessThan(12_000_000);
  // The name can be written on at once, and all of it is there after a reload.
  await panel(page).getByLabel("Full name", { exact: true }).fill("Nora Field");
  await page.reload();
  await expect(card(page)).toContainText("Nora Field");
  await expect(page.locator(".mat-card image")).toHaveCount(1);
  const { pages, size: weight } = await printed(page);
  const [picture] = pages[0].pictures;
  expect(picture.width / (picture.w / 72)).toBeGreaterThan(300);
  expect(weight).toBeLessThan(12_000_000);
});

test("every step is taken back by one Undo, and nothing else goes with it", async ({ page }) => {
  test.slow();
  await openDesk(page);
  const choose = async (text: string) => {
    const at = await middle(words(page, text));
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.mouse.click(at.x, at.y);
    await expect(props(page).getByLabel("Name of this layer")).toBeVisible();
  };
  const nothing = async () => {
    await page.locator(".mat-room").focus();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  };
  const steps: Record<string, () => Promise<unknown>> = {
    "a detail": () => panel(page).getByLabel("Full name", { exact: true }).fill("Nora Field"),
    "a paper": async () => (await nothing(), props(page).getByRole("button", { name: "Kraft" }).click()),
    "a size": async () => (await nothing(), props(page).getByLabel("Card size").selectOption("eu")),
    "an upright card": async () => (await nothing(), choice(props(page), "Vertical").click()),
    "a gradient": async () => (await nothing(), choice(props(page), "Gradient").check()),
    "a step to the right": async () => (await choose("Bookbinder"), page.keyboard.press("ArrowRight")),
    "a size of letters": async () => (await choose("Bookbinder"), field(page, "Size").fill("12")),
    "a part less": async () => (await choose("Bookbinder"), page.keyboard.press("Delete")),
    "a part twice": async () => (await choose("Bookbinder"), page.keyboard.press("ControlOrMeta+d")),
    "a hidden part": async () => (await choose("Bookbinder"), props(page).getByRole("button", { name: "Hide", exact: true }).click()),
    "a turned part": async () => (await choose("Bookbinder"), field(page, "Rotation").fill("12")),
    "words on the card": async () => {
      await choose("Bookbinder");
      await page.keyboard.press("Enter");
      await expect(page.locator(".mat-writer")).toBeFocused();
      await page.keyboard.type("Surveyor");
      await page.keyboard.press("Enter");
    },
    "a new part": async () => (await rail(page, "Add").click(), panel(page).getByRole("button", { name: "Rectangle" }).click()),
    "a picture": () => dropped(page, [png(900, 600)]),
    "a list": async () => (await rail(page, "Team").click(), panel(page).getByRole("button", { name: "Try it with five made-up people" }).click()),
    "a template": async () => (await rail(page, "Templates").click(), panel(page).getByRole("button", { name: "Classic" }).click()),
  };
  for (const [name, step] of Object.entries(steps)) {
    const before = await drawn(page);
    await step();
    await expect.poll(() => drawn(page), name).not.toBe(before);
    await settle(page, 120);
    const after = await drawn(page);
    await bar(page, "Undo").click();
    await expect.poll(() => drawn(page), `${name}, taken back`).toBe(before);
    await expect(bar(page, "Undo"), name).toBeDisabled();
    await bar(page, "Redo").click();
    await expect.poll(() => drawn(page), `${name}, once more`).toBe(after);
    await bar(page, "Undo").click();
    await expect.poll(() => drawn(page), name).toBe(before);
  }
});

test("somebody says what the columns of a list hold", async ({ page }) => {
  await openDesk(page);
  await rail(page, "Team").click();
  const paste = panel(page).getByLabel("Paste rows from a spreadsheet");
  await paste.fill('Post;Who;Room;Reach\n"Paper; ink";"Okafor, Mira";12;mira@fieldnote.example\nApprentice;Sol Reyes;14;sol@fieldnote.example\n');
  const said = panel(page).getByRole("status").last();
  await expect(said).toContainText("2 people");
  await expect(said).toContainText("Not used: Room.");
  await settle(page, 200);
  await shoot(page, "desk-columns");
  expect(await overflow(page)).toEqual([]);
  // Nobody can know which of the two is the name. A look at the columns puts it right.
  await expect(panel(page).getByLabel("What stands in “Post”")).toHaveValue("name");
  await expect(panel(page).getByLabel("What stands in “Reach”")).toHaveValue("email");
  await panel(page).getByLabel("What stands in “Who”").selectOption("name");
  await panel(page).getByLabel("What stands in “Post”").selectOption("title");
  await expect(said).toContainText("2 people with Name, Job title and Email.");
  await panel(page).getByRole("button", { name: "Make 2 cards" }).click();
  for (const text of ["Okafor, Mira", "Paper; ink", "mira@fieldnote.example"]) await expect(card(page)).toContainText(text);
  await page.getByRole("button", { name: "Next person" }).click();
  for (const text of ["Sol Reyes", "Apprentice", "sol@fieldnote.example"]) await expect(card(page)).toContainText(text);
  // The whole list goes back in one step.
  await bar(page, "Undo").click();
  await expect(card(page)).toContainText("Ida Marlow");
});

test.describe("on a phone", () => {
  test.use({ viewport: sizes.phone, hasTouch: true, isMobile: true });

  test("a finger moves, widens and turns a part, and the page stays where it is", async ({ page }) => {
    const problems = watch(page);
    await openDesk(page);
    const still = () => page.evaluate(() => [scrollX, scrollY, visualViewport!.scale, visualViewport!.offsetTop, ...[...document.querySelectorAll(".desk-side")].map((side) => side.scrollTop)]);
    const before = await still();
    const name = await middle(words(page, "Ida Marlow"));
    await page.touchscreen.tap(name.x, name.y);
    await expect(props(page).getByLabel("Name of this layer")).toHaveValue("Name");
    const values = async () => ({ left: await number(field(page, "From the left")), top: await number(field(page, "From the top")), width: await number(field(page, "Width")), turn: await number(field(page, "Rotation")) });
    const first = await values();
    await finger(page, name, { x: name.x + 40, y: name.y + 60 });
    const moved = await values();
    expect(moved.left).toBeGreaterThan(first.left + 3);
    expect(moved.top).toBeGreaterThan(first.top + 5);
    const edge = await middle(page.locator('[data-handle="w"] .mat-handle'));
    await finger(page, edge, { x: edge.x + 50, y: edge.y });
    expect((await values()).width).toBeLessThan(moved.width - 5);
    const turn = await middle(page.locator('[data-handle="turn"] circle').last());
    await finger(page, turn, { x: turn.x + 60, y: turn.y + 30 });
    expect(Math.abs((await values()).turn)).toBeGreaterThan(5);
    expect(await still()).toEqual(before);
    for (let i = 0; i < 3; i += 1) await bar(page, "Undo").tap();
    expect(await values()).toEqual(first);
    // The parts can be put into another order as well.
    await rail(page, "Layers").tap();
    const names = () => panel(page).locator(".layers li .layer-name").allTextContents();
    const order = await names();
    const [grip, below] = [await middle(panel(page).locator(".layer-grip").nth(0)), await middle(panel(page).locator(".layer-grip").nth(2))];
    await finger(page, grip, { x: grip.x, y: below.y + 8 });
    await expect.poll(names).toEqual([order[1], order[2], order[0], ...order.slice(3)]);
    expect(problems).toEqual([]);
  });
});
