import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import Button from '../../components/button/Button.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import LanguageSelect from '../../components/language/LanguageSelect.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { useAuth } from '../../lib/auth/useAuth.js';
import { useSignOut } from '../../lib/auth/useSignOut.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import NotificationSettings from './NotificationSettings.jsx';
import ReminderSettings from './ReminderSettings.jsx';
import styles from './SettingsPage.module.css';

/**
 * Settings: the account (name, email), a link to the family, how early reminders show,
 * notifications on this device, the language, and signing out on this device.
 * @returns {JSX.Element} the settings page
 */
export default function SettingsPage() {
  const { t } = useTranslation(NAMESPACES.SETTINGS);
  usePageTitle(t('title'));
  const { user } = useAuth();
  const { data: membership } = useMembership();
  const signOut = useSignOut();

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('title')}</h1>

      <section className={styles.section} aria-labelledby="settings-account">
        <h2 className={styles.sectionTitle} id="settings-account">
          {t('account.title')}
        </h2>
        <dl className={styles.details}>
          <dt>{t('account.name')}</dt>
          <dd>{membership?.displayName}</dd>
          <dt>{t('account.email')}</dt>
          <dd>{user?.email}</dd>
        </dl>
      </section>

      <section className={styles.section} aria-labelledby="settings-family">
        <h2 className={styles.sectionTitle} id="settings-family">
          {t('family.title')}
        </h2>
        <p>{membership?.family.name}</p>
        <Link className={styles.link} to={ROUTES.FAMILY}>
          {t('family.open')}
        </Link>
      </section>

      {membership && <ReminderSettings membership={membership} />}

      <NotificationSettings />

      <section className={styles.section} aria-labelledby="settings-language">
        <h2 className={styles.sectionTitle} id="settings-language">
          {t('language.title')}
        </h2>
        <LanguageSelect />
      </section>

      <section className={styles.section} aria-labelledby="settings-sign-out">
        <h2 className={styles.sectionTitle} id="settings-sign-out">
          {t('signOut.title')}
        </h2>
        <p className={styles.muted}>{t('signOut.text')}</p>
        <FormAlert>{signOut.error && t('signOut.failed')}</FormAlert>
        <Button variant="secondary" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
          {t('common:actions.signOut')}
        </Button>
      </section>
    </main>
  );
}
