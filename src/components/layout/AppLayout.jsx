import { Car, CirclePlus, House, ReceiptText, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet } from 'react-router';

import { APP_NAME } from '../../constants/app.js';
import { ROUTES } from '../../constants/routes.js';
import { useAuth } from '../../lib/auth/useAuth.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { usePushRefresh } from '../../lib/notifications/usePushRefresh.js';
import RouteNotice from '../feedback/RouteNotice.jsx';
import styles from './AppLayout.module.css';

/**
 * Bottom tabs, in order. Each issue adds the tab of the page it builds (see docs/ROUTES.md).
 * `labelKey` is in the `common` namespace.
 */
const TABS = Object.freeze([
  { to: ROUTES.HOME, labelKey: 'nav.home', Icon: House, end: true },
  { to: ROUTES.EXPENSES, labelKey: 'nav.expenses', Icon: ReceiptText, end: true },
  { to: ROUTES.EXPENSE_NEW, labelKey: 'nav.add', Icon: CirclePlus, end: true },
  { to: ROUTES.CARS, labelKey: 'nav.cars', Icon: Car, end: false },
  { to: ROUTES.SETTINGS, labelKey: 'nav.settings', Icon: Settings, end: false },
]);

/**
 * Layout of the signed-in app: a header with the family name, a confirmation left by the previous
 * page (e.g. `expenses:notices.saved`), the page, and bottom tabs. Keeps this phone's push
 * subscription current (#55).
 * @returns {JSX.Element} the app shell
 */
export default function AppLayout() {
  const { t } = useTranslation();
  const { data: membership } = useMembership();
  const { user } = useAuth();
  usePushRefresh(user?.id);

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <span className={styles.brand}>{APP_NAME}</span>
        <span className={styles.family}>{membership?.family.name}</span>
      </header>
      <div className={styles.content}>
        <RouteNotice />
        <Outlet />
      </div>
      <nav className={styles.tabs} aria-label={t('nav.label')}>
        <ul className={styles.tabList}>
          {TABS.map(({ to, labelKey, Icon, end }) => (
            <li key={to}>
              <NavLink className={styles.tab} to={to} end={end}>
                <Icon aria-hidden="true" size={24} />
                <span>{t(labelKey)}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
