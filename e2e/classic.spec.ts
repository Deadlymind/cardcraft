// Cards that people make in one design and look for in the other. Runs with both designs behind the real web server.
import { expect, type Page, test } from "@playwright/test";
import { bar, card, downloaded, message, panel, readPdf, state, windowOf } from "./bench";
import { button, listen, open, shows, stored } from "./both/steps";
import { png } from "./samples";

/** Everything the classic design keeps, letter by letter. The places of the new one have names of their own. */
const classic = async (page: Page) => Object.entries(await stored(page)).filter(([name]) => !name.includes("cardcraft.mat"));
const cardsThere = async (page: Page) => (await stored(page))["database cardcraft designs"] ?? "";
const fieldThere = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });

/** Writes on the card that is open in the classic design, and waits until it is saved there. */
async function writeThere(page: Page, name: string, person: string): Promise<void> {
  await page.getByRole("tab", { name: "Details" }).click();
  await fieldThere(page, "Card name").fill(name);
  await fieldThere(page, "Name").fill(person);
  await expect.poll(() => cardsThere(page)).toContain(person);
  await expect(page.getByTestId("save-state")).toHaveText("Saved in this browser");
}

test("cards made in the classic design are there in the new one, and stay in both", async ({ page }) => {
  test.slow();
  const faults = listen(page);
  await open(page, "/editor/", "classic");
  await writeThere(page, "Night market", "Noor Haddad");
  await page.getByRole("tab", { name: "Elements" }).click();
  await page.getByLabel("Choose an image").setInputFiles(png(300, 200));
  await expect.poll(() => cardsThere(page)).toContain('"naturalWidth":300');
  await page.getByRole("tab", { name: "Card", exact: true }).click();
  await page.getByRole("group", { name: "Units" }).getByRole("button", { name: "in", exact: true }).click();
  const before = await classic(page);

  // The card lies on the mat with its words, its picture and the unit that was chosen there.
  await open(page, "/editor/", "new");
  await expect(page.getByLabel("Card name")).toHaveValue("Night market");
  await expect(card(page)).toContainText("Noor Haddad");
  await expect(card(page).locator("image")).toHaveCount(1);
  await expect(page.locator(".props-size")).toHaveText("3.5 × 2 in");
  const name = panel(page).getByLabel("Full name", { exact: true });
  await name.fill("Noor Haddad-Lind");
  await expect(state(page)).toHaveText("Saved in this browser");
  await page.reload();
  await expect(name).toHaveValue("Noor Haddad-Lind");
  // The classic design keeps its own version, letter by letter.
  expect(await classic(page)).toEqual(before);

  // Over there the card goes on as it was, and one more is made.
  await open(page, "/editor/", "classic");
  await page.getByRole("tab", { name: "Details" }).click();
  await expect(fieldThere(page, "Name")).toHaveValue("Noor Haddad");
  await writeThere(page, "Night market", "Noor H. Haddad");
  await page.getByRole("tab", { name: "My cards" }).click();
  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(fieldThere(page, "Card name")).toHaveValue("Untitled card");
  await writeThere(page, "Ferry pass", "Ilse Vorn");
  const after = await classic(page);

  // Here the own version still lies on the mat. The card that is new is offered, and the other version stands beside.
  await open(page, "/editor/", "new");
  await expect(card(page)).toContainText("Noor Haddad-Lind");
  await expect(message(page, "You worked on “Ferry pass” in the classic design")).toBeVisible();
  await page.locator(".k-toasts").getByRole("button", { name: "Open it" }).click();
  await expect(card(page)).toContainText("Ilse Vorn");
  await bar(page, "My cards").click();
  const cards = windowOf(page, "My cards");
  const one = (called: string) => cards.getByRole("button", { name: `Duplicate ${called}`, exact: true });
  for (const called of ["Night market", "Night market (classic design)", "Ferry pass"]) await expect(one(called)).toHaveCount(1);
  await expect(cards.getByRole("status")).toContainText("3 cards");

  // What is deleted here does not come back, and stays over there.
  await cards.getByRole("button", { name: "Delete Ferry pass", exact: true }).click();
  await expect(one("Ferry pass")).toHaveCount(0);
  await page.reload();
  await bar(page, "My cards").click();
  await expect(cards.getByRole("status")).toContainText("2 cards");
  expect(await classic(page)).toEqual(after);
  await open(page, "/editor/", "classic");
  await expect(fieldThere(page, "Card name")).toHaveValue("Ferry pass");
  expect(faults).toEqual([]);
});

test("the button leaves open work in the classic design alone, and its last word comes along", async ({ page, context }) => {
  const faults = listen(page);
  await open(page, "/editor/", "classic");
  const name = fieldThere(page, "Card name");
  await name.fill("Last word");
  // At once. The classic design saves half a second later, and whoever left it in the same tab would lose the word.
  const opened = context.waitForEvent("page");
  await button(page, "classic").filter({ visible: true }).first().click();
  const beside = await opened;
  await shows(beside, "new");
  expect(new URL(beside.url()).pathname).toBe("/editor/");
  await shows(page, "classic");
  await expect(name).toHaveValue("Last word");
  // Here no tab counts as hidden, so the card is saved by the clock, and the other tab may have been faster.
  await expect.poll(() => cardsThere(page)).toContain("Last word");
  await beside.reload();
  await expect(beside.getByLabel("Card name")).toHaveValue("Last word");
  expect(faults).toEqual([]);
});

test("the classic design exports a card with every typeface", async ({ page }) => {
  const faults = listen(page);
  // Space Grotesk and Bebas Neue: no card with them came out as a PDF.
  for (const template of ["bold", "dark"]) {
    await open(page, `/editor/?template=${template}`, "classic");
    await writeThere(page, "Lantern", "Ilse Vorn");
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const { bytes } = await downloaded(page, () => page.getByRole("button", { name: "Download PDF" }).click());
    const { words } = await readPdf(bytes);
    expect(words.flat().join("").replace(/\s/g, "").toLowerCase(), template).toContain("ilsevorn");
  }
  expect(faults).toEqual([]);
});
