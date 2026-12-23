// The way through the app: a card is opened, changed, taken back, exported and found again.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { bar, card, classic, downloaded, message, middle, openDesk, panel, props, rail, readPdf, stacked, state, store, stored, windowOf, words } from "./bench";
import { overflow, settle, shoot, sizes, watch } from "./site";

const old = JSON.parse(readFileSync("e2e/old-cards.json", "utf8")) as { stored: { id: string }[]; file: object };

test("opens with a card, changes it, takes it back, exports it and finds it again", async ({ page }) => {
  const problems = watch(page);
  await openDesk(page);
  await expect(card(page)).toContainText("Ida Marlow");
  await expect(state(page)).toHaveText("Saved once you change it");
  await shoot(page, "desk-first");

  await panel(page).getByLabel("Full name", { exact: true }).fill("Nora Field");
  await expect(state(page)).toHaveText(/^Saving…$|^Saved in this browser$/);
  await expect(card(page)).toContainText("Nora Field");
  await bar(page, "Undo").click();
  await expect(card(page)).toContainText("Ida Marlow");
  await expect(panel(page).getByLabel("Full name", { exact: true })).toHaveValue("Ida Marlow");
  await bar(page, "Redo").click();
  await expect(card(page)).toContainText("Nora Field");
  await expect(state(page)).toHaveText("Saved in this browser");

  await bar(page, "Export").click();
  const dialog = windowOf(page, "Export your card");
  await expect(dialog.getByRole("img", { name: "Front", exact: true }).first()).toBeVisible();
  await settle(page, 400);
  await shoot(page, "export-pdf");
  const { name, bytes } = await downloaded(page, () => dialog.getByRole("button", { name: "Download PDF" }).click());
  expect(name).toBe("nora-field-business-card.pdf");
  const pdf = await readPdf(bytes);
  // Front, back, and a page in black for the foil of each.
  expect(pdf.pages).toHaveLength(4);
  expect(pdf.words[0]).toContain("Nora Field");
  const trim = pdf.pages[0].getTrimBox();
  expect([trim.width, trim.height].map(Math.round)).toEqual([252, 144]);
  expect(pdf.pages[0].getBleedBox().width).toBeGreaterThan(trim.width + 16);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  // The last letters are kept as well, even when the page is gone a moment later.
  await panel(page).getByLabel("Job title", { exact: true }).fill("Lighthouse keeper");
  await page.reload();
  await settle(page);
  await expect(card(page)).toContainText("Nora Field");
  await expect(card(page)).toContainText("Lighthouse keeper");
  await expect(state(page)).toHaveText("Saved in this browser");
  expect(problems).toEqual([]);
});

