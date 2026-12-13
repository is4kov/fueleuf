import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import TextField from '../../components/form/TextField.jsx';
import { APP_NAME } from '../../constants/app.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { SHARE_RESULT, shareLink } from '../../lib/share/shareLink.js';
import styles from './FamilyPage.module.css';

/** Status message after an action; keys of `invite.link` in the `family` namespace. */
const STATUS = Object.freeze({ COPIED: 'copied', SHARED: 'shared', FAILED: 'failed' });

/**
 * A freshly created invite link: shown in a read-only field, with a send button (the phone's share sheet,
 * falling back to copying) and a copy button. The token is not stored, so this is the only time it is shown.
 * @param {object} props
 * @param {string} props.url - the invite URL
 * @param {string} props.familyName - the family's name, for the message
 * @returns {JSX.Element} the link and its actions
 */
export default function InviteLink({ url, familyName }) {
  const { t } = useTranslation(NAMESPACES.FAMILY);
  const [status, setStatus] = useState(null);

  const send = async () => {
    try {
      const result = await shareLink({
        url,
        title: APP_NAME,
        text: t('invite.link.message', { familyName, appName: APP_NAME }),
      });
      setStatus(result === SHARE_RESULT.CANCELLED ? null : result);
    } catch {
      setStatus(STATUS.FAILED);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setStatus(STATUS.COPIED);
    } catch {
      setStatus(STATUS.FAILED);
    }
  };

  return (
    <div className={styles.section}>
      <TextField
        label={t('invite.link.label')}
        hint={t('invite.link.hint')}
        value={url}
        readOnly
        onFocus={(event) => event.target.select()}
      />
      <div className={styles.confirmActions}>
        <Button onClick={send}>{t('invite.link.send')}</Button>
        <Button variant="secondary" onClick={copy}>
          {t('invite.link.copy')}
        </Button>
      </div>
      <p className={styles.status} role="status">
        {status && t(`invite.link.${status}`)}
      </p>
    </div>
  );
}
