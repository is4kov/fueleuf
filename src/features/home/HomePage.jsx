import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import ReminderList from '../../components/reminders/ReminderList.jsx';
import { APP_NAME } from '../../constants/app.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { isStandalone } from '../../lib/pwa/platform.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import { useVehicles } from '../../lib/vehicles/useVehicles.js';
import styles from './HomePage.module.css';
import HomeSummary from './HomeSummary.jsx';
import NotificationsPrompt from './NotificationsPrompt.jsx';

/**
 * Home screen (#37): add an expense, a one-time question about notifications (#55), the reminders
 * that are due, what each car cost lately and the newest entries. In a browser tab it links to the
 * install guide.
 * @returns {JSX.Element} the home page
 */
export default function HomePage() {
  const { t } = useTranslation([NAMESPACES.EXPENSES, NAMESPACES.INSTALL]);
  const { data: membership } = useMembership();
  const vehicles = useVehicles(membership?.family.id);
  // Hidden only once the family is known to have no car to add an expense for.
  const canAdd = !vehicles.data || vehicles.data.some((vehicle) => !vehicle.isArchived);
  usePageTitle();
  const titleRef = useRef(null);

  return (
    <main className={styles.page}>
      <h1 className={styles.title} ref={titleRef} tabIndex={-1}>
        {APP_NAME}
      </h1>
      {canAdd && (
        <Link className={styles.primaryLink} to={ROUTES.EXPENSE_NEW}>
          {t('new.title')}
        </Link>
      )}
      {/* Once answered, the card is gone: focus goes back to the top of the page, not lost. */}
      <NotificationsPrompt onDone={() => titleRef.current?.focus()} />
      <ReminderList familyId={membership?.family.id} />
      {membership && <HomeSummary membership={membership} />}
      {!isStandalone() && (
        <Link className={styles.link} to={ROUTES.INSTALL}>
          {t('install:homeLink')}
        </Link>
      )}
    </main>
  );
}
