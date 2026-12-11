import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';

import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import { MEMBER_ROLES } from '../../constants/family.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { NOTICES } from '../../constants/notices.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { ROUTES } from '../../constants/routes.js';
import { STORAGE_KEYS } from '../../constants/storage.js';
import { createExpense } from '../../lib/expenses/expenseApi.js';
import { expenseErrorKey } from '../../lib/expenses/expenseErrorKey.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import ExpenseForm from './ExpenseForm.jsx';
import styles from './ExpensePages.module.css';
import { newExpenseValues } from './newExpenseValues.js';
import { useExpenseFormData } from './useExpenseFormData.js';

/**
 * Any member adds an expense for any active car of the family. `?car=<id>` picks the car.
 * The navigation state may carry `returnTo` (where to go after saving; home by default) and
 * `draft` (values known in advance, e.g. read from a receipt photo later, #13).
 * @returns {JSX.Element} the new expense page
 */
export default function NewExpensePage() {
  const { t, i18n } = useTranslation(NAMESPACES.EXPENSES);
  usePageTitle(t('new.title'));
  const { state } = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const data = useExpenseFormData();
  const familyId = data.membership?.family.id;
  const returnTo = state?.returnTo ?? ROUTES.HOME;

  const create = useMutation({
    mutationFn: (values) => createExpense(familyId, values),
    onSuccess: async (_, values) => {
      localStorage.setItem(STORAGE_KEYS.LAST_CAR, values.vehicleId);
      await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.expenses(familyId) });
      navigate(returnTo, { replace: true, state: { notice: NOTICES.EXPENSE_SAVED } });
    },
  });

  if (data.error) throw data.error;

  const activeVehicles = data.vehicles.filter((vehicle) => !vehicle.isArchived);

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('new.title')}</h1>
      {data.isPending ? (
        <LoadingScreen />
      ) : activeVehicles.length === 0 ? (
        <NoCars isAdmin={data.membership?.role === MEMBER_ROLES.ADMIN} />
      ) : (
        <ExpenseForm
          familyId={familyId}
          vehicles={activeVehicles}
          categories={data.categories}
          fuelTypes={data.fuelTypes}
          drivers={data.members.map((member) => ({
            value: member.id,
            label: member.displayName,
          }))}
          defaultValues={newExpenseValues({
            activeVehicles,
            carId: searchParams.get('car'),
            lastCarId: localStorage.getItem(STORAGE_KEYS.LAST_CAR),
            memberId: data.membership.id,
            draft: state?.draft,
            language: i18n.resolvedLanguage,
          })}
          submitLabel={t('new.submit')}
          pendingLabel={t('new.saving')}
          isPending={create.isPending}
          error={create.error && t(expenseErrorKey(create.error))}
          onSubmit={(values) => create.mutate(values)}
        />
      )}
      <Link className={styles.link} to={returnTo}>
        {t('new.cancel')}
      </Link>
    </main>
  );
}

/**
 * Shown instead of the form when the family has no active car.
 * @param {{ isAdmin: boolean }} props - the admin gets a link to add a car
 * @returns {JSX.Element} the message
 */
function NoCars({ isAdmin }) {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  if (!isAdmin) return <p>{t('new.noCarsMember')}</p>;
  return (
    <>
      <p>{t('new.noCarsAdmin')}</p>
      <Link className={styles.primaryLink} to={ROUTES.CAR_NEW}>
        {t('new.addCar')}
      </Link>
    </>
  );
}
