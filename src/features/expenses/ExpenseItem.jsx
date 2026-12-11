import { useTranslation } from 'react-i18next';

import { NAMESPACES } from '../../constants/i18n.js';
import { formatDate } from '../../lib/format/formatDate.js';
import { formatMoney } from '../../lib/format/formatMoney.js';
import styles from './ExpensesPage.module.css';

/**
 * One entry of the history list: date, category, car, amount and driver.
 * @param {object} props
 * @param {import('../../lib/expenses/expenseApi.js').Expense} props.expense - the entry
 * @param {import('../../lib/vehicles/vehicleApi.js').Vehicle | undefined} props.vehicle - its car
 * @returns {JSX.Element} the list item
 */
export default function ExpenseItem({ expense, vehicle }) {
  const { t, i18n } = useTranslation(NAMESPACES.EXPENSES);
  const language = i18n.resolvedLanguage;

  return (
    <li className={styles.item}>
      <div className={styles.itemSummary}>
        <span className={styles.itemTitle}>
          {t(`common:expenseCategories.${expense.categoryKey}`)}
          <span className={styles.amount}>
            {formatMoney(expense.amountKop, expense.currency, language)}
          </span>
        </span>
        <span className={styles.itemFacts}>
          <span>{formatDate(expense.expenseDate, language)}</span>
          <span>{vehicle?.name}</span>
          <span>{expense.driverName}</span>
        </span>
      </div>
    </li>
  );
}
