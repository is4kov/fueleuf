import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { useLatestExpenses } from '../../lib/expenses/useExpenses.js';
import { formatDate } from '../../lib/format/formatDate.js';
import { formatKm } from '../../lib/format/formatKm.js';
import { formatMoney } from '../../lib/format/formatMoney.js';
import styles from './CarsPage.module.css';

/**
 * The newest expense of each category of a car (date, odometer, amount and bonuses, if used), in
 * the category order.
 * Display only: the full history is on the Expenses tab. An active car also gets an add-expense link.
 * @param {object} props
 * @param {string} props.familyId - the family
 * @param {import('../../lib/vehicles/vehicleApi.js').Vehicle} props.vehicle - the car
 * @param {string[]} props.categories - category keys, in display order
 * @param {string} props.returnTo - path of the car page, to come back to
 * @returns {JSX.Element} the section
 */
export default function LatestExpenses({ familyId, vehicle, categories, returnTo }) {
  const { t, i18n } = useTranslation(NAMESPACES.CARS);
  const language = i18n.resolvedLanguage;
  const latest = useLatestExpenses(familyId, vehicle.id);

  if (latest.error) throw latest.error;

  const order = (key) => categories.indexOf(key);
  const entries = [...(latest.data ?? [])].sort(
    (a, b) => order(a.categoryKey) - order(b.categoryKey),
  );

  return (
    <section className={styles.section} aria-labelledby="car-latest">
      <h2 className={styles.sectionTitle} id="car-latest">
        {t('latest.title')}
      </h2>
      {latest.isPending ? (
        <p className={styles.muted}>{t('common:loading')}</p>
      ) : entries.length === 0 ? (
        <p className={styles.muted}>{t('latest.empty')}</p>
      ) : (
        <ul className={styles.list}>
          {entries.map((entry) => (
            <li key={entry.id}>
              <div className={styles.entry}>
                <span className={styles.entryCategory}>
                  {t(`common:expenseCategories.${entry.categoryKey}`)}
                </span>
                <span className={styles.entryFacts}>
                  <span>{formatDate(entry.expenseDate, language)}</span>
                  {entry.odometerKm !== null && (
                    <span>
                      {entry.odometerIsApprox
                        ? t('common:approx', { value: formatKm(entry.odometerKm, language) })
                        : formatKm(entry.odometerKm, language)}
                    </span>
                  )}
                  <span>
                    {entry.isFree
                      ? t('expenses:history.item.free')
                      : formatMoney(entry.amountMinor, entry.currency, language)}
                  </span>
                  {entry.bonusMinor !== null && entry.bonusMinor !== undefined && (
                    <span>
                      {t('expenses:history.item.bonusLine', {
                        amount: formatMoney(entry.bonusMinor, entry.currency, language),
                      })}
                    </span>
                  )}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {!vehicle.isArchived && (
        <div className={styles.actions}>
          <Link
            className={styles.primaryLink}
            to={{ pathname: ROUTES.EXPENSE_NEW, search: `?car=${vehicle.id}` }}
            state={{ returnTo }}
          >
            {t('latest.add')}
          </Link>
        </div>
      )}
    </section>
  );
}