test("needs nothing but the keyboard", async ({ page }) => {
  await openDesk(page);
  // N goes from part to part. The corner comes first, then the name.
  await page.keyboard.press("n");
  await page.keyboard.press("n");
  await expect(props(page).getByLabel("Name of this layer")).toHaveValue("Name");
  const left = props(page).getByLabel("From the left", { exact: true });
  const before = Number(await left.inputValue());
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(async () => Number(await left.inputValue())).toBeCloseTo(before + 3.53, 1);
  await page.keyboard.press("Enter");
  await expect(page.locator(".mat-writer")).toBeFocused();
  await page.keyboard.type("June Atwater");
  await page.keyboard.press("Enter");
  await expect(card(page)).toContainText("June Atwater");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(card(page)).toContainText("Ida Marlow");
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(card(page)).toContainText("June Atwater");
  await page.keyboard.press("f");
  await expect(page.getByRole("button", { name: "Back", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ControlOrMeta+s");
  const dialog = windowOf(page, "Export your card");
  await expect(dialog).toBeVisible();
  const button = dialog.getByRole("button", { name: "Download PDF" });
  for (let i = 0; i < 40 && !(await button.evaluate((one) => one === document.activeElement)); i += 1) await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  const { bytes } = await downloaded(page, () => page.keyboard.press("Enter"));
  expect((await readPdf(bytes)).words[0]).toContain("June Atwater");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("a reload right after typing loses nothing", async ({ page }) => {
  await openDesk(page);
  await panel(page).getByLabel("Full name", { exact: true }).fill("Nora Field");
  const phone = panel(page).getByLabel("Phone", { exact: true });
  await phone.clear();
  await phone.pressSequentially("+1 (555) 010-0199");
  await page.reload();
  await expect(card(page)).toContainText("Nora Field");
  await expect(phone).toHaveValue("+1 (555) 010-0199");
  await expect(state(page)).toHaveText("Saved in this browser");
});

test.describe("on a phone", () => {
  test.use({ viewport: sizes.phone, hasTouch: true, isMobile: true });

  test("the whole way fits under a thumb", async ({ page }) => {
    const problems = watch(page);
    await openDesk(page);
    await expect(card(page)).toContainText("Ida Marlow");
    // The card, the field for the name and the button for the file are all in the first view.
    for (const one of [card(page), panel(page).getByLabel("Full name", { exact: true }), bar(page, "Export"), rail(page, "Layers")]) await expect(one).toBeInViewport({ ratio: 0.99 });
    await panel(page).getByLabel("Full name", { exact: true }).fill("Nora Field");
    await expect(card(page)).toContainText("Nora Field");

    for (const [name, look] of [["Templates", "Engraved"], ["Add", "Heading"], ["Layers", "Copper corner"], ["Team", "Try it with five made-up people"], ["Card", "Kraft"]] as const) {
      await rail(page, name).tap();
      await expect(page.locator(".desk-side:visible").getByText(look).first()).toBeVisible();
      await settle(page, 250);
      await shoot(page, `phone-${name.toLowerCase()}`);
      expect(await overflow(page), name).toEqual([]);
    }
    // A tap on the open tab puts the sheet away, and the card gets the room.
    const small = (await card(page).boundingBox())!.width;
    await rail(page, "Card").tap();
    await expect(page.locator(".desk-side:visible")).toHaveCount(0);
    expect((await card(page).boundingBox())!.width).toBeGreaterThanOrEqual(small);
    await shoot(page, "phone-folded");
    await rail(page, "Card").tap();

    // One tap chooses a part, two write on it.
    const name = await middle(words(page, "Nora Field"));
    await page.touchscreen.tap(name.x, name.y);
    await expect(props(page).getByLabel("Name of this layer")).toHaveValue("Name");
    await settle(page, 200);
    await shoot(page, "phone-part");
    await page.touchscreen.tap(name.x, name.y);
    await page.touchscreen.tap(name.x, name.y);
    await expect(page.locator(".mat-writer")).toBeFocused();
    await page.keyboard.type("Nora Fielding");
    await page.keyboard.press("Enter");
    await expect(card(page)).toContainText("Nora Fielding");

    await bar(page, "Print check").tap();
    await expect(props(page).getByRole("heading", { name: "Print check" })).toBeVisible();
    await settle(page, 200);
    await shoot(page, "phone-check");
    await bar(page, "Export").tap();
    const dialog = windowOf(page, "Export your card");
    await settle(page, 400);
    await shoot(page, "phone-export");
    expect(await overflow(page), "export").toEqual([]);
    await stacked(page);
    const button = dialog.getByRole("button", { name: "Download PDF" });
    await expect(button).toBeInViewport({ ratio: 0.99 });
    const { bytes } = await downloaded(page, () => button.tap());
    expect((await readPdf(bytes)).words[0]).toContain("Nora Fielding");
    expect(problems).toEqual([]);
  });
});

test("opens the cards of the classic design and leaves them there as they are", async ({ page }) => {
  await page.goto("/faq/");
  await settle(page);
  await store(page, old.stored, "d-old-minimal");
  await page.evaluate(() => localStorage.setItem("cardcraft:prefs", JSON.stringify({ unit: "in", showBleed: true, showSafe: false, snap: true })));
  const before = await classic(page);
  await openDesk(page);
  for (const text of ["Oskar Lindgren", "Harbour master", "Open all night", "oskar@nordhamn.example"]) await expect(card(page)).toContainText(text);
  await expect(page.getByLabel("Card name")).toHaveValue("Harbour office");
  await expect(state(page)).toHaveText("Saved in this browser");
  // So does the unit that was chosen there.
  await expect(page.locator(".props-size")).toHaveText("3.5 × 2 in");
  await shoot(page, "old-card");
  // It can be changed and stays the same card.
  await panel(page).getByLabel("Full name", { exact: true }).fill("Oskar Lindqvist");
  await expect(state(page)).toHaveText("Saved in this browser");
  await expect.poll(async () => (await stored(page)).find(({ id }) => id === "d-old-minimal")?.details.name).toBe("Oskar Lindqvist");
  expect(await stored(page)).toHaveLength(2);

  await bar(page, "My cards").click();
  const cards = windowOf(page, "My cards");
  await expect(cards.getByRole("status")).toContainText("2 cards");
  await settle(page, 400);
  await shoot(page, "cards");
  await cards.getByRole("button", { name: "Open Second card" }).click();
  await expect(card(page)).toContainText("Ines Farrow");

  // So does a file that was saved with it.
  await bar(page, "My cards").click();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), cards.getByRole("button", { name: "Open a card file" }).click()]);
  await chooser.setFiles({ name: "from-a-file.cardcraft.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(old.file)) });
  await expect(page.getByLabel("Card name")).toHaveValue("From a file");
  // This one is set in capitals.
  await expect(card(page)).toContainText("TOMAS REEVE");
  await expect.poll(async () => (await stored(page)).length).toBe(3);
  expect(await classic(page)).toBe(before);
});

test("what is new in the classic design arrives, and nothing that was changed on both sides is lost", async ({ page }) => {
  await page.goto("/faq/");
  await settle(page);
  await store(page, old.stored, "d-old-minimal");
  await openDesk(page);
  await expect(page.getByLabel("Card name")).toHaveValue("Harbour office");
  await panel(page).getByLabel("Full name", { exact: true }).fill("Written here");
  await expect(state(page)).toHaveText("Saved in this browser");
  await bar(page, "My cards").click();
  const cards = windowOf(page, "My cards");
  await cards.getByRole("button", { name: "Open Second card" }).click();
  await expect(card(page)).toContainText("Ines Farrow");

  // Over there the first card goes on, and one more is made.
  await page.goto("/faq/");
  await settle(page);
  const [first] = old.stored as { id: string; name: string; details: Record<string, string> }[];
  const time = Date.now() + 1000;
  const there = [{ ...first, details: { ...first.details, name: "Written there" }, updatedAt: time }, { ...first, id: "d-new-there", name: "Made there", updatedAt: time + 1 }];
  await store(page, there, "d-new-there");
  const before = await classic(page);
  await openDesk(page);
  // The card of this design still lies on the mat. The other one is offered.
  await expect(card(page)).toContainText("Ines Farrow");
  await expect(message(page, "You worked on “Made there” in the classic design")).toBeVisible();
  await settle(page, 300);
  await shoot(page, "from-classic");
  await page.locator(".k-toasts").getByRole("button", { name: "Open it" }).click();
  await expect(page.getByLabel("Card name")).toHaveValue("Made there");
  const all = async () => (await stored(page)).map(({ name, details }) => `${name}: ${details.name}`).sort();
  const wanted = ["Harbour office (classic design): Written there", "Harbour office: Written here", "Made there: Oskar Lindgren", "Second card: Ines Farrow"];
  await expect.poll(all).toEqual(wanted);
  await page.reload();
  await expect(page.getByLabel("Card name")).toHaveValue("Made there");
  expect(await all()).toEqual(wanted);
  expect(await classic(page)).toBe(before);
});

test("the drawn cards on the front page speak the language of the page", async ({ page }) => {
  for (const [lang, job, florist] of [
    ["de", "Dein Beruf", "Floristin"],
    ["tr", "", "Çiçekçi"],
    ["ur", "", "پھول فروش"],
  ] as const) {
    await page.goto(`/?lang=${lang}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
    if (job) await expect(page.getByText(job).first()).toBeAttached();
    await expect(page.locator("main")).not.toContainText("What you do");
    const card = page.locator(".proof-card svg");
    await expect(card).toContainText(florist);
    await expect(card).not.toContainText("apologise");
    // The line about the flowers needs two lines in some languages, and none of them may cover the next text.
    // The box of a line keeps room above and below for accents: a few pixels of that room may be shared.
    const boxes = await card.locator("text").evaluateAll((all) => all.map((one) => one.getBoundingClientRect()).map(({ left, right, top, bottom }) => ({ left, right, top, bottom })));
    expect(boxes.length).toBeGreaterThan(4);
    for (const [index, one] of boxes.entries()) for (const other of boxes.slice(index + 1)) expect(one.right <= other.left || other.right <= one.left || one.bottom <= other.top + 4 || other.bottom <= one.top + 4, `${lang}: ${JSON.stringify([one, other])}`).toBe(true);
  }
});
