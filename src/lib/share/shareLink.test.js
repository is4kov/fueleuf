import { afterEach, describe, expect, it, vi } from 'vitest';

import { SHARE_RESULT, shareLink } from './shareLink.js';

const DATA = { url: 'https://example.com/#/invite/x', title: 'title-a', text: 'text-a' };

/** Replaces `navigator.share` and the clipboard for one test. */
function mockNavigator({ share, writeText = vi.fn().mockResolvedValue(undefined) }) {
  vi.stubGlobal('navigator', { ...navigator, share, clipboard: { writeText } });
  return { writeText };
}

describe('shareLink', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('opens the share sheet when there is one', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const { writeText } = mockNavigator({ share });

    await expect(shareLink(DATA)).resolves.toBe(SHARE_RESULT.SHARED);
    expect(share).toHaveBeenCalledWith(DATA);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('does nothing more when the person closes the sheet', async () => {
    const share = vi.fn().mockRejectedValue(new DOMException('closed', 'AbortError'));
    const { writeText } = mockNavigator({ share });

    await expect(shareLink(DATA)).resolves.toBe(SHARE_RESULT.CANCELLED);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('copies the link when there is no share sheet or it fails', async () => {
    const { writeText } = mockNavigator({ share: undefined });
    await expect(shareLink(DATA)).resolves.toBe(SHARE_RESULT.COPIED);
    expect(writeText).toHaveBeenCalledWith(DATA.url);

    const failing = vi.fn().mockRejectedValue(new DOMException('no', 'NotAllowedError'));
    mockNavigator({ share: failing });
    await expect(shareLink(DATA)).resolves.toBe(SHARE_RESULT.COPIED);
  });

  it('throws when copying fails too', async () => {
    mockNavigator({ share: undefined, writeText: vi.fn().mockRejectedValue(new Error('denied')) });
    await expect(shareLink(DATA)).rejects.toThrow('denied');
  });
});
