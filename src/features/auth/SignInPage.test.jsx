import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { APP_NAME } from '../../constants/app.js';
import { ACCESS_PASSWORD_ERRORS } from '../../constants/auth.js';
import { SIGN_IN_CODE_LENGTH, SIGN_IN_CODE_RESEND_SECONDS } from '../../constants/limits.js';
import { sendSignInCode, verifySignInCode } from '../../lib/auth/authApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import SignInPage from './SignInPage.jsx';
import { tt } from '../../test/i18n.js';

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
      { path: '/', element: <p>page-home</p> },
      { path: '/settings', element: <p>page-settings</p> },
      { path: '/invite/:token', element: <p>page-invite</p> },
    ],
    path: { pathname: '/sign-in', state: from ? { from } : undefined },
  });

/** Fills in the email and asks for a code. */
async function requestCode(user) {
  await user.type(screen.getByLabelText(tt('auth:form.email')), ` ${EMAIL} `);
  await user.click(screen.getByRole('button', { name: tt('auth:email.submit') }));
  return screen.findByLabelText(tt('auth:form.code'));
}

describe('SignInPage', () => {
  beforeEach(() => {
    sendSignInCode.mockResolvedValue(undefined);
    verifySignInCode.mockResolvedValue({ access_token: 'token' });
  });

  it('asks for the email and checks it before sending', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(
      screen.getByRole('heading', { level: 1, name: tt('auth:heading', { appName: APP_NAME }) }),
    ).toBeInTheDocument();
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
      accessPassword: undefined,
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
  });

  it('has no accessibility violations on either step', async () => {
    const user = userEvent.setup();
    const { container } = renderPage();
    expect(await getA11yViolations(container)).toEqual([]);

    await requestCode(user);
    expect(await getA11yViolations(container)).toEqual([]);
  });
  describe('access password for a new email', () => {
    const PASSWORD = 'access-pass';
    const passwordLabel = () => tt('auth:form.accessPassword');

    /** The server refuses the email as new, then answers the next request with `next`. */
    async function askForPassword(user, next) {
      sendSignInCode.mockRejectedValueOnce({
        status: 403,
        message: ACCESS_PASSWORD_ERRORS.REQUIRED,
      });
      if (next) sendSignInCode.mockImplementationOnce(next);
      await user.type(screen.getByLabelText(tt('auth:form.email')), EMAIL);
      await user.click(screen.getByRole('button', { name: tt('auth:email.submit') }));
      return screen.findByLabelText(passwordLabel());
    }

    it('is not asked until the server says the email is new', () => {
      renderPage();
      expect(screen.queryByLabelText(passwordLabel())).not.toBeInTheDocument();
    });

    it('appears with its hint and focus, then the code is sent with it', async () => {
      const user = userEvent.setup();
      renderPage();

      const field = await askForPassword(user);

      expect(field).toHaveFocus();
      expect(field).toHaveAttribute('type', 'password');
      expect(field).toHaveAccessibleDescription(
        tt('auth:form.accessPasswordHint', { appName: APP_NAME }),
      );
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      await user.type(field, PASSWORD);
      await user.click(screen.getByRole('button', { name: tt('auth:email.submit') }));

      expect(await screen.findByLabelText(tt('auth:form.code'))).toBeInTheDocument();
      expect(sendSignInCode).toHaveBeenLastCalledWith(EMAIL, {
        accessPassword: PASSWORD,
        inviteToken: undefined,
      });
    });

    it('must be filled in', async () => {
      const user = userEvent.setup();
      renderPage();
      const field = await askForPassword(user);

      await user.click(screen.getByRole('button', { name: tt('auth:email.submit') }));

      expect(field).toHaveAccessibleDescription(
        `${tt('auth:form.accessPasswordHint', { appName: APP_NAME })} ${tt('auth:form.accessPasswordRequired')}`,
      );
      expect(sendSignInCode).toHaveBeenCalledTimes(1);
    });

    it('says so when the password is wrong', async () => {
      const user = userEvent.setup();
      renderPage();
      const field = await askForPassword(user, () =>
        Promise.reject({ status: 403, message: ACCESS_PASSWORD_ERRORS.WRONG }),
      );

      await user.type(field, 'wrong-pass');
      await user.click(screen.getByRole('button', { name: tt('auth:email.submit') }));

      await waitFor(() =>
        expect(field).toHaveAccessibleDescription(
          `${tt('auth:form.accessPasswordHint', { appName: APP_NAME })} ${tt('auth:errors.accessPasswordWrong')}`,
        ),
      );
      expect(field).toHaveAttribute('aria-invalid', 'true');
      expect(screen.queryByLabelText(tt('auth:form.code'))).not.toBeInTheDocument();
    });

    it('sends the invite link token instead when coming from an invite', async () => {
      const user = userEvent.setup();
      renderPage('/invite/tok-1');

      await requestCode(user);

      expect(sendSignInCode).toHaveBeenCalledWith(EMAIL, {
        accessPassword: undefined,
        inviteToken: 'tok-1',
      });
      expect(screen.queryByLabelText(passwordLabel())).not.toBeInTheDocument();
    });

    it('has no accessibility violations with the password field', async () => {
      const user = userEvent.setup();
      const { container } = renderPage();
      await askForPassword(user);
      expect(await getA11yViolations(container)).toEqual([]);
    });
  });
});
