import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PUSH_SUPPORT } from '../../constants/notifications.js';
import { usePushNotifications } from '../../lib/notifications/usePushNotifications.js';
import { getA11yViolations } from '../../test/axe.js';
import { tt } from '../../test/i18n.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import NotificationSettings from './NotificationSettings.jsx';

vi.mock('../../lib/notifications/usePushNotifications.js', () => ({
  usePushNotifications: vi.fn(),
}));

/** The hook's result: notifications possible here and off. */
const pushState = (overrides = {}) => ({
  support: PUSH_SUPPORT.SUPPORTED,
  permission: 'default',
  isOn: false,
  isLoading: false,
  turnOn: { mutate: vi.fn(), isPending: false, error: null },
  turnOff: { mutate: vi.fn(), isPending: false, error: null },
  ...overrides,
});

const renderSection = () => renderWithProviders({ ui: <NotificationSettings /> });
const toggle = () => screen.getByRole('checkbox', { name: tt('notifications:settings.toggle') });

describe('NotificationSettings', () => {
  beforeEach(() => {
    usePushNotifications.mockReturnValue(pushState());
  });

  it('turns notifications on with the tick box', async () => {
    const state = pushState();
    usePushNotifications.mockReturnValue(state);
    const { container } = renderSection();

    expect(screen.getByRole('heading', { name: tt('notifications:settings.title') })).toBeVisible();
    expect(toggle()).not.toBeChecked();
    expect(toggle()).toHaveAccessibleDescription(tt('notifications:settings.hint'));
    await userEvent.click(toggle());

    expect(state.turnOn.mutate).toHaveBeenCalled();
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('turns them off when they are on', async () => {
    const state = pushState({ isOn: true, permission: 'granted' });
    usePushNotifications.mockReturnValue(state);
    renderSection();

    expect(toggle()).toBeChecked();
    await userEvent.click(toggle());
    expect(state.turnOff.mutate).toHaveBeenCalled();
  });

  it('explains a block in the phone settings', () => {
    usePushNotifications.mockReturnValue(pushState({ permission: 'denied' }));
    renderSection();
    expect(screen.getByText(tt('notifications:settings.denied'))).toBeInTheDocument();
    expect(toggle()).toBeDisabled();
  });

  it('links an iPhone tab to the install guide', () => {
    usePushNotifications.mockReturnValue(pushState({ support: PUSH_SUPPORT.NEEDS_INSTALL }));
    renderSection();
    expect(screen.getByText(tt('notifications:settings.needsInstall'))).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: tt('notifications:settings.installLink') }),
    ).toHaveAttribute('href', '/install');
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('says when the browser cannot show notifications', () => {
    usePushNotifications.mockReturnValue(pushState({ support: PUSH_SUPPORT.UNSUPPORTED }));
    renderSection();
    expect(screen.getByText(tt('notifications:settings.unsupported'))).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it.each([
    ['on', 'turnOn', 'notifications:settings.failed'],
    ['off', 'turnOff', 'notifications:settings.offFailed'],
  ])('shows an error when turning %s failed', (_case, action, key) => {
    usePushNotifications.mockReturnValue(
      pushState({ [action]: { mutate: vi.fn(), isPending: false, error: new Error('offline') } }),
    );
    renderSection();
    expect(screen.getByRole('alert')).toHaveTextContent(tt(key));
  });
});
