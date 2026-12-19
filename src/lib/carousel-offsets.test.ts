import assert from "node:assert/strict";
import test from "node:test";
import { initialOffsets, stepOffsets } from "./carousel-offsets.ts";

function checkLoop(count: number, steps: number, dir: number) {
  let offsets = initialOffsets(count, 0);
  let selected = 0;
  for (let s = 0; s < steps; s += 1) {
    const { start, end } = stepOffsets(offsets, dir, count);
    for (let i = 0; i < count; i += 1) {
      const delta = end[i] - start[i];
      assert.equal(delta, -dir, `card ${i} should move by one slot`);
      assert.ok(Math.abs(start[i] - offsets[i]) === 0 || Math.abs(start[i]) >= (count >= 3 ? 2 : 1));
    }
    assert.equal(new Set(end).size, count, "offsets must stay unique");
    selected = (selected + dir + count * 8) % count;
    const center = end.indexOf(0);
    assert.equal(center, selected, `center card after step ${s}`);
    if (count >= 2) {
      const side = dir > 0 ? -1 : 1;
      const neighbor = (selected - dir + count) % count;
      assert.equal(end.indexOf(side), neighbor);
    }
    if (count >= 3) {
      const leading = dir > 0 ? 1 : -1;
      const incoming = (selected + dir + count) % count;
      assert.equal(end.indexOf(leading), incoming);
    }
    offsets = end;
  }
}

test("infinite loop keeps the right three cards in view", () => {
  for (const count of [3, 4, 5, 6, 8]) {
    checkLoop(count, count * 3, 1);
    checkLoop(count, count * 3, -1);
  }
});

test("two cards never duplicate a side", () => {
  let offsets = initialOffsets(2, 0);
  const { end } = stepOffsets(offsets, 1, 2);
  assert.deepEqual(end.indexOf(0), 1);
  assert.equal(end.includes(1), false);
  assert.equal(end.includes(-1), true);
  offsets = end;
  const back = stepOffsets(offsets, -1, 2).end;
  assert.equal(back.indexOf(0), 0);
});

test("a single card stays centered", () => {
  assert.deepEqual(initialOffsets(1, 0), [0]);
});
