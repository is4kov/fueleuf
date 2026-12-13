import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { matchPath, useLocation, useNavigate } from 'react-router';

import { APP_NAME } from '../../constants/app.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import AccessPasswordStep from './AccessPasswordStep.jsx';
import CodeStep from './CodeStep.jsx';
import EmailStep from './EmailStep.jsx';
import styles from './SignInPage.module.css';

/**
 * Sign-in and registration in one. A signed-out visitor first enters the access password (#63),
 * then the email, then the 6-digit code from the email. A new email gets an account. Afterwards it returns to the page that asked for sign-in (`state.from`), or home.
 * Coming from an invite link, it says that signing in comes before joining the family, and the
 * link's token lets a new email in without the access password, so no password is asked (#29).
 * The password is kept in memory only: a reload asks for it again.
 * @returns {JSX.Element} the sign-in page
 */
export default function SignInPage() {
  const { t } = useTranslation(NAMESPACES.AUTH);
  usePageTitle(t('title'));
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(null);
  const [accessPassword, setAccessPassword] = useState(null);
  const [accessErrorKey, setAccessErrorKey] = useState(undefined);
  const from = location.state?.from;
  // Set when the server refused a new email with this invite link (used up, revoked or expired):
  // the link no longer counts and the password screen is shown instead.
  const [isInviteDead, setIsInviteDead] = useState(false);
  const linkToken =
    typeof from === 'string' ? matchPath(ROUTES.INVITE, from)?.params.token : undefined;
  const inviteToken = isInviteDead ? undefined : linkToken;
  const isInvite = inviteToken !== undefined;

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('heading', { appName: APP_NAME })}</h1>
      {isInvite && <p>{t('inviteHint')}</p>}
      {!isInvite && accessPassword === null ? (
        <AccessPasswordStep
          errorKey={accessErrorKey}
          onPassed={(password) => {
            setAccessErrorKey(undefined);
            setAccessPassword(password);
          }}
        />
      ) : email ? (
        <CodeStep
          email={email}
          onChangeEmail={() => setEmail(null)}
          onSignedIn={() => navigate(from ?? ROUTES.HOME, { replace: true })}
        />
      ) : (
        <EmailStep
          onSent={setEmail}
          accessPassword={accessPassword ?? undefined}
          inviteToken={inviteToken}
          onAccessRefused={(errorKey) => {
            setAccessErrorKey(isInvite ? 'errors.inviteNoLongerWorks' : errorKey);
            setIsInviteDead(true);
            setAccessPassword(null);
          }}
        />
      )}
    </main>
  );
}
