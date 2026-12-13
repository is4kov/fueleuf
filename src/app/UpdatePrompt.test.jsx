import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useRegisterSW } from 'virtual:pwa-register/react';

import { getA11yViolations } from '../test/axe.js';
import UpdatePrompt from './UpdatePrompt.jsx';
import { tt } from '../test/i18n.js';

vi.mock('virtual:pwa-register/react', () => ({ useRegisterSW: vi.fn() }));

const updateServiceWorker = vi.fn();
const setNeedRefresh = vi.fn();

/**
 * Makes the mocked service worker hook report whether an update is waiting.
 * @param {boolean} needRefresh - true when a new version is waiting
 */
const mockUpdateWaiting = (needRefresh) => {
  useRegisterSW.mockReturnValue({
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [false, vi.fn()],
    updateServiceWorker,
  });
};

describe('UpdatePrompt', () => {
  beforeEach(() => {
    updateServiceWorker.mockReset();
    setNeedRefresh.mockReset();
  });

  it('shows only an empty live region when no update is waiting', () => {
    mockUpdateWaiting(false);
    render(<UpdatePrompt />);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('reloads into the new version when asked', async () => {
    mockUpdateWaiting(true);
    const user = userEvent.setup();
    render(<UpdatePrompt />);

    expect(screen.getByRole('status')).toHaveTextContent(tt('common:update.available'));
    await user.click(screen.getByRole('button', { name: tt('common:update.reload') }));
    expect(updateServiceWorker).toHaveBeenCalledOnce();
  });

  it('hides the prompt on "later"', async () => {
    mockUpdateWaiting(true);
    const user = userEvent.setup();
    render(<UpdatePrompt />);

    await user.click(screen.getByRole('button', { name: tt('common:update.later') }));
    expect(setNeedRefresh).toHaveBeenCalledWith(false);
    expect(updateServiceWorker).not.toHaveBeenCalled();
  });

  it('has no accessibility violations', async () => {
    mockUpdateWaiting(true);
    const { container } = render(<UpdatePrompt />);
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
