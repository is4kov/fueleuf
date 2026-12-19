import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PUSH_SUPPORT } from '../../constants/notifications.js';
import { STORAGE_KEYS } from '../../constants/storage.js';
import { usePushNotifications } from '../../lib/notifications/usePushNotifications.js';
import { getA11yViolations } from '../../test/axe.js';
import { tt } from '../../test/i18n.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import NotificationsPrompt from './NotificationsPrompt.jsx';

vi.mock('../../lib/notifications/usePushNotifications.js', () => ({
  usePushNotifications: vi.fn(),
}));

/** The hook's result: notifications possible here, not on, not asked yet. */
const pushState = (overrides = {}) => ({
  support: PUSH_SUPPORT.SUPPORTED,
  permission: 'default',
  isOn: false,
  isLoading: false,
  turnOn: { mutate: vi.fn(), isPending: false, error: null },
  turnOff: { mutate: vi.fn(), isPending: false, error: null },
  ...overrides,
});

const renderPrompt = (props = {}) =>
  renderWithProviders({ ui: <NotificationsPrompt {...props} /> });
const turnOnButton = () => screen.getByRole('button', { name: tt('notifications:prompt.turnOn') });
const title = () => tt('notifications:prompt.title');

describe('NotificationsPrompt', () => {
  beforeEach(() => {
    usePushNotifications.mockReturnValue(pushState());
  });

  it('asks once where notifications can work', async () => {
    const { container } = renderPrompt();
    expect(screen.getByRole('heading', { name: title() })).toBeInTheDocument();
    expect(screen.getByText(tt('notifications:prompt.text'))).toBeInTheDocument();
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it.each([
    ['unsupported here', { support: PUSH_SUPPORT.UNSUPPORTED }],
    ['an iPhone tab', { support: PUSH_SUPPORT.NEEDS_INSTALL }],
    ['already on', { isOn: true }],
    ['blocked in the phone settings', { permission: 'denied' }],
    ['still checking', { isLoading: true }],
  ])('stays hidden when %s', (_case, overrides) => {
    usePushNotifications.mockReturnValue(pushState(overrides));
    renderPrompt();
    expect(screen.queryByRole('heading', { name: title() })).not.toBeInTheDocument();
  });

  it('stays hidden once answered on this phone', () => {
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS_PROMPT_DONE, '1');
    renderPrompt();
    expect(screen.queryByRole('heading', { name: title() })).not.toBeInTheDocument();
  });

  it('turns notifications on, then hides for good', async () => {
    const state = pushState();
    state.turnOn.mutate.mockImplementation((_vars, { onSuccess }) => onSuccess(true));
    usePushNotifications.mockReturnValue(state);
    const onDone = vi.fn();
    renderPrompt({ onDone });

    await userEvent.click(turnOnButton());

    expect(state.turnOn.mutate).toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: title() })).not.toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS_PROMPT_DONE)).toBe('1');
    expect(onDone).toHaveBeenCalled();
  });

  it('hides for good on "Not now" without asking the phone', async () => {
    const state = pushState();
    usePushNotifications.mockReturnValue(state);
    renderPrompt();

    await userEvent.click(screen.getByRole('button', { name: tt('notifications:prompt.notNow') }));

    expect(state.turnOn.mutate).not.toHaveBeenCalled();
    expect(screen.queryByRole('heading', { name: title() })).not.toBeInTheDocument();
    expect(localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS_PROMPT_DONE)).toBe('1');
  });

  it('stays with an error when turning on failed', () => {
    usePushNotifications.mockReturnValue(
      pushState({ turnOn: { mutate: vi.fn(), isPending: false, error: new Error('offline') } }),
    );
    renderPrompt();
    expect(screen.getByRole('alert')).toHaveTextContent(tt('notifications:prompt.failed'));
    expect(turnOnButton()).toBeEnabled();
  });
});
