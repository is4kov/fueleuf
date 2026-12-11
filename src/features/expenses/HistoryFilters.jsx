import { useTranslation } from 'react-i18next';

import FormField from '../../components/form/FormField.jsx';
import TextField from '../../components/form/TextField.jsx';
import { HISTORY_PERIODS } from '../../constants/expenses.js';
import { NAMESPACES } from '../../constants/i18n.js';
import styles from './ExpensesPage.module.css';

const PERIOD_ORDER = [
  HISTORY_PERIODS.RECENT_DAYS,
  HISTORY_PERIODS.THIS_MONTH,
  HISTORY_PERIODS.THIS_YEAR,
  HISTORY_PERIODS.ALL_TIME,
  HISTORY_PERIODS.CUSTOM,
];

/**
 * The car and period pickers of the Expenses tab, plus two dates for a custom period. Every change
 * goes straight to the page link, so Back and shared links keep it.
 * @param {object} props
 * @param {import('../../lib/vehicles/vehicleApi.js').Vehicle[]} props.vehicles - the family's cars
 * @param {import('../../lib/expenses/historyFilters.js').HistoryFilters} props.filters - current
 * @param {import('../../lib/expenses/historyFilters.js').DateRange} props.range - days now shown
 * @param {string} props.today - today's ISO date, the latest day to pick
 * @param {boolean} props.isReversed - the custom dates are in the wrong order
 * @param {(changes: Partial<import('../../lib/expenses/historyFilters.js').HistoryFilters>) => void}
 *   props.onChange - applies changed filters
 * @returns {JSX.Element} the pickers
 */
export default function HistoryFilters({ vehicles, filters, range, today, isReversed, onChange }) {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  const active = vehicles.filter((vehicle) => !vehicle.isArchived);
  const archived = vehicles.filter((vehicle) => vehicle.isArchived);
  const carOption = (vehicle) => (
    <option key={vehicle.id} value={vehicle.id}>
      {vehicle.name}
    </option>
  );

  const changePeriod = (period) =>
    // A custom period starts from the days shown so far, so the list does not jump.
    onChange(period === HISTORY_PERIODS.CUSTOM ? { period, ...range } : { period });

  return (
    <div className={styles.filters}>
      <FormField label={t('history.filters.car')}>
        {(control) => (
          <select
            {...control}
            value={filters.carId ?? ''}
            onChange={(event) => onChange({ carId: event.target.value || null })}
          >
            <option value="">{t('history.filters.allCars')}</option>
            {active.map(carOption)}
            {archived.length > 0 && (
              <optgroup label={t('history.filters.archivedCars')}>
                {archived.map(carOption)}
              </optgroup>
            )}
          </select>
        )}
      </FormField>
      <FormField label={t('history.filters.period')}>
        {(control) => (
          <select
            {...control}
            value={filters.period}
            onChange={(event) => changePeriod(event.target.value)}
          >
            {PERIOD_ORDER.map((period) => (
              <option key={period} value={period}>
                {t(`history.filters.periods.${period}`)}
              </option>
            ))}
          </select>
        )}
      </FormField>
      {filters.period === HISTORY_PERIODS.CUSTOM && (
        <div className={styles.dates}>
          <TextField
            label={t('history.filters.from')}
            type="date"
            max={today}
            value={filters.from ?? ''}
            onChange={(event) => onChange({ from: event.target.value || null })}
          />
          <TextField
            label={t('history.filters.to')}
            type="date"
            max={today}
            value={filters.to ?? ''}
            error={isReversed ? t('history.filters.rangeReversed') : undefined}
            onChange={(event) => onChange({ to: event.target.value || null })}
          />
        </div>
      )}
    </div>
  );
}
