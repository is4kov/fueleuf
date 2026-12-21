/**
 * A line diff of two screen reader views (#88), in the unified format GitHub colours in a
 * ```diff block: `-` lines are gone, `+` lines are new, a few unchanged lines around each change
 * for context, `@@` between separate changes.
 */

/** Unchanged lines shown around each change. */
const CONTEXT = 2;

/**
 * @param {string} before - the view kept from `main`
 * @param {string} after - the view in this PR
 * @param {number} [context] - unchanged lines around each change
 * @returns {string} the diff, or an empty string when nothing changed
 */
export function lineDiff(before, after, context = CONTEXT) {
  const a = splitLines(before);
  const b = splitLines(after);
  // Longest common subsequence, filled from the end so the walk below goes forward.
  const common = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      common[i][j] =
        a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }
  const lines = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      lines.push({ mark: ' ', text: a[i] });
      i += 1;
      j += 1;
    } else if (i < a.length && (j === b.length || common[i + 1][j] >= common[i][j + 1])) {
      // Removed lines first, then the lines that replace them.
      lines.push({ mark: '-', text: a[i] });
      i += 1;
    } else {
      lines.push({ mark: '+', text: b[j] });
      j += 1;
    }
  }

  const changed = lines.map(({ mark }, index) => (mark === ' ' ? -1 : index)).filter((n) => n >= 0);
  if (changed.length === 0) return '';
  const shown = new Set(
    changed.flatMap((index) =>
      Array.from({ length: context * 2 + 1 }, (_, offset) => index - context + offset),
    ),
  );
  const out = [];
  let last = -2;
  lines.forEach(({ mark, text }, index) => {
    if (!shown.has(index)) return;
    if (index !== last + 1) out.push('@@');
    out.push(`${mark}${text}`);
    last = index;
  });
  return out.join('\n');
}

const splitLines = (text) => (text ? text.replace(/\n$/, '').split('\n') : []);
