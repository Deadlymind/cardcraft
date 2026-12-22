// The home page is the product at work: what is written there goes on in the editor.
import { expect, test } from "@playwright/test";
import { card, choice, downloaded, panel, readPdf, state, stored, torn } from "./bench";
import { overflow, settle, shoot, sizes, watch } from "./site";

test("the card takes a name, shows it everywhere and goes along to the editor", async ({ page }) => {
  const problems = watch(page);
  await page.setViewportSize(sizes.desktop);
  await page.goto("/");
  await settle(page, 400);
  await page.getByRole("textbox", { name: "Your name" }).click();
  await page.keyboard.type("Nora Field");
  await settle(page, 400);
  await shoot(page, "home-writing");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "What you do" })).toBeFocused();
  await page.keyboard.type("Surveyor");
  await page.keyboard.press("Enter");
  await page.getByRole("radio", { name: "Pink" }).check({ force: true });
  await page.getByRole("group", { name: "Card side" }).getByRole("button", { name: "Back" }).click();
  await settle(page, 700);
  await shoot(page, "home-back");
  await expect(page.locator(".sheet-paper")).toContainText("Nora Field");
  await expect(page.locator(".samples")).toContainText("Nora Field");

  await page.getByRole("link", { name: "Open this card in the editor" }).click();
  await expect(page).toHaveURL(/\/editor\/$/);
  await expect(card(page)).toContainText("Nora Field");
  await expect(card(page)).toContainText("Surveyor");
  await expect(state(page)).toHaveText("Saved in this browser");
  expect((await stored(page)).map(({ name }) => name)).toEqual(["Nora Field"]);
  // The way back and forth leads to the same card, with what was changed on it.
  await panel(page).getByLabel("Phone", { exact: true }).fill("+1 (555) 010-0199");
  await expect(state(page)).toHaveText("Saved in this browser");
  await page.goBack();
  await page.getByRole("link", { name: "Open this card in the editor" }).click();
  await expect(card(page)).toContainText("+1 (555) 010-0199");
  expect(await stored(page)).toHaveLength(1);
  expect(problems).toEqual([]);
});

test("the sheet comes out as it is shown", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const sheet = page.getByRole("region", { name: /cards on one sheet of A4/ });
  await expect(sheet.getByRole("heading")).toHaveText("10 cards on one sheet of A4");
  await choice(sheet, "A team").check();
  await sheet.getByRole("switch", { name: /Show the safe area/ }).check();
  await sheet.scrollIntoViewIfNeeded();
  await settle(page, 300);
  await shoot(page, "home-sheet");
  const { bytes } = await downloaded(page, () => sheet.getByRole("button", { name: "Download this sheet" }).click());
  const { pages } = await readPdf(bytes);
  expect(pages).toHaveLength(2);
  expect(pages[0].getSize().height).toBeCloseTo(841.89, 0);
  await sheet.getByRole("switch", { name: /Bleed around every card/ }).check();
  await expect(sheet.getByRole("heading")).toHaveText("9 cards on one sheet of A4");
});

test("every mistake on the proof can be put right", async ({ page }) => {
  await page.goto("/");
  await settle(page);
  const proof = page.getByRole("region", { name: "A printer would ring you about this card" });
  await proof.scrollIntoViewIfNeeded();
  await expect(proof.locator(".proof-mark")).toHaveCount(5);
  for (let left = 5; left > 0; left -= 1) {
    await proof.locator(".chip").first().click();
    await expect(proof.locator(".chip")).toHaveCount(left - 1);
  }
  await expect(proof.getByRole("status")).toContainText("Nothing left to fix");
  await settle(page, 200);
  await shoot(page, "home-proof");
  await proof.getByRole("button", { name: "Put the mistakes back" }).click();
  await expect(proof.locator(".chip")).toHaveCount(5);
});

test("an address without a page says so and shows the way", async ({ page }) => {
  const answer = await page.goto("/cards/nobody/");
  expect(answer?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  // The card on the page carries the address that was asked for.
  await expect(page.locator(".lost-card")).toContainText("/cards/nobody");
  await settle(page, 300);
  await shoot(page, "lost");
  await page.setViewportSize(sizes.phone);
  await settle(page, 200);
  await shoot(page, "phone-lost");
  expect(await overflow(page)).toEqual([]);
  await page.getByRole("link", { name: "Back to the start page" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This card needs your name");
});

test("less motion means none: a change is there at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await settle(page, 200);
  // A very short transition on everything would still show the old value until the next frame.
  const wide = await page.locator(".brand").evaluate((brand: HTMLElement) => {
    brand.style.paddingLeft = "40px";
    return getComputedStyle(brand).paddingLeft;
  });
  expect(wide).toBe("40px");
});

test("the smallest phones have room for long languages", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const lang of ["de", "uk", "ar"]) {
    await page.goto(`/?lang=${lang}`);
    await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
    await settle(page, 300);
    await shoot(page, `home-320-${lang}`);
    expect(await overflow(page), lang).toEqual([]);
    expect(await torn(page, "header, .btn, main button, main label, main legend"), lang).toEqual([]);
    // The whole card is on the screen, however it is tilted.
    const { left, right } = await page.locator(".stage-card").evaluate((one) => {
      const boxes = [...one.querySelectorAll("svg")].map((svg) => svg.getBoundingClientRect());
      return { left: Math.min(...boxes.map((box) => box.left)), right: Math.max(...boxes.map((box) => box.right)) };
    });
    expect(left, lang).toBeGreaterThanOrEqual(0);
    expect(right, lang).toBeLessThanOrEqual(320);
  }
});

test.describe("on a phone", () => {
  test.use({ viewport: sizes.phone, hasTouch: true, isMobile: true });

  test("the card can be written on and turned", async ({ page }) => {
    await page.goto("/");
    await settle(page, 400);
    for (const name of ["White", "Black", "Kraft", "Pink"]) await expect(page.locator(".stack").getByText(name)).toBeInViewport({ ratio: 0.9 });
    await page.getByRole("textbox", { name: "Your name" }).tap();
    await page.keyboard.type("Nora Field");
    await settle(page, 500);
    await shoot(page, "phone-home-writing");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Surveyor");
    await page.keyboard.press("Enter");
    await page.getByRole("link", { name: "Open this card in the editor" }).tap();
    await expect(card(page)).toContainText("Nora Field");
    await expect(card(page)).toContainText("Surveyor");
  });
});
