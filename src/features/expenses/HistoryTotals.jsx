import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { formatMoney } from '../../lib/format/formatMoney.js';
import styles from './ExpensesPage.module.css';

/**
 * What each car cost in the period, car by car (there is no total across cars). A car with entries
 * in more than one year also shows its sum per year. Totals are money paid; bonuses spent on fuel
 * show on their own line under the car's total. The category toggle opens the sum per category
 * under each car. Archived cars count too and are marked.
 * @param {object} props
 * @param {import('../../lib/expenses/expenseTotals.js').CarTotal[]} props.cars - totals per car
 * @returns {JSX.Element} the totals section
 */
export default function HistoryTotals({ cars }) {
  const { t, i18n } = useTranslation(NAMESPACES.EXPENSES);
  const language = i18n.resolvedLanguage;
  const [showCategories, setShowCategories] = useState(false);
  const money = (amountMinor, currency) => formatMoney(amountMinor, currency, language);

  return (
    <section className={styles.section} aria-labelledby="history-totals">
      <div className={styles.sectionHeader}>
        <h2 className={styles.sectionTitle} id="history-totals">
          {t('history.totals.title')}
        </h2>
        <Button
          variant="text"
          aria-expanded={showCategories}
          onClick={() => setShowCategories((shown) => !shown)}
        >
          {t(showCategories ? 'history.totals.hideCategories' : 'history.totals.showCategories')}
        </Button>
      </div>
      <ul className={styles.list}>
        {cars.map((car) => (
          <li
            key={car.vehicle.id}
            className={car.vehicle.isArchived ? `${styles.car} ${styles.archivedCar}` : styles.car}
          >
            <p className={styles.carHead}>
              <span className={styles.carName}>{car.vehicle.name}</span>
              {car.vehicle.isArchived && (
                <span className={styles.badge}>{t('history.totals.archived')}</span>
              )}
              <span className={styles.amount}>{money(car.amountMinor, car.currency)}</span>
            </p>
            {car.bonusMinor > 0 && (
              <p className={styles.muted}>
                {t('history.totals.bonus', { amount: money(car.bonusMinor, car.currency) })}
              </p>
            )}
            <p className={styles.muted}>{t('history.totals.entries', { count: car.entryCount })}</p>
            {car.years.length > 1 && (
              <dl className={styles.breakdown} aria-label={t('history.totals.byYear')}>
                {car.years.map((year) => (
                  <div key={year.year} className={styles.breakdownRow}>
                    <dt>{year.year}</dt>
                    <dd>{money(year.amountMinor, car.currency)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {showCategories && (
              <dl className={styles.breakdown} aria-label={t('history.totals.byCategory')}>
                {car.categories.map((category) => (
                  <div key={category.categoryKey} className={styles.breakdownRow}>
                    <dt>{t(`common:expenseCategories.${category.categoryKey}`)}</dt>
                    <dd>{money(category.amountMinor, car.currency)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
