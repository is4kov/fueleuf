/** How sharing a link ended. */
export const SHARE_RESULT = Object.freeze({
  SHARED: 'shared',
  COPIED: 'copied',
  CANCELLED: 'cancelled',
});

/**
 * Opens the phone's share sheet (messengers, mail...) for a link. Where there is none (most
 * desktop browsers) or it fails, copies the link instead.
 * @param {{ url: string, title?: string, text?: string }} data - the link and its message
 * @returns {Promise<'shared' | 'copied' | 'cancelled'>} a `SHARE_RESULT`
 * @throws when there is no share sheet and copying fails too
 */
export async function shareLink({ url, title, text }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return SHARE_RESULT.SHARED;
    } catch (error) {
      // The person closed the sheet: nothing to do.
      if (error?.name === 'AbortError') return SHARE_RESULT.CANCELLED;
    }
  }
  await navigator.clipboard.writeText(url);
  return SHARE_RESULT.COPIED;
}
