import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { APP_NAME } from '../../constants/app.js';
import { ACCESS_PASSWORD_ERRORS, ACCESS_PASSWORD_TOO_MANY_TRIES } from '../../constants/auth.js';
import {
  ACCESS_PASSWORD_LOCK_MINUTES,
  SIGN_IN_CODE_LENGTH,
  SIGN_IN_CODE_RESEND_SECONDS,
} from '../../constants/limits.js';
import { checkAccessPassword, sendSignInCode, verifySignInCode } from '../../lib/auth/authApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import SignInPage from './SignInPage.jsx';
import { tt } from '../../test/i18n.js';

vi.mock('../../lib/auth/authApi.js', () => ({
  checkAccessPassword: vi.fn(),
  sendSignInCode: vi.fn(),
  verifySignInCode: vi.fn(),
}));

const EMAIL = 'driver@example.com';
const PASSWORD = 'access-pass';

/** Gets past the password screen with the right password. */
async function enterPassword(user) {
  await user.type(await screen.findByLabelText(tt('auth:form.accessPassword')), PASSWORD);
  await user.click(screen.getByRole('button', { name: tt('auth:password.submit') }));
  return screen.findByLabelText(tt('auth:form.email'));
}

/**
 * Renders the sign-in page, optionally as a redirect from another page.
 * @param {string} [from] - page that asked for sign-in
 */
const renderPage = (from) =>
  renderWithProviders({
    routes: [
      { path: '/sign-in', element: <SignInPage /> },
      { path: '/', element: <p>page-home</p> },
      { path: '/settings', element: <p>page-settings</p> },
      { path: '/invite/:token', element: <p>page-invite</p> },
    ],
    path: { pathname: '/sign-in', state: from ? { from } : undefined },
  });

/** Passes the password screen, fills in the email and asks for a code. */
async function requestCode(user, { isInvite = false } = {}) {
  if (!isInvite) await enterPassword(user);
  await user.type(screen.getByLabelText(tt('auth:form.email')), ` ${EMAIL} `);
  await user.click(screen.getByRole('button', { name: tt('auth:email.submit') }));
  return screen.findByLabelText(tt('auth:form.code'));
}

