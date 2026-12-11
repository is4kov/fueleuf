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
 * @param {boolean} props.hasMore - more entries can be loaded
 * @param {boolean} props.isLoadingMore - the next page is loading
 * @param {() => void} props.onShowMore - loads the next page
 * @returns {JSX.Element} the list section
 */
export default function HistoryList({ expenses, vehicles, hasMore, isLoadingMore, onShowMore }) {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  const vehicleById = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));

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
