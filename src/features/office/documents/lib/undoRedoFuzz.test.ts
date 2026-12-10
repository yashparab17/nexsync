import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';

// Tests Yjs's UndoManager on a Y.Array of paragraphs, not the editor's own undo glue.
function prng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

describe('random undo/redo', () => {
  it.each([1, 2, 3, 42, 2026])('undo-all restores the start and redo-all the end (seed %i)', (seed) => {
    const rnd = prng(seed);
    const doc = new Y.Doc();
    const paras = doc.getArray<Y.Text>('paras');
    const first = new Y.Text('start');
    paras.push([first]);
    const um = new Y.UndoManager(paras, { captureTimeout: 0 });
    const snap = () => JSON.stringify(paras.toArray().map((t) => t.toString()));
    const initial = snap();
    for (let i = 0; i < 200; i++) {
      const n = paras.length;
      const r = rnd();
      if (r < 0.25 || n === 0) paras.insert(Math.floor(rnd() * (n + 1)), [new Y.Text(`p${i}`)]);
      else if (r < 0.4 && n > 1) paras.delete(Math.floor(rnd() * n), 1);
      else {
        const t = paras.get(Math.floor(rnd() * n));
        if (r < 0.8 || t.length === 0) t.insert(Math.floor(rnd() * (t.length + 1)), `x${i}`);
        else t.delete(Math.floor(rnd() * t.length), 1);
      }
    }
    const final = snap();
    while (um.canUndo()) um.undo();
    expect(snap()).toBe(initial);
    while (um.canRedo()) um.redo();
    expect(snap()).toBe(final);
  });
});
