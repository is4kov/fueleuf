import { useTranslation } from 'react-i18next';
import { generatePath, Link, useParams } from 'react-router';

import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import ReminderList from '../../components/reminders/ReminderList.jsx';
import { MEMBER_ROLES } from '../../constants/family.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { useExpenseCategories } from '../../lib/expenses/useExpenses.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { formatKm } from '../../lib/format/formatKm.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import { useVehicle } from '../../lib/vehicles/useVehicles.js';
import CarNotFound from './CarNotFound.jsx';
import styles from './CarsPage.module.css';
import FuelConsumption from './FuelConsumption.jsx';
import FuelList from './FuelList.jsx';
import LatestExpenses from './LatestExpenses.jsx';

/**
 * One car: its due reminders, the newest expense of each category (each opens for editing), an add-expense link,
 * its fuel consumption, fuels and details. The admin gets an edit link. Empty optional fields are left out.
 * @returns {JSX.Element} the car page
 */
export default function CarPage() {
  const { t, i18n } = useTranslation(NAMESPACES.CARS);
  const { carId } = useParams();
  const { data: membership } = useMembership();
  const vehicle = useVehicle(membership?.family.id, carId);
  const categories = useExpenseCategories();
  usePageTitle(vehicle.data?.name ?? t('title'));

  const loadError = vehicle.error ?? categories.error;
  if (loadError) throw loadError;
  if (vehicle.isPending || categories.isPending) return <LoadingScreen />;
  if (!vehicle.data) return <CarNotFound />;

  const car = vehicle.data;
  const isAdmin = membership?.role === MEMBER_ROLES.ADMIN;
  const rows = [
    ['details.make', car.make],
    ['details.model', car.model],
    ['details.year', car.year],
    ['details.plate', car.plate],
    ['details.initialOdometer', formatKm(car.initialOdometerKm, i18n.resolvedLanguage)],
  ].filter(([, value]) => value !== null && value !== '');

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{car.name}</h1>
      {car.isArchived && <p className={styles.muted}>{t('details.archived')}</p>}

      <ReminderList familyId={membership.family.id} vehicleId={car.id} />
      <LatestExpenses
        familyId={membership.family.id}
        vehicle={car}
        categories={categories.data}
        returnTo={generatePath(ROUTES.CAR, { carId })}
      />

      <FuelConsumption familyId={membership.family.id} vehicle={car} />

      <section className={styles.section} aria-labelledby="car-fuels">
        <h2 className={styles.sectionTitle} id="car-fuels">
          {t('details.fuelTypes')}
        </h2>
        <FuelList fuelTypes={car.fuelTypes} />
      </section>

      <dl className={styles.details}>
        {rows.map(([labelKey, value]) => (
          <div key={labelKey} className={styles.detailsRow}>
            <dt>{t(labelKey)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      <div className={styles.actions}>
        {isAdmin && (
          <Link className={styles.primaryLink} to={generatePath(ROUTES.CAR_EDIT, { carId })}>
            {t('details.edit')}
          </Link>
        )}
        <Link className={styles.link} to={ROUTES.CARS}>
          {t('details.back')}
        </Link>
      </div>
    </main>
  );
}
