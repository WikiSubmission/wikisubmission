import assert from "node:assert/strict";
import { test } from "node:test";
import { cardsOf, deckQuery, deckStart, deeperKey, stepDeck } from "./cards.ts";

const card = (front: string, verses: unknown = ["12:4"], deeper: unknown = []) => ({
  front,
  back: `The answer to ${front}`,
  verses,
  deeper,
});

test("a deck keeps the cards that hold their shape, in order", () => {
  assert.deepEqual(cardsOf(null), []);
  assert.deepEqual(cardsOf({}), []);
  assert.deepEqual(cardsOf([]), []);
  const deck = cardsOf([
    card("One"),
    { front: "No back", verses: ["1:1"] },
    card("No verse", []),
    card("Bad keys", ["twelve", "12:4", "12:4"]),
    "nonsense",
    card("Two", ["12:4", "12:5", "12:6", "12:7"]),
  ]);
  assert.deepEqual(
    deck.map((c) => c.front),
    ["One", "Bad keys", "Two"],
  );
  // A key that is not a verse goes, a key named twice is named once, and three at most stand.
  assert.deepEqual(deck[1]?.verses, ["12:4"]);
  assert.deepEqual(deck[2]?.verses, ["12:4", "12:5", "12:6"]);
  assert.deepEqual(deck[0]?.deeper, []);
});

test("a card's deeper cards are two at most, one level, and hold their shape", () => {
  const [top] = cardsOf([
    card(
      "Top",
      ["12:4"],
      [card("A", ["12:100"], [card("Too deep")]), card("B", []), card("C"), card("D")],
    ),
  ]);
  assert.deepEqual(
    top?.deeper.map((d) => d.front),
    ["A", "C"],
  );
  assert.equal("deeper" in (top?.deeper[0] ?? {}), false);
  assert.deepEqual(cardsOf([card("Odd deeper", ["1:1"], "none")])[0]?.deeper, []);
});

test("the deck's word joins the address's query, and leaves it as it was", () => {
  assert.equal(deckQuery("", true), "?cards");
  assert.equal(deckQuery("?t=french", true), "?t=french&cards");
  assert.equal(deckQuery("?t=french&cards", true), "?t=french&cards");
  assert.equal(deckQuery("?cards", false), "");
  assert.equal(deckQuery("?cards=&t=french", false), "?t=french");
});

test("the deck steps through its cards, stopping at the ends", () => {
  let place = stepDeck(deckStart, "previous", 3);
  assert.equal(place.at, 0);
  place = stepDeck(place, "next", 3);
  place = stepDeck(place, "next", 3);
  assert.equal(place.at, 2);
  assert.equal(stepDeck(place, "next", 3), place);
  assert.equal(stepDeck(place, "previous", 3).at, 1);
});

test("a card turns either way and keeps its side; a deeper question opens and folds", () => {
  const turned = stepDeck(deckStart, "turn", 3);
  assert.equal(turned.turned.has(0), true);
  assert.equal(stepDeck(turned, "turn", 3).turned.has(0), false);
  // A card gone back to keeps the side it was left on.
  const back = stepDeck(stepDeck(turned, "next", 3), "previous", 3);
  assert.equal(back.turned.has(0), true);
  // Each deeper question drops open on its own, and folds again.
  const open = stepDeck(turned, { deeper: 1 }, 3);
  assert.equal(open.deeper.has(deeperKey(0, 1)), true);
  assert.equal(open.deeper.has(deeperKey(0, 0)), false);
  assert.equal(stepDeck(open, { deeper: 1 }, 3).deeper.has(deeperKey(0, 1)), false);
  assert.equal(deckStart.turned.size, 0);
});