describe('SignInPage', () => {
  beforeEach(() => {
    checkAccessPassword.mockResolvedValue(true);
    sendSignInCode.mockResolvedValue(undefined);
    verifySignInCode.mockResolvedValue({ access_token: 'token' });
  });

  it('asks for the email and checks it before sending', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(
      screen.getByRole('heading', { level: 1, name: tt('auth:heading', { appName: APP_NAME }) }),
    ).toBeInTheDocument();
    await enterPassword(user);
    await user.click(screen.getByRole('button', { name: tt('auth:email.submit') }));
    expect(screen.getByLabelText(tt('auth:form.email'))).toHaveAccessibleDescription(
      tt('auth:form.emailRequired'),
    );

    await user.type(screen.getByLabelText(tt('auth:form.email')), 'not-an-email');
    await user.click(screen.getByRole('button', { name: tt('auth:email.submit') }));
    expect(screen.getByLabelText(tt('auth:form.email'))).toHaveAccessibleDescription(
      tt('auth:errors.emailInvalid'),
    );
    expect(sendSignInCode).not.toHaveBeenCalled();
  });

  it('sends the code to the trimmed email and moves focus to the code field', async () => {
    const user = userEvent.setup();
    renderPage();

    const codeField = await requestCode(user);

    expect(sendSignInCode).toHaveBeenCalledWith(EMAIL, {
      accessPassword: PASSWORD,
      inviteToken: undefined,
    });
    expect(screen.getByRole('status')).toHaveTextContent(tt('auth:code.sent', { email: EMAIL }));
    expect(codeField).toHaveFocus();
    expect(codeField).toHaveAttribute('autocomplete', 'one-time-code');
    expect(codeField).toHaveAttribute('inputmode', 'numeric');
  });

  it('shows why sending failed', async () => {
    sendSignInCode.mockRejectedValue({ code: 'over_email_send_rate_limit' });
    const user = userEvent.setup();
    renderPage();
    await enterPassword(user);

    await user.type(screen.getByLabelText(tt('auth:form.email')), EMAIL);
    await user.click(screen.getByRole('button', { name: tt('auth:email.submit') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(tt('auth:errors.tooManyEmails'));
    expect(screen.queryByLabelText(tt('auth:form.code'))).not.toBeInTheDocument();
  });

  it('signs in as soon as a pasted code has six digits, then returns to the page that asked', async () => {
    const user = userEvent.setup();
    renderPage('/settings');
    await requestCode(user);

    await user.paste('123 456');

    await waitFor(() => expect(verifySignInCode).toHaveBeenCalledWith(EMAIL, '123456'));
    expect(verifySignInCode).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('page-settings')).toBeInTheDocument();
  });

  it('goes home after sign-in when no page asked for it', async () => {
    const user = userEvent.setup();
    renderPage();
    await requestCode(user);

    await user.keyboard('654321');

    expect(await screen.findByText('page-home')).toBeInTheDocument();
  });

  it('a wrong code shows an error and clears the field for another try', async () => {
    verifySignInCode.mockRejectedValue({ code: 'otp_expired' });
    const user = userEvent.setup();
    renderPage();
    const codeField = await requestCode(user);

    await user.keyboard('000000');

    expect(await screen.findByRole('alert')).toHaveTextContent(tt('auth:errors.codeInvalid'));
    expect(codeField).toHaveValue('');
    expect(codeField).toHaveFocus();
  });

  it('checks the code length on submit', async () => {
    const user = userEvent.setup();
    renderPage();
    const codeField = await requestCode(user);

    await user.keyboard('123');
    await user.click(screen.getByRole('button', { name: tt('auth:code.submit') }));

    expect(codeField).toHaveAccessibleDescription(
      `${tt('auth:form.codeHint', { count: SIGN_IN_CODE_LENGTH })} ${tt('auth:form.codeLength', { count: SIGN_IN_CODE_LENGTH })}`,
    );
    expect(verifySignInCode).not.toHaveBeenCalled();
  });

  it('lets the code be sent again only after the cooldown', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderPage();
    await requestCode(user);

    expect(
      screen.getByRole('button', {
        name: tt('auth:code.resendIn', { seconds: SIGN_IN_CODE_RESEND_SECONDS }),
      }),
    ).toBeDisabled();
    // One tick at a time: each second schedules the next after React re-renders.
    for (let second = 0; second < 60; second += 1) {
      await act(() => vi.advanceTimersByTimeAsync(1000));
    }
    await user.click(screen.getByRole('button', { name: tt('auth:code.resend') }));

    expect(sendSignInCode).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole('status')).toHaveTextContent(
      tt('auth:code.resent', { email: EMAIL }),
    );
    expect(
      screen.getByRole('button', {
        name: tt('auth:code.resendIn', { seconds: SIGN_IN_CODE_RESEND_SECONDS }),
      }),
    ).toBeDisabled();
    vi.useRealTimers();
  });

  it('goes back to the email step to fix the address', async () => {
    const user = userEvent.setup();
    renderPage();
    await requestCode(user);

    await user.click(screen.getByRole('button', { name: tt('auth:code.changeEmail') }));

    expect(screen.getByLabelText(tt('auth:form.email'))).toBeInTheDocument();
    expect(screen.queryByLabelText(tt('auth:form.accessPassword'))).not.toBeInTheDocument();
  });

  it('has no accessibility violations on any step', async () => {
    const user = userEvent.setup();
    const { container } = renderPage();
    expect(await getA11yViolations(container)).toEqual([]);

    await enterPassword(user);
    expect(await getA11yViolations(container)).toEqual([]);

    await user.type(screen.getByLabelText(tt('auth:form.email')), EMAIL);
    await user.click(screen.getByRole('button', { name: tt('auth:email.submit') }));
    await screen.findByLabelText(tt('auth:form.code'));
    expect(await getA11yViolations(container)).toEqual([]);
  });
  describe('password screen first', () => {
    const passwordField = () => screen.getByLabelText(tt('auth:form.accessPassword'));
    const hint = () => tt('auth:form.accessPasswordHint', { appName: APP_NAME });

    it('shows only the access password to a signed-out visitor', async () => {
      renderPage();

      const field = await screen.findByLabelText(tt('auth:form.accessPassword'));
      expect(field).toHaveFocus();
      expect(field).toHaveAttribute('type', 'password');
      expect(field).toHaveAccessibleDescription(hint());
      expect(screen.queryByLabelText(tt('auth:form.email'))).not.toBeInTheDocument();
    });

    it('must be filled in', async () => {
      const user = userEvent.setup();
      renderPage();

      await user.click(screen.getByRole('button', { name: tt('auth:password.submit') }));

      expect(passwordField()).toHaveAccessibleDescription(
        `${hint()} ${tt('auth:form.accessPasswordRequired')}`,
      );
      expect(checkAccessPassword).not.toHaveBeenCalled();
    });

    it('says so when the password is wrong and stays on the screen', async () => {
      checkAccessPassword.mockResolvedValue(false);
      const user = userEvent.setup();
      renderPage();

      await user.type(passwordField(), 'wrong-pass');
      await user.click(screen.getByRole('button', { name: tt('auth:password.submit') }));

      await waitFor(() =>
        expect(passwordField()).toHaveAccessibleDescription(
          `${hint()} ${tt('auth:errors.accessPasswordWrong')}`,
        ),
      );
      expect(passwordField()).toHaveAttribute('aria-invalid', 'true');
      expect(checkAccessPassword).toHaveBeenCalledWith('wrong-pass');
      expect(screen.queryByLabelText(tt('auth:form.email'))).not.toBeInTheDocument();
    });

    it('says to wait after too many wrong tries', async () => {
      checkAccessPassword.mockRejectedValue({
        code: '22023',
        hint: ACCESS_PASSWORD_TOO_MANY_TRIES,
      });
      const user = userEvent.setup();
      renderPage();

      await user.type(passwordField(), 'wrong-pass');
      await user.click(screen.getByRole('button', { name: tt('auth:password.submit') }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        tt('auth:errors.accessPasswordTooManyTries', { minutes: ACCESS_PASSWORD_LOCK_MINUTES }),
      );
    });

    it('goes back to it when the server refuses the password for a new email', async () => {
      sendSignInCode.mockRejectedValue({ status: 403, message: ACCESS_PASSWORD_ERRORS.WRONG });
      const user = userEvent.setup();
      renderPage();
      await enterPassword(user);

      await user.type(screen.getByLabelText(tt('auth:form.email')), EMAIL);
      await user.click(screen.getByRole('button', { name: tt('auth:email.submit') }));

      expect(
        await screen.findByLabelText(tt('auth:form.accessPassword')),
      ).toHaveAccessibleDescription(`${hint()} ${tt('auth:errors.accessPasswordWrong')}`);
    });

    it('shows it when the invite link no longer works for a new email', async () => {
      sendSignInCode.mockRejectedValueOnce({
        status: 403,
        message: ACCESS_PASSWORD_ERRORS.REQUIRED,
      });
      const user = userEvent.setup();
      renderPage('/invite/tok-dead');

      await user.type(screen.getByLabelText(tt('auth:form.email')), EMAIL);
      await user.click(screen.getByRole('button', { name: tt('auth:email.submit') }));

      const field = await screen.findByLabelText(tt('auth:form.accessPassword'));
      expect(field).toHaveAccessibleDescription(
        `${hint()} ${tt('auth:errors.inviteNoLongerWorks')}`,
      );
      expect(screen.queryByText(tt('auth:inviteHint'))).not.toBeInTheDocument();

      await user.type(field, PASSWORD);
      await user.click(screen.getByRole('button', { name: tt('auth:password.submit') }));
      await user.type(await screen.findByLabelText(tt('auth:form.email')), EMAIL);
      await user.click(screen.getByRole('button', { name: tt('auth:email.submit') }));

      await waitFor(() =>
        expect(sendSignInCode).toHaveBeenLastCalledWith(EMAIL, {
          accessPassword: PASSWORD,
          inviteToken: undefined,
        }),
      );
    });

    it('is skipped when coming from an invite link, which sends its token instead', async () => {
      const user = userEvent.setup();
      renderPage('/invite/tok-1');

      expect(screen.queryByLabelText(tt('auth:form.accessPassword'))).not.toBeInTheDocument();
      await requestCode(user, { isInvite: true });

      expect(sendSignInCode).toHaveBeenCalledWith(EMAIL, {
        accessPassword: undefined,
        inviteToken: 'tok-1',
      });
      expect(checkAccessPassword).not.toHaveBeenCalled();
    });
  });
});
