/**
 * Which screenshots a PR really changes (#92): each picture of this run is compared with the one of
 * the same name in the archive's `current/` folder, the set of latest pictures on `main`. Only new
 * and visibly different ones are shown in the PR.
 */
import sharp from 'sharp';

/** A pixel differs clearly when a colour channel is this far apart (0-255). */
const CLEAR_DIFFERENCE = 30;
/** Clearly different pixels that make a picture changed: fewer are JPEG noise at an edge. */
const MIN_CLEAR_PIXELS = 20;
/** A pixel differs faintly above this: JPEG noise on a flat area stays under it. */
const FAINT_DIFFERENCE = 2;
/** Share of faintly different pixels that makes a picture changed (e.g. a new background shade). */
const MIN_FAINT_SHARE = 0.01;

/**
 * Compares two pictures the way a person would: noise nobody can see does not count.
 * @param {Buffer} before - one picture
 * @param {Buffer} after - the other picture
 * @returns {Promise<boolean>} true when they look different
 */
export async function looksDifferent(before, after) {
  if (before.equals(after)) return false;
  const [a, b] = await Promise.all([pixels(before), pixels(after)]);
  if (a.info.width !== b.info.width || a.info.height !== b.info.height) return true;
  const { channels } = a.info;
  const faintLimit = a.info.width * a.info.height * MIN_FAINT_SHARE;
  let clear = 0;
  let faint = 0;
  for (let index = 0; index < a.data.length; index += channels) {
    let difference = 0;
    for (let channel = 0; channel < channels; channel += 1) {
      difference = Math.max(
        difference,
        Math.abs(a.data[index + channel] - b.data[index + channel]),
      );
    }
    if (difference > CLEAR_DIFFERENCE) clear += 1;
    if (difference > FAINT_DIFFERENCE) faint += 1;
    if (clear >= MIN_CLEAR_PIXELS || faint >= faintLimit) return true;
  }
  return false;
}

const pixels = (picture) =>
  sharp(picture).toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });

/**
 * @typedef {object} PictureChanges
 * @property {string[]} added - pictures of screens `main` does not have yet
 * @property {string[]} changed - pictures that look different from the ones on `main`
 * @property {string[]} same - pictures that look the same
 * @property {string[]} removed - pictures on `main` whose scenario is no longer in the app
 */

/**
 * Sorts the pictures of a run by how they compare with the set on `main`.
 * @param {object} options
 * @param {string[]} options.taken - file names of this run
 * @param {string[]} options.current - file names in `current/`
 * @param {string[]} options.known - every file name the scenarios can give, taken or not
 * @param {(file: string) => Buffer} options.readTaken - reads a picture of this run
 * @param {(file: string) => Buffer} options.readCurrent - reads a picture of `current/`
 * @param {(file: string) => Buffer | null} [options.readRetake] - reads the second take of a
 *   picture, null when there is none; one that looks like `main` means nothing changed
 * @returns {Promise<PictureChanges>} the file names, each list sorted
 */
export async function findChanges({
  taken,
  current,
  known,
  readTaken,
  readCurrent,
  readRetake = () => null,
}) {
  const onMain = new Set(current);
  const inApp = new Set(known);
  const changes = { added: [], changed: [], same: [], removed: [] };
  for (const file of [...taken].sort()) {
    if (!onMain.has(file)) {
      changes.added.push(file);
      continue;
    }
    const before = readCurrent(file);
    const retake = readRetake(file);
    const isChanged =
      (await looksDifferent(before, readTaken(file))) &&
      (retake === null || (await looksDifferent(before, retake)));
    changes[isChanged ? 'changed' : 'same'].push(file);
  }
  changes.removed = [...current].filter((file) => !inApp.has(file)).sort();
  return changes;
}
