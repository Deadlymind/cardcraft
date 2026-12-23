import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { asideOf, earlyOf } from "@/kit/keep";
import { newImage } from "./factory";
import { withSide } from "./ops";
import { lastCopy, leftBehind } from "./pocket";
import { templateDesign } from "./templates";
import { fakeDisk } from "./testing/disk";
import type { Design } from "./types";

const disk = fakeDisk();
const page = new EventTarget();
const view = Object.assign(new EventTarget(), { visibilityState: "visible" });
const place = new Map<string, string>();
const rooms: Record<string, unknown> = {
  getItem: (name: string) => place.get(name) ?? null,
  setItem: (name: string, value: string) => void place.set(name, value),
  removeItem: (name: string) => void place.delete(name),
};
let storage: typeof import("./storage");

const show = (state: "visible" | "hidden") => {
  view.visibilityState = state;
  view.dispatchEvent(new Event("visibilitychange"));
};
const card = (name: string, at = 1): Design => ({ ...templateDesign("bold"), id: `card-${name}`, name, updatedAt: at });
const keep = (design: Design, at: number, key = design.id) => storage.cardShelf.write([[key, { version: 1, at, value: design }]]);
const names = async () => (await storage.listDesigns()).map(({ name }) => name).sort();

describe("cards that are on their way while the page closes", () => {
  beforeAll(async () => {
    vi.stubGlobal("window", page);
    vi.stubGlobal("document", view);
    vi.stubGlobal("BroadcastChannel", undefined);
    vi.stubGlobal("indexedDB", disk.factory);
    vi.stubGlobal(
      "localStorage",
      new Proxy({} as Storage, {
        get: (_target, key) => rooms[String(key)],
        ownKeys: () => [...place.keys()],
        getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
      }),
    );
    storage = await import("./storage");
  });
  beforeEach(() => {
    disk.wake();
    disk.fill(false);
    show("visible");
    disk.cards.clear();
    disk.classic.cards = null;
    place.clear();
  });

  it("leaves nothing behind while the page stays open", async () => {
    disk.sleep();
    const stored = keep(card("Nora"), 7);
    expect(leftBehind()).toEqual([]);
    disk.wake();
    await stored;
    expect((await storage.readDesign("card-Nora"))?.updatedAt).toBe(7);
  });

  it("notes at once what has not arrived when the page is left, until it has", async () => {
    disk.sleep();
    const stored = keep(card("Nora"), 7);
    page.dispatchEvent(new Event("pagehide"));
    expect(leftBehind()).toEqual(["card-Nora"]);
    expect(lastCopy("card-Nora")?.updatedAt).toBe(7);
    // Its last change, which is stored while the page is leaving, takes the place of the one before.
    const last = keep({ ...card("Nora"), name: "Nora F" }, 8);
    expect(lastCopy("card-Nora")?.name).toBe("Nora F");
    disk.wake();
    await Promise.all([stored, last]);
    expect(leftBehind()).toEqual([]);
    expect(await names()).toEqual(["Nora F"]);
  });

  it("puts in place on the next visit what never arrived", async () => {
    await keep(card("Nora"), 7);
    show("hidden");
    disk.sleep();
    const lost = keep({ ...card("Nora"), name: "Nora F" }, 8).catch(() => "lost");
    disk.lose();
    expect(await lost).toBe("lost");
    show("visible");
    expect((await storage.readDesign("card-Nora"))?.name).toBe("Nora F");
    expect(leftBehind()).toEqual([]);
    expect((disk.cards.get("card-Nora") as Design).updatedAt).toBe(8);
  });

  it("keeps both when another tab has stored its own changes since, and each only once", async () => {
    show("hidden");
    disk.sleep();
    const lost = keep({ ...card("Nora"), name: "Mine" }, 8).catch(() => "lost");
    disk.lose();
    await lost;
    show("visible");
    const left = [...place];
    disk.cards.set("card-Nora", { ...card("Nora", 9), name: "Theirs" });
    expect(await names()).toEqual(["Mine (other tab)", "Theirs"]);
    // The same copy once more, as if the page had closed before it could take it away.
    for (const [key, text] of left) place.set(key, text);
    expect(await names()).toEqual(["Mine (other tab)", "Theirs"]);
  });

  it("brings a large photo back from the stored cards, also for a version of its own", async () => {
    const photo = `data:image/png;base64,${"p".repeat(900_000)}`;
    const design = withSide(card("Nora"), "front", (side) => ({ ...side, elements: [...side.elements, newImage(card("Nora"), { src: photo, naturalWidth: 300, naturalHeight: 200 })] }));
    await keep(design, 7);
    show("hidden");
    disk.sleep();
    const lost = keep({ ...design, name: "Mine" }, 8, asideOf(design.id)).catch(() => "lost");
    expect([...place.values()].join("").length).toBeLessThan(20_000);
    disk.lose();
    await lost;
    show("visible");
    const mine = (await storage.listDesigns()).find(({ name }) => name === "Mine (other tab)");
    expect(mine?.front.elements.flatMap((el) => (el.type === "image" ? [el.src === photo] : []))).toEqual([true]);
  });

  it("gives what the keeper puts beside a card a place of its own", async () => {
    await keep(card("Nora"), 7);
    await keep({ ...card("Nora"), name: "Other" }, 5, asideOf("card-Nora"));
    await keep({ ...card("Nora"), name: "Early" }, 6, earlyOf("card-Nora"));
    await storage.cardShelf.write([["card-Nora", undefined]]);
    expect(await names()).toEqual(["Early (other tab)", "Nora", "Other (other tab)"]);
    // Two tabs have changed the same card: the later one counts, and the other one stays as a card.
    await storage.cardShelf.replace("card-Nora", { version: 1, at: 9, value: { ...card("Nora"), name: "Later" } }, asideOf("card-Nora"));
    expect(await names()).toEqual(["Early (other tab)", "Later", "Nora (other tab)", "Other (other tab)"]);
  });

  it("shows a card that a full storage refused for as long as the page is open", async () => {
    await keep(card("Nora"), 7);
    disk.fill(true);
    await expect(keep({ ...card("Nora"), name: "Nora F" }, 8)).rejects.toThrow();
    expect((await storage.readDesign("card-Nora"))?.name).toBe("Nora F");
    expect(await names()).toEqual(["Nora F"]);
    disk.fill(false);
    await keep({ ...card("Nora"), name: "Nora G" }, 9);
    expect(await names()).toEqual(["Nora G"]);
    expect((disk.cards.get("card-Nora") as Design).name).toBe("Nora G");
  });

  it("forgets a deleted card, also what a closing page has left of it", async () => {
    await keep(card("Nora"), 7);
    show("hidden");
    disk.sleep();
    const lost = keep(card("Nora"), 8).catch(() => "lost");
    disk.lose();
    await lost;
    show("visible");
    await storage.deleteDesigns(["card-Nora"]);
    expect(leftBehind()).toEqual([]);
    expect(await names()).toEqual([]);
  });

  describe("beside the classic design", () => {
    /** Saves there, as that design does: the whole card with a new time. */
    const there = (design: Design) => {
      disk.classic.cards ??= new Map();
      disk.classic.cards.set(design.id, design);
    };
    const saved = () => JSON.stringify([...(disk.classic.cards ?? [])]);

    it("does not make a storage for it by looking", async () => {
      expect(await names()).toEqual([]);
      expect(disk.classic.cards).toBeNull();
    });

    it("takes over its cards, those that change later too, and leaves them as they are", async () => {
      there(card("Nora", 7));
      const before = saved();
      expect(await names()).toEqual(["Nora"]);
      expect((disk.cards.get("card-Nora") as Design).updatedAt).toBe(7);
      expect(await names()).toEqual(["Nora"]);
      expect(saved()).toBe(before);
      there({ ...card("Nora", 9), name: "Nora F" });
      there(card("Ida", 8));
      const news = await storage.takeClassic();
      expect([...news]).toEqual([["card-Nora", "card-Nora"], ["card-Ida", "card-Ida"]]);
      expect(await names()).toEqual(["Ida", "Nora F"]);
    });

    it("keeps both versions of a card that was changed on both sides, each once", async () => {
      there(card("Nora", 7));
      await storage.listDesigns();
      await keep({ ...card("Nora"), name: "Here" }, 8);
      there({ ...card("Nora", 9), name: "There" });
      const news = await storage.takeClassic();
      expect(await names()).toEqual(["Here", "There (classic design)"]);
      expect((await storage.readDesign(news.get("card-Nora")!))?.name).toBe("There (classic design)");
      expect(await names()).toEqual(["Here", "There (classic design)"]);
    });

    it("does not bring back what was deleted here, and does not delete it there", async () => {
      there(card("Nora", 7));
      await storage.listDesigns();
      await storage.deleteDesigns(["card-Nora"]);
      expect(await names()).toEqual([]);
      expect(disk.classic.cards?.size).toBe(1);
      there({ ...card("Nora", 9), name: "Nora F" });
      expect(await names()).toEqual(["Nora F"]);
    });

    it("tells the desk what has come", async () => {
      const heard: unknown[] = [];
      const silence = storage.hearCards((news) => heard.push(news));
      there(card("Nora", 7));
      await storage.listDesigns();
      await storage.listDesigns();
      silence();
      expect(heard).toEqual([{ id: "card-Nora", at: 7 }]);
    });

    it("shows its cards although there is no room for them here, and tries again", async () => {
      there(card("Nora", 7));
      disk.fill(true);
      expect(await names()).toEqual(["Nora"]);
      expect(disk.cards.size).toBe(0);
      disk.fill(false);
      expect(await names()).toEqual(["Nora"]);
      expect(disk.cards.size).toBe(1);
    });

    it("clears every card on request, there as well, and gives all of them back", async () => {
      there(card("Nora", 7));
      place.set("cardcraft:current", "card-Nora");
      await keep(card("Ida"), 8);
      const before = saved();
      const giveBack = await storage.clearCards();
      expect([await names(), disk.classic.cards?.size, disk.cards.size]).toEqual([[], 0, 0]);
      await giveBack();
      expect([await names(), saved()]).toEqual([["Ida", "Nora"], before]);
    });
  });
});
