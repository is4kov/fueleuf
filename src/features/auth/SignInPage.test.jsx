import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { sendSignInCode, verifySignInCode } from '../../lib/auth/authApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import SignInPage from './SignInPage.jsx';

vi.mock('../../lib/auth/authApi.js', () => ({
  sendSignInCode: vi.fn(),
  verifySignInCode: vi.fn(),
}));

const EMAIL = 'driver@example.com';

/**
 * Renders the sign-in page, optionally as a redirect from another page.
 * @param {string} [from] - page that asked for sign-in
 */
const renderPage = (from) =>
  renderWithProviders({
    routes: [
      { path: '/sign-in', element: <SignInPage /> },
      { path: '/', element: <p>home page</p> },
      { path: '/settings', element: <p>settings page</p> },
    ],
    path: { pathname: '/sign-in', state: from ? { from } : undefined },
  });

/** Fills in the email and asks for a code. */
async function requestCode(user) {
  await user.type(screen.getByLabelText('Email'), ` ${EMAIL} `);
  await user.click(screen.getByRole('button', { name: 'Отримати код' }));
  return screen.findByLabelText('Код з листа');
}

describe('SignInPage', () => {
  beforeEach(() => {
    sendSignInCode.mockResolvedValue(undefined);
    verifySignInCode.mockResolvedValue({ access_token: 'token' });
  });

  it('asks for the email and checks it before sending', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Вхід у FueLeuf' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Отримати код' }));
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Введіть email.');

    await user.type(screen.getByLabelText('Email'), 'not-an-email');
    await user.click(screen.getByRole('button', { name: 'Отримати код' }));
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(
      'Схоже, в адресі помилка. Перевірте email.',
    );
    expect(sendSignInCode).not.toHaveBeenCalled();
  });

  it('sends the code to the trimmed email and moves focus to the code field', async () => {
    const user = userEvent.setup();
    renderPage();

    const codeField = await requestCode(user);

    expect(sendSignInCode).toHaveBeenCalledWith(EMAIL);
    expect(screen.getByRole('status')).toHaveTextContent(`Ми надіслали код на ${EMAIL}.`);
    expect(codeField).toHaveFocus();
    expect(codeField).toHaveAttribute('autocomplete', 'one-time-code');
    expect(codeField).toHaveAttribute('inputmode', 'numeric');
  });

  it('shows why sending failed', async () => {
    sendSignInCode.mockRejectedValue({ code: 'over_email_send_rate_limit' });
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText('Email'), EMAIL);
    await user.click(screen.getByRole('button', { name: 'Отримати код' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Забагато листів');
    expect(screen.queryByLabelText('Код з листа')).not.toBeInTheDocument();
  });

  it('signs in as soon as a pasted code has six digits, then returns to the page that asked', async () => {
    const user = userEvent.setup();
    renderPage('/settings');
    await requestCode(user);

    await user.paste('123 456');

    await waitFor(() => expect(verifySignInCode).toHaveBeenCalledWith(EMAIL, '123456'));
    expect(verifySignInCode).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('settings page')).toBeInTheDocument();
  });

  it('goes home after sign-in when no page asked for it', async () => {
    const user = userEvent.setup();
    renderPage();
    await requestCode(user);

    await user.keyboard('654321');

    expect(await screen.findByText('home page')).toBeInTheDocument();
  });

  it('a wrong code shows an error and clears the field for another try', async () => {
    verifySignInCode.mockRejectedValue({ code: 'otp_expired' });
    const user = userEvent.setup();
    renderPage();
    const codeField = await requestCode(user);

    await user.keyboard('000000');

    expect(await screen.findByRole('alert')).toHaveTextContent('Код неправильний або вже не діє.');
    expect(codeField).toHaveValue('');
    expect(codeField).toHaveFocus();
  });

  it('checks the code length on submit', async () => {
    const user = userEvent.setup();
    renderPage();
    const codeField = await requestCode(user);

    await user.keyboard('123');
    await user.click(screen.getByRole('button', { name: 'Увійти' }));

    expect(codeField).toHaveAccessibleDescription('6 цифр Код має містити 6 цифр.');
    expect(verifySignInCode).not.toHaveBeenCalled();
  });

  it('lets the code be sent again only after the cooldown', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await requestCode(user);

    expect(screen.getByRole('button', { name: 'Ще раз через 60 с' })).toBeDisabled();
    // One tick at a time: each second schedules the next after React re-renders.
    for (let second = 0; second < 60; second += 1) {
      await act(() => vi.advanceTimersByTimeAsync(1000));
    }
    await user.click(screen.getByRole('button', { name: 'Надіслати код ще раз' }));

    expect(sendSignInCode).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole('status')).toHaveTextContent(`Новий код надіслано на ${EMAIL}.`);
    expect(screen.getByRole('button', { name: 'Ще раз через 60 с' })).toBeDisabled();
    vi.useRealTimers();
  });

  it('goes back to the email step to fix the address', async () => {
    const user = userEvent.setup();
    renderPage();
    await requestCode(user);

    await user.click(screen.getByRole('button', { name: 'Змінити email' }));

    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });

  it('has no accessibility violations on either step', async () => {
    const user = userEvent.setup();
    const { container } = renderPage();
    expect(await getA11yViolations(container)).toEqual([]);

    await requestCode(user);
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
