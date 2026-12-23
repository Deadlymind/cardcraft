/** The names of the classic design, which stands at the same address. They belong to it: classic.ts reads there. */
export const CLASSIC = { cards: "cardcraft", current: "cardcraft:current", prefs: "cardcraft:prefs" } as const;

/** Under which names this design keeps what in the browser. */
const own = "cardcraft.mat";
export const PLACE = {
  /** The database with the cards, and the line on which the tabs tell each other about them. */
  cards: own,
  /** Which card is open. */
  current: `${own}.current`,
  /** What a closing page leaves behind of a card. */
  last: `${own}.last.`,
  prefs: `${own}.prefs`,
  export: `${own}.export`,
  /** What was written on the card of the home page, how it comes to the editor, and which card it became there. */
  home: `${own}.home`,
  hand: `${own}.hand`,
  came: `${own}.came`,
} as const;
