import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import Button from '../../components/button/Button.jsx';
import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import { DEFAULT_HISTORY_PERIOD } from '../../constants/expenses.js';
import { MEMBER_ROLES } from '../../constants/family.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { HOME_LATEST_EXPENSES } from '../../constants/limits.js';
import { ROUTES } from '../../constants/routes.js';
import { todayIsoDate } from '../../lib/date/isoDate.js';
import { historyDateRange } from '../../lib/expenses/historyFilters.js';
import { useExpenseHistory, useExpenseTotals } from '../../lib/expenses/useExpenses.js';
import { useMemberDirectory } from '../../lib/family/useFamilyMembers.js';
import { useFuelTypes } from '../../lib/vehicles/useFuelTypes.js';
import { useVehicles } from '../../lib/vehicles/useVehicles.js';
import HomeCars from './HomeCars.jsx';
import HomeEntries from './HomeEntries.jsx';
import styles from './HomePage.module.css';

/** All cars and all days: the first page of the whole history. */
const EVERYTHING = Object.freeze({ vehicleId: null, from: null, to: null });

/**
 * The home summary (#37): what each active car cost lately and the newest entries. A family
 * without cars sees how to get one instead of the car list; with archived cars only, the admin sees
 * just the add-car button. When something fails to load,
 * a message with a retry button takes its place, so the rest of the home screen keeps working.
 * @param {object} props
 * @param {import('../../lib/family/familyApi.js').Membership} props.membership - the user's membership
 * @returns {JSX.Element} the summary
 */
export default function HomeSummary({ membership }) {
  const { t } = useTranslation([NAMESPACES.HOME, NAMESPACES.EXPENSES, NAMESPACES.CARS]);
  const familyId = membership.family.id;
  const vehicles = useVehicles(familyId);
  const members = useMemberDirectory(familyId);
  const fuelTypes = useFuelTypes();
  const range = historyDateRange({ period: DEFAULT_HISTORY_PERIOD }, todayIsoDate());
  const totals = useExpenseTotals(familyId, { vehicleId: null, ...range });
  const history = useExpenseHistory(familyId, EVERYTHING);

  // Data loaded earlier stays on screen when a refresh fails.
  const missing = [vehicles, members, fuelTypes, totals, history].filter((query) => !query.data);
  const failed = missing.filter((query) => query.error);
  if (failed.length > 0) {
    return (
      <div className={styles.section}>
        <FormAlert>{t('expenses:history.loadFailed')}</FormAlert>
        <div>
          <Button variant="secondary" onClick={() => failed.forEach((query) => query.refetch())}>
            {t('expenses:history.retry')}
          </Button>
        </div>
      </div>
    );
  }
  if (missing.length > 0) return <LoadingScreen />;

  const activeCars = vehicles.data.filter((vehicle) => !vehicle.isArchived);
  const latest = history.data.pages[0].expenses.slice(0, HOME_LATEST_EXPENSES);
  const isAdmin = membership.role === MEMBER_ROLES.ADMIN;

  return (
    <>
      {activeCars.length > 0 && <HomeCars vehicles={activeCars} totals={totals.data} />}
      {activeCars.length === 0 && (isAdmin || vehicles.data.length === 0) && (
        <div className={styles.section}>
          {/* Not true for a family whose cars are all archived: its entries below say enough. */}
          {vehicles.data.length === 0 && (
            <p>{t(isAdmin ? 'cars:list.emptyAdmin' : 'cars:list.emptyMember')}</p>
          )}
          {isAdmin && (
            <Link className={styles.primaryLink} to={ROUTES.CAR_NEW}>
              {t('cars:list.add')}
            </Link>
          )}
        </div>
      )}
      {(activeCars.length > 0 || latest.length > 0) && (
        <HomeEntries
          familyId={familyId}
          expenses={latest}
          vehicles={vehicles.data}
          members={members.data}
          fuelTypes={fuelTypes.data}
        />
      )}
    </>
  );
}
