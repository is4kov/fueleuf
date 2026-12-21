import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import ExpenseItem from '../../components/expenses/ExpenseItem.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import styles from './HomePage.module.css';

/**
 * The family's newest expenses, each opening in place like on the Expenses tab, and a link to all
 * of them. Without any expense, one line says so.
 * @param {object} props
 * @param {string} props.familyId - the family
 * @param {import('../../lib/expenses/expenseApi.js').Expense[]} props.expenses - entries to show
 * @param {import('../../lib/vehicles/vehicleApi.js').Vehicle[]} props.vehicles - the family's cars,
 *   archived ones included
 * @param {Map<string, import('../../lib/family/familyApi.js').MemberName>} props.members - names by
 *   account id, former members included
 * @param {import('../../lib/vehicles/vehicleApi.js').FuelType[]} props.fuelTypes - every fuel
 * @returns {JSX.Element} the section
 */
export default function HomeEntries({ familyId, expenses, vehicles, members, fuelTypes }) {
  const { t } = useTranslation([NAMESPACES.HOME, NAMESPACES.EXPENSES]);
  const vehicleById = new Map(vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const fuelUnits = new Map(fuelTypes.map((fuel) => [fuel.key, fuel.unit]));

  return (
    <section className={styles.section} aria-labelledby="home-entries">
      <h2 className={styles.sectionTitle} id="home-entries">
        {t('entries.title')}
      </h2>
      {expenses.length === 0 ? (
        <p className={styles.muted}>{t('expenses:history.empty.none')}</p>
      ) : (
        <>
          <ul className={styles.list}>
            {expenses.map((expense) => (
              <ExpenseItem
                key={expense.id}
                familyId={familyId}
                expense={expense}
                vehicle={vehicleById.get(expense.vehicleId)}
                members={members}
                fuelUnits={fuelUnits}
                returnTo={ROUTES.HOME}
              />
            ))}
          </ul>
          <Link className={styles.link} to={ROUTES.EXPENSES}>
            {t('entries.all')}
          </Link>
        </>
      )}
    </section>
  );
}
