import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { findChanges, looksDifferent } from './screenshotChanges.js';

const WIDTH = 200;
const HEIGHT = 200;

/** A flat JPEG, with an optional square of another colour. */
const picture = ({ shade = 240, square = 0, squareShade = 0, height = HEIGHT } = {}) => {
  const base = sharp({
    create: { width: WIDTH, height, channels: 3, background: { r: shade, g: shade, b: shade } },
  });
  if (square) {
    base.composite([
      {
        input: {
          create: {
            width: square,
            height: square,
            channels: 3,
            background: { r: squareShade, g: squareShade, b: squareShade },
          },
        },
        left: 16,
        top: 16,
      },
    ]);
  }
  return base.jpeg({ quality: 80 }).toBuffer();
};

describe('looksDifferent', () => {
  it('is false for the same picture and for noise nobody can see', async () => {
    expect(await looksDifferent(await picture(), await picture())).toBe(false);
    const faintDot = await picture({ square: 8, squareShade: 236 });
    expect(await looksDifferent(await picture(), faintDot)).toBe(false);
  });

  it('is true for a faint change on a small part of a large page', async () => {
    const plain = await picture({ height: 4000 });
    const faint = await picture({ height: 4000, square: 24, squareShade: 230 });
    expect(await looksDifferent(plain, faint)).toBe(true);
  });

  it('is true for a small clear change, a new shade and another size', async () => {
    const plain = await picture();
    expect(await looksDifferent(plain, await picture({ square: 8 }))).toBe(true);
    expect(await looksDifferent(plain, await picture({ shade: 234 }))).toBe(true);
    expect(await looksDifferent(plain, await picture({ height: HEIGHT + 1 }))).toBe(true);
  });
});

describe('findChanges', () => {
  it('sorts pictures into new, changed, same and removed', async () => {
    const before = await picture();
    const after = await picture({ square: 20 });
    const changes = await findChanges({
      taken: ['d.jpg', 'c.jpg', 'b.jpg', 'a.jpg'],
      current: ['a.jpg', 'b.jpg', 'c.jpg', 'not-taken.jpg', 'gone.jpg'],
      known: ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'not-taken.jpg'],
      readTaken: (file) => (file === 'a.jpg' ? before : after),
      readCurrent: () => before,
      // The second take of `c.jpg` looks like `main` again: the first one was a fluke.
      readRetake: (file) => ({ 'b.jpg': after, 'c.jpg': before })[file] ?? null,
    });
    expect(changes).toEqual({
      added: ['d.jpg'],
      changed: ['b.jpg'],
      same: ['a.jpg', 'c.jpg'],
      removed: ['gone.jpg'],
    });
  });
});
