import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';

import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { ROUTES } from '../../constants/routes.js';
import { useFamilyMembers } from '../../lib/family/useFamilyMembers.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import { useFuelTypes } from '../../lib/vehicles/useFuelTypes.js';
import { createVehicle } from '../../lib/vehicles/vehicleApi.js';
import { DRIVER_LIST_CHANGED_HINT, vehicleErrorKey } from '../../lib/vehicles/vehicleErrorKey.js';
import CarForm from './CarForm.jsx';
import { toDriverOptions } from './driverOptions.js';
import { newCarFormValues } from './carSchema.js';
import styles from './CarsPage.module.css';

/** Where onboarding goes after the car step, and the state that keeps it in onboarding mode. */
const ONBOARDING_NEXT = Object.freeze({
  to: ROUTES.FAMILY_INVITE,
  state: { fromOnboarding: true },
});

/**
 * The admin adds a car. Onboarding opens it right after the family is created
 * (`state.fromOnboarding`) as the "first car" step, with a skip link; both lead to the invite step.
 * @returns {JSX.Element} the new car page
 */
export default function NewCarPage() {
  const { t } = useTranslation(NAMESPACES.CARS);
  const fromOnboarding = Boolean(useLocation().state?.fromOnboarding);
  const title = t(fromOnboarding ? 'onboarding.title' : 'new.title');
  usePageTitle(title);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: membership } = useMembership();
  const familyId = membership?.family.id;
  const fuelTypes = useFuelTypes();
  const members = useFamilyMembers(familyId);

  const create = useMutation({
    mutationFn: (values) => createVehicle(familyId, values),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.vehicles(familyId) });
      if (fromOnboarding)
        navigate(ONBOARDING_NEXT.to, { replace: true, state: ONBOARDING_NEXT.state });
      else navigate(ROUTES.CARS);
    },
    onError: (error) => {
      // A ticked driver left the family meanwhile: refresh the list so the admin can tick again.
      if (error?.hint === DRIVER_LIST_CHANGED_HINT)
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.familyMembers(familyId) });
    },
  });

  const loadError = fuelTypes.error ?? members.error;
  if (loadError) throw loadError;

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{title}</h1>
      {fromOnboarding && <p>{t('onboarding.lead')}</p>}
      {fuelTypes.isPending || members.isPending ? (
        <LoadingScreen />
      ) : (
        <CarForm
          fuelTypes={fuelTypes.data}
          drivers={toDriverOptions(members.data)}
          defaultValues={newCarFormValues(members.data.map((member) => member.id))}
          submitLabel={t('new.submit')}
          pendingLabel={t('new.saving')}
          isPending={create.isPending}
          error={create.error && t(vehicleErrorKey(create.error))}
          onSubmit={(values) => create.mutate(values)}
        />
      )}
      {fromOnboarding ? (
        <Link className={styles.link} to={ONBOARDING_NEXT.to} state={ONBOARDING_NEXT.state} replace>
          {t('onboarding.skip')}
        </Link>
      ) : (
        <Link className={styles.link} to={ROUTES.CARS}>
          {t('new.back')}
        </Link>
      )}
    </main>
  );
}
