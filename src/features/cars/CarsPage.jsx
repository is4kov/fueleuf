import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import { MEMBER_ROLES } from '../../constants/family.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import { useVehicles } from '../../lib/vehicles/useVehicles.js';
import CarCard from './CarCard.jsx';
import styles from './CarsPage.module.css';

/**
 * The family's cars. Archived (sold) cars sit in a collapsed archive section (with their count) at the end.
 * The admin gets an add-car button.
 * @returns {JSX.Element} the cars page
 */
export default function CarsPage() {
  const { t } = useTranslation(NAMESPACES.CARS);
  usePageTitle(t('title'));
  const { data: membership } = useMembership();
  const vehicles = useVehicles(membership?.family.id);
  const isAdmin = membership?.role === MEMBER_ROLES.ADMIN;

  if (vehicles.error) throw vehicles.error;

  const active = vehicles.data?.filter((vehicle) => !vehicle.isArchived) ?? [];
  const archived = vehicles.data?.filter((vehicle) => vehicle.isArchived) ?? [];

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('title')}</h1>
      {isAdmin && (
        <Link className={styles.primaryLink} to={ROUTES.CAR_NEW}>
          {t('list.add')}
        </Link>
      )}

      {vehicles.isPending ? (
        <LoadingScreen />
      ) : (
        <>
          {active.length === 0 ? (
            <p className={styles.muted}>{t(isAdmin ? 'list.emptyAdmin' : 'list.emptyMember')}</p>
          ) : (
            <ul className={styles.list}>
              {active.map((vehicle) => (
                <CarCard key={vehicle.id} vehicle={vehicle} />
              ))}
            </ul>
          )}

          {archived.length > 0 && (
            <details className={styles.archived}>
              <summary className={styles.archivedSummary}>
                {t('list.archived', { count: archived.length })}
              </summary>
              <p className={styles.muted}>{t('list.archivedHint')}</p>
              <ul className={styles.list}>
                {archived.map((vehicle) => (
                  <CarCard key={vehicle.id} vehicle={vehicle} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </main>
  );
}
