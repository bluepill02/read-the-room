import test from "node:test";
import assert from "node:assert/strict";
import {
  dayOf,
  offsetDay,
  score,
  validEntry,
  promptFor,
} from "../src/shared/game.ts";
import { prompts } from "../src/shared/prompts.ts";

test("60 distinct dilemmas per shuffled cycle, deterministic on retry", () => {
  assert.equal(prompts.length, 60);
  for (const cycle of [0, 1]) {
    const deck = Array.from(
      { length: 60 },
      (_, i) => promptFor("a", i + 60 * cycle)[0],
    );
    assert.equal(new Set(deck).size, 60);
  }
  assert.deepEqual(promptFor("a", 14), promptFor("a", 14));
  assert.notDeepEqual(
    Array.from({ length: 60 }, (_, i) => promptFor("a", i)),
    Array.from({ length: 60 }, (_, i) => promptFor("b", i)),
  );
});
test("midnight and calendar rollover use UTC", () => {
  assert.equal(dayOf(Date.parse("2026-12-31T19:00:00-05:00")), "2027-01-01");
  assert.equal(offsetDay("2027-01-01", -1), "2026-12-31");
});
test("score uses chosen side, rounds once, and skips solo entries", () => {
  assert.equal(score({ side: 0, guess: 65 }, [62, 38]), 97);
  assert.equal(score({ side: 1, guess: 0 }, [0, 2]), 0);
  assert.equal(score({ side: 0, guess: 100 }, [2, 0]), 100);
  assert.equal(score({ side: 1, guess: 50 }, [5, 3]), 88);
  assert.equal(score({ side: 1, guess: 100 }, [0, 1]), null);
});
test("prediction bounds and JSON input types", () => {
  for (const guess of [0, 1, 99, 100])
    assert.ok(validEntry({ side: 0, guess }));
  for (const input of [
    null,
    {},
    { side: 2, guess: 50 },
    ...[-1, 101, NaN, 51.5, "50"].map((guess) => ({ side: 1, guess })),
  ])
    assert.equal(validEntry(input), false);
});

test("each specialty deck contains twelve distinct playable dilemmas per rotation", () => {
  for (const theme of ["gaming", "books", "outdoors"] as const) {
    const questions = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const [q, a, b] = promptFor("test", i, theme);
      assert.ok(q && a && b && a !== b);
      questions.add(q);
    }
    assert.equal(questions.size, 12);
  }
});
