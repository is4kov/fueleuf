import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { DEFAULT_HISTORY_PERIOD } from '../../constants/expenses.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { summarizeTotals } from '../../lib/expenses/expenseTotals.js';
import { writeHistoryFilters } from '../../lib/expenses/historyFilters.js';
import { formatMoney } from '../../lib/format/formatMoney.js';
import styles from './HomePage.module.css';

/**
 * What each car cost over the Expenses tab's default period (no total across cars). Every car is
 * listed, also one without entries. A car opens its expenses for the same period.
 * @param {object} props
 * @param {import('../../lib/vehicles/vehicleApi.js').Vehicle[]} props.vehicles - cars to list, in order
 * @param {import('../../lib/expenses/expenseTotals.js').TotalsRow[]} props.totals - spending in the period
 * @returns {JSX.Element} the section
 */
export default function HomeCars({ vehicles, totals }) {
  const { t, i18n } = useTranslation([NAMESPACES.HOME, NAMESPACES.EXPENSES]);
  // Categories are not shown here, so their order does not matter.
  const totalByCar = new Map(
    summarizeTotals(totals, vehicles, []).map((total) => [total.vehicle.id, total]),
  );
  const money = (amountMinor, currency) =>
    formatMoney(amountMinor, currency, i18n.resolvedLanguage);
  const expensesOf = (carId) => ({
    pathname: ROUTES.EXPENSES,
    search: writeHistoryFilters({ carId, period: DEFAULT_HISTORY_PERIOD }).toString(),
  });

  return (
    <section className={styles.section} aria-labelledby="home-cars">
      <h2 className={styles.sectionTitle} id="home-cars">
        {t('cars.title')}
      </h2>
      <ul className={styles.list}>
        {vehicles.map((vehicle) => {
          const total = totalByCar.get(vehicle.id);
          return (
            <li key={vehicle.id}>
              <Link className={styles.car} to={expensesOf(vehicle.id)}>
                <span className={styles.carHead}>
                  <span className={styles.carName}>{vehicle.name}</span>{' '}
                  {total && (
                    <span className={styles.amount}>
                      {money(total.amountMinor, total.currency)}
                    </span>
                  )}
                </span>{' '}
                {total?.bonusMinor > 0 && (
                  <>
                    <span className={styles.muted}>
                      {t('expenses:history.totals.bonus', {
                        amount: money(total.bonusMinor, total.currency),
                      })}
                    </span>{' '}
                  </>
                )}
                <span className={styles.muted}>
                  {total
                    ? t('expenses:history.totals.entries', { count: total.entryCount })
                    : t('cars.none')}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
