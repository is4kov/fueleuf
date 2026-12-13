import { useTranslation } from 'react-i18next';
import { Link, useLocation, useSearchParams } from 'react-router';

import Button from '../../components/button/Button.jsx';
import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import { HISTORY_PERIODS } from '../../constants/expenses.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { todayIsoDate } from '../../lib/date/isoDate.js';
import { summarizeTotals } from '../../lib/expenses/expenseTotals.js';
import {
  historyDateRange,
  isRangeReversed,
  readHistoryFilters,
  writeHistoryFilters,
} from '../../lib/expenses/historyFilters.js';
import {
  useExpenseCategories,
  useExpenseHistory,
  useExpenseTotals,
} from '../../lib/expenses/useExpenses.js';
import { useMemberDirectory } from '../../lib/family/useFamilyMembers.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import { useFuelTypes } from '../../lib/vehicles/useFuelTypes.js';
import { useVehicles } from '../../lib/vehicles/useVehicles.js';
import styles from './ExpensesPage.module.css';
import HistoryFilters from './HistoryFilters.jsx';
import HistoryList from './HistoryList.jsx';
import HistoryTotals from './HistoryTotals.jsx';

/**
 * The Expenses tab: pick a car (or all) and a period (last 30 days by default), see what each car
 * cost and the entries, newest first. The choice lives in the page link (`?car=&period=&from=&to=`).
 * @returns {JSX.Element} the expenses page
 */
export default function ExpensesPage() {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  usePageTitle(t('history.title'));
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: membership } = useMembership();
  const familyId = membership?.family.id;
  const vehicles = useVehicles(familyId);
  const categories = useExpenseCategories();
  const members = useMemberDirectory(familyId);
  const fuelTypes = useFuelTypes();
  const { pathname, search } = useLocation();

  const linkFilters = readHistoryFilters(searchParams);
  // A link to a car the family no longer has shows all cars.
  const isKnownCar = !vehicles.data || vehicles.data.some((car) => car.id === linkFilters.carId);
  const filters = { ...linkFilters, carId: isKnownCar ? linkFilters.carId : null };
  const today = todayIsoDate();
  const range = historyDateRange(filters, today);
  const isReversed = isRangeReversed(range);
  const query = { vehicleId: filters.carId, from: range.from, to: range.to };
  // Dates in the wrong order load nothing: the date field explains why.
  const queryFamilyId = isReversed ? undefined : familyId;
  const totals = useExpenseTotals(queryFamilyId, query);
  const history = useExpenseHistory(queryFamilyId, query);

  const changeFilters = (changes) =>
    setSearchParams(writeHistoryFilters({ ...filters, ...changes }), { replace: true });

  const setup = [vehicles, categories, members, fuelTypes];
  const setupError = setup.find((query) => query.error)?.error;
  if (setupError) throw setupError;
  if (setup.some((query) => query.isPending)) return <LoadingScreen />;

  const isUnfiltered = !filters.carId && filters.period === HISTORY_PERIODS.ALL_TIME;

  const renderResults = () => {
    if (isReversed) return null;
    if (totals.error || history.error) {
      return (
        <div className={styles.listSection}>
          <FormAlert>{t('history.loadFailed')}</FormAlert>
          <div className={styles.actions}>
            <Button
              variant="secondary"
              onClick={() => {
                totals.refetch();
                history.refetch();
              }}
            >
              {t('history.retry')}
            </Button>
          </div>
        </div>
      );
    }
    if (totals.isPending || history.isPending) return <LoadingScreen />;
    if (totals.data.length === 0) {
      return (
        <div className={styles.listSection}>
          <p className={styles.muted}>
            {t(isUnfiltered ? 'history.empty.none' : 'history.empty.filtered')}
          </p>
          <div className={styles.actions}>
            {isUnfiltered ? (
              <Link className={styles.primaryLink} to={ROUTES.EXPENSE_NEW}>
                {t('history.empty.add')}
              </Link>
            ) : (
              <Button
                variant="secondary"
                onClick={() => changeFilters({ carId: null, period: HISTORY_PERIODS.ALL_TIME })}
              >
                {t('history.empty.showAll')}
              </Button>
            )}
          </div>
        </div>
      );
    }
    // While new filters load, the previous results stay on screen: mark and dim them as outdated.
    const isOutdated = totals.isPlaceholderData || history.isPlaceholderData;
    return (
      <div
        className={isOutdated ? `${styles.results} ${styles.outdated}` : styles.results}
        aria-busy={isOutdated}
      >
        <HistoryTotals cars={summarizeTotals(totals.data, vehicles.data, categories.data)} />
        <HistoryList
          familyId={familyId}
          expenses={history.data.pages.flatMap((page) => page.expenses)}
          vehicles={vehicles.data}
          members={members.data}
          fuelTypes={fuelTypes.data}
          returnTo={`${pathname}${search}`}
          hasMore={history.hasNextPage}
          isLoadingMore={history.isFetchingNextPage}
          onShowMore={() => history.fetchNextPage()}
        />
      </div>
    );
  };

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('history.title')}</h1>
      <HistoryFilters
        vehicles={vehicles.data}
        filters={filters}
        range={range}
        today={today}
        isReversed={isReversed}
        onChange={changeFilters}
      />
      {renderResults()}
    </main>
  );
}
