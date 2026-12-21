import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import ExpenseItem from '../../components/expenses/ExpenseItem.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import styles from './ExpensesPage.module.css';

/**
 * The entries of the period, newest first, a page at a time with a show-more button. The button stays
 * focusable while the next page loads (`aria-disabled`), and focus then moves to the first new
 * entry, so keyboard and screen reader users do not lose their place when the button goes away.
 * @param {object} props
 * @param {string} props.familyId - the family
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
  familyId,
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
  const listRef = useRef(null);
  /** Index of the first entry the last "Show more" asked for, until it has arrived. */
  const awaitedIndex = useRef(null);

  useEffect(() => {
    const index = awaitedIndex.current;
    if (index === null || expenses.length <= index) return;
    listRef.current?.children[index]?.querySelector('summary')?.focus();
    awaitedIndex.current = null;
  }, [expenses.length]);

  const showMore = () => {
    if (isLoadingMore) return;
    awaitedIndex.current = expenses.length;
    onShowMore();
  };

  return (
    <section className={styles.listSection} aria-labelledby="history-list">
      <h2 className={styles.sectionTitle} id="history-list">
        {t('history.list.title')}
      </h2>
      <ul className={styles.list} ref={listRef}>
        {expenses.map((expense) => (
          <ExpenseItem
            key={expense.id}
            familyId={familyId}
            expense={expense}
            vehicle={vehicleById.get(expense.vehicleId)}
            members={members}
            fuelUnits={fuelUnits}
            returnTo={returnTo}
          />
        ))}
      </ul>
      {hasMore && (
        <Button variant="secondary" aria-disabled={isLoadingMore} onClick={showMore}>
          {t(isLoadingMore ? 'history.list.loadingMore' : 'history.list.showMore')}
        </Button>
      )}
    </section>
  );
}
