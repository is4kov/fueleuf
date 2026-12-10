import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';

import { APP_NAME } from '../../constants/app.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import CodeStep from './CodeStep.jsx';
import EmailStep from './EmailStep.jsx';
import styles from './SignInPage.module.css';

/**
 * Sign-in and registration in one: the email, then the 6-digit code from the email. A new email
 * gets an account. Afterwards it returns to the page that asked for sign-in (`state.from`), or home.
 * @returns {JSX.Element} the sign-in page
 */
export default function SignInPage() {
  const { t } = useTranslation(NAMESPACES.AUTH);
  usePageTitle(t('title'));
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(null);

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('heading', { appName: APP_NAME })}</h1>
      {email ? (
        <CodeStep
          email={email}
          onChangeEmail={() => setEmail(null)}
          onSignedIn={() => navigate(location.state?.from ?? ROUTES.HOME, { replace: true })}
        />
      ) : (
        <EmailStep onSent={setEmail} />
      )}
    </main>
  );
}
