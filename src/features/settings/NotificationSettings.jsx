import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import CheckboxField from '../../components/form/CheckboxField.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { PUSH_SUPPORT } from '../../constants/notifications.js';
import { ROUTES } from '../../constants/routes.js';
import { usePushNotifications } from '../../lib/notifications/usePushNotifications.js';
import styles from './SettingsPage.module.css';

/**
 * Notifications on this phone (#55): a tick box to turn them on or off. Explains instead when they
 * cannot work here: an iPhone tab (with a link to the install guide), a browser without push, or
 * notifications blocked in the phone's settings.
 * @returns {JSX.Element} the settings section
 */
export default function NotificationSettings() {
  const { t } = useTranslation(NAMESPACES.NOTIFICATIONS);
  const push = usePushNotifications();
  const isBusy = push.turnOn.isPending || push.turnOff.isPending;
  const isDenied = push.permission === 'denied';
  // While a change is saved the box shows the new choice; after a failure the real state returns.
  const isChecked = push.turnOn.isPending || (push.isOn && !push.turnOff.isPending);

  const toggle = (event) => {
    if (event.target.checked) push.turnOn.mutate();
    else push.turnOff.mutate();
  };

  return (
    <section className={styles.section} aria-labelledby="settings-notifications">
      <h2 className={styles.sectionTitle} id="settings-notifications">
        {t('settings.title')}
      </h2>
      {push.support === PUSH_SUPPORT.NEEDS_INSTALL && (
        <>
          <p className={styles.muted}>{t('settings.needsInstall')}</p>
          <Link className={styles.link} to={ROUTES.INSTALL}>
            {t('settings.installLink')}
          </Link>
        </>
      )}
      {push.support === PUSH_SUPPORT.UNSUPPORTED && (
        <p className={styles.muted}>{t('settings.unsupported')}</p>
      )}
      {push.support === PUSH_SUPPORT.SUPPORTED && (
        <>
          <CheckboxField
            label={t('settings.toggle')}
            hint={t('settings.hint')}
            checked={isChecked}
            disabled={push.isLoading || isBusy || (isDenied && !push.isOn)}
            onChange={toggle}
          />
          {isDenied && <p className={styles.muted}>{t('settings.denied')}</p>}
          <FormAlert>
            {(push.turnOn.error && t('settings.failed')) ||
              (push.turnOff.error && t('settings.offFailed'))}
          </FormAlert>
        </>
      )}
    </section>
  );
}
