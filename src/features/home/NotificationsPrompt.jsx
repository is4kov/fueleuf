import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { PUSH_SUPPORT } from '../../constants/notifications.js';
import { STORAGE_KEYS } from '../../constants/storage.js';
import { usePushNotifications } from '../../lib/notifications/usePushNotifications.js';
import styles from './NotificationsPrompt.module.css';

/** Value stored under `STORAGE_KEYS.NOTIFICATIONS_PROMPT_DONE` once the card was answered. */
const DONE = '1';

/**
 * One-time card on the home screen asking to turn on notifications (#55). Each phone sees it
 * once, only where notifications can work and are not on or blocked yet. "Turn on" asks the
 * phone's own permission question; either answer, or "Not now", hides the card for good on this
 * phone. Settings keeps the switch for later.
 * @param {object} props
 * @param {() => void} [props.onDone] - called after the card hides, e.g. to move focus
 * @returns {JSX.Element | null} the card, or nothing
 */
export default function NotificationsPrompt({ onDone }) {
  const { t } = useTranslation(NAMESPACES.NOTIFICATIONS);
  const push = usePushNotifications();
  const [isDone, setIsDone] = useState(
    () => localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS_PROMPT_DONE) === DONE,
  );

  const finish = () => {
    localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS_PROMPT_DONE, DONE);
    setIsDone(true);
    onDone?.();
  };

  const isAvailable =
    push.support === PUSH_SUPPORT.SUPPORTED &&
    !push.isLoading &&
    !push.isOn &&
    push.permission !== 'denied';
  if (isDone || !isAvailable) return null;

  return (
    <section className={styles.card} aria-labelledby="notifications-prompt-title">
      <h2 className={styles.title} id="notifications-prompt-title">
        {t('prompt.title')}
      </h2>
      <p>{t('prompt.text')}</p>
      <FormAlert>{push.turnOn.error && t('prompt.failed')}</FormAlert>
      <div className={styles.actions}>
        <Button
          disabled={push.turnOn.isPending}
          onClick={() => push.turnOn.mutate(undefined, { onSuccess: finish })}
        >
          {t('prompt.turnOn')}
        </Button>
        <Button variant="secondary" disabled={push.turnOn.isPending} onClick={finish}>
          {t('prompt.notNow')}
        </Button>
      </div>
    </section>
  );
}
