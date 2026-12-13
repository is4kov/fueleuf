import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';

import { NOTICES } from '../../constants/notices.js';
import styles from './RouteNotice.module.css';

const KNOWN_NOTICES = new Set(Object.values(NOTICES));

/**
 * Shows the confirmation the previous page left in the navigation state (`state.notice`, one of
 * {@link NOTICES}), e.g. `expenses:notices.saved`. The region stays in the layout, so screen readers
 * announce the text when it appears. It goes away on the next navigation.
 * @returns {JSX.Element} the status region
 */
export default function RouteNotice() {
  const { t } = useTranslation();
  const notice = useLocation().state?.notice;

  return (
    <p className={styles.notice} role="status">
      {KNOWN_NOTICES.has(notice) ? t(notice) : null}
    </p>
  );
}
