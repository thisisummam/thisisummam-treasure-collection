/** Circular cover-flow offsets. Visible slots are -1, 0, +1. */

export function canonicalOffset(index: number, selected: number, count: number): number {
  if (count <= 1) return 0;
  let diff = index - selected;
  diff = ((diff % count) + count) % count;
  if (diff > count / 2) diff -= count;
  return diff;
}

export function initialOffsets(count: number, selected = 0): number[] {
  return Array.from({ length: count }, (_, index) => canonicalOffset(index, selected, count));
}

/**
 * Stage a card just outside the side we are about to enter from, so a
 * one-step move never leaves a hole and never flies a card across the stage.
 * `dir` +1 moves the selection forward (cards travel left).
 */
export function rebaseOffsets(offsets: number[], dir: number, count: number): number[] {
  const next = offsets.slice();
  if (count < 2 || dir === 0) return next;

  const stage = count >= 3 ? 2 : 1;
  if (dir > 0 && !next.includes(stage)) {
    let minIdx = 0;
    for (let i = 1; i < next.length; i += 1) {
      if (next[i] < next[minIdx]) minIdx = i;
    }
    let candidate = next[minIdx];
    for (let guard = 0; guard < 4 && candidate < stage; guard += 1) {
      candidate += count;
    }
    if (next[minIdx] !== 0 && candidate === stage && !next.includes(candidate)) {
      next[minIdx] = candidate;
    }
  } else if (dir < 0 && !next.includes(-stage)) {
    let maxIdx = 0;
    for (let i = 1; i < next.length; i += 1) {
      if (next[i] > next[maxIdx]) maxIdx = i;
    }
    let candidate = next[maxIdx];
    for (let guard = 0; guard < 4 && candidate > -stage; guard += 1) {
      candidate -= count;
    }
    if (next[maxIdx] !== 0 && candidate === -stage && !next.includes(candidate)) {
      next[maxIdx] = candidate;
    }
  }

  return next;
}

export function stepOffsets(
  offsets: number[],
  dir: number,
  count: number,
): { start: number[]; end: number[] } {
  const start = rebaseOffsets(offsets, dir, count);
  const end = start.map((offset) => offset - dir);
  return { start, end };
}
