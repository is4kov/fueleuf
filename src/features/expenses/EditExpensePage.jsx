import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { generatePath, Link, useLocation, useNavigate, useParams } from 'react-router';

import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { NOTICES } from '../../constants/notices.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { ROUTES } from '../../constants/routes.js';
import { deleteExpense, updateExpense } from '../../lib/expenses/expenseApi.js';
import { expenseErrorKey } from '../../lib/expenses/expenseErrorKey.js';
import { useExpense } from '../../lib/expenses/useExpenses.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import DeleteExpenseSection from './DeleteExpenseSection.jsx';
import ExpenseForm from './ExpenseForm.jsx';
import ExpenseNotFound from './ExpenseNotFound.jsx';
import styles from './ExpensePages.module.css';
import { EMPTY_EXPENSE_VALUES, toExpenseFormValues } from './expenseSchema.js';
import { useExpenseFormData } from './useExpenseFormData.js';

/**
 * Any member edits or deletes (soft delete) an expense. An entry of an archived car can still be
 * fixed; it cannot be moved onto another archived car. After saving or deleting, the page goes to
 * `state.returnTo`, or to the expense's car.
 * @returns {JSX.Element} the edit expense page
 */
export default function EditExpensePage() {
  const { t, i18n } = useTranslation(NAMESPACES.EXPENSES);
  usePageTitle(t('edit.title'));
  const { expenseId } = useParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const data = useExpenseFormData();
  const familyId = data.membership?.family.id;
  const expense = useExpense(familyId, expenseId);

  const returnTo =
    state?.returnTo ??
    (expense.data ? generatePath(ROUTES.CAR, { carId: expense.data.vehicleId }) : ROUTES.HOME);
  /**
   * Leaves with a confirmation, then refreshes every expense query. Leaving first keeps a deleted
   * expense from showing "not found" while the queries reload.
   */
  const finish = (notice) => {
    navigate(returnTo, { replace: true, state: { notice } });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.expenses(familyId) });
  };
  const update = useMutation({
    mutationFn: (values) => updateExpense(expenseId, values),
    onSuccess: () => finish(NOTICES.EXPENSE_SAVED),
  });
  const remove = useMutation({
    mutationFn: () => deleteExpense(expenseId),
    onSuccess: () => finish(NOTICES.EXPENSE_DELETED),
  });

  const loadError = data.error ?? expense.error;
  if (loadError) throw loadError;
  if (data.isPending || expense.isPending) return <LoadingScreen />;
  if (!expense.data) return <ExpenseNotFound />;

  const entry = expense.data;
  const car = data.vehicles.find((vehicle) => vehicle.id === entry.vehicleId);
  // Active cars, plus the entry's own car if it is archived, so the form can show it.
  const vehicles = data.vehicles.filter(
    (vehicle) => !vehicle.isArchived || vehicle.id === entry.vehicleId,
  );
  const drivers = data.members.map((member) => ({ value: member.id, label: member.displayName }));
  if (!drivers.some((driver) => driver.value === entry.driverMemberId)) {
    drivers.push({
      value: entry.driverMemberId,
      label: t('form.formerMember', { name: entry.driverName }),
    });
  }
  const isBusy = update.isPending || remove.isPending;

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('edit.title')}</h1>
      {car?.isArchived && <p className={styles.muted}>{t('edit.archivedCar')}</p>}
      <ExpenseForm
        familyId={familyId}
        vehicles={vehicles}
        categories={data.categories}
        fuelTypes={data.fuelTypes}
        drivers={drivers}
        defaultValues={{
          ...EMPTY_EXPENSE_VALUES,
          ...toExpenseFormValues(entry, i18n.resolvedLanguage),
        }}
        expenseId={expenseId}
        submitLabel={t('edit.submit')}
        pendingLabel={t('edit.saving')}
        isPending={isBusy}
        error={update.error && t(expenseErrorKey(update.error))}
        onSubmit={(values) => update.mutate(values)}
      />
      <DeleteExpenseSection isBusy={isBusy} onDelete={() => remove.mutate()} />
      <FormAlert>{remove.error && t(expenseErrorKey(remove.error))}</FormAlert>
      <Link className={styles.link} to={returnTo}>
        {t('edit.back')}
      </Link>
    </main>
  );
}
