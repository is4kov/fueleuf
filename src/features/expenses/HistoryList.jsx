import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import ExpenseItem from './ExpenseItem.jsx';
import styles from './ExpensesPage.module.css';

/**
 * The entries of the period, newest first, a page at a time with "Show more".
 * @param {object} props
 * @param {import('../../lib/expenses/expenseApi.js').Expense[]} props.expenses - entries loaded
 * @param {import('../../lib/vehicles/vehicleApi.js').Vehicle[]} props.vehicles - the family's cars
 * @param {Map<string, import('../../lib/family/familyApi.js').MemberName>} props.members - names by
 *   account id, former members included
 * @param {import('../../lib/vehicles/vehicleApi.js').FuelType[]} props.fuelTypes - every fuel
 * @param {string} props.returnTo - path of the page with its filters, where editing comes back to
 * @param {boolean} props.hasMore - more entries can be loaded
 * @param {boolean} props.isLoadingMore - the next page is loading
 * @param {() => void} props.onShowMore - loads the next page
 * @returns {JSX.Element} the list section
 */
export default function HistoryList({
  expenses,
  vehicles,
  members,
  fuelTypes,
  returnTo,
  hasMore,
  isLoadingMore,
  onShowMore,
}) {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  const vehicleById = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const fuelUnits = new Map(fuelTypes.map((fuel) => [fuel.key, fuel.unit]));

  return (
    <section className={styles.listSection} aria-labelledby="history-list">
      <h2 className={styles.sectionTitle} id="history-list">
        {t('history.list.title')}
      </h2>
      <ul className={styles.list}>
        {expenses.map((expense) => (
          <ExpenseItem
            key={expense.id}
            expense={expense}
            vehicle={vehicleById.get(expense.vehicleId)}
            members={members}
            fuelUnits={fuelUnits}
            returnTo={returnTo}
          />
        ))}
      </ul>
      {hasMore && (
        <Button variant="secondary" disabled={isLoadingMore} onClick={onShowMore}>
          {t(isLoadingMore ? 'history.list.loadingMore' : 'history.list.showMore')}
        </Button>
      )}
    </section>
  );
}
