import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { generatePath, Link, useNavigate, useParams } from 'react-router';

import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { ROUTES } from '../../constants/routes.js';
import { useFamilyMembers } from '../../lib/family/useFamilyMembers.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import { useFuelTypes } from '../../lib/vehicles/useFuelTypes.js';
import { useVehicle } from '../../lib/vehicles/useVehicles.js';
import { setVehicleArchived, updateVehicle } from '../../lib/vehicles/vehicleApi.js';
import { DRIVER_LIST_CHANGED_HINT, vehicleErrorKey } from '../../lib/vehicles/vehicleErrorKey.js';
import ArchiveSection from './ArchiveSection.jsx';
import CarForm from './CarForm.jsx';
import CarNotFound from './CarNotFound.jsx';
import { toCarFormValues } from './carSchema.js';
import { toDriverOptions } from './driverOptions.js';
import styles from './CarsPage.module.css';

/**
 * The admin edits a car and its fuels, archives a sold car or restores it.
 * Saving goes back to the car's page; archiving goes to the list, so it waits for unsaved changes.
 * @returns {JSX.Element} the edit car page
 */
export default function EditCarPage() {
  const { t } = useTranslation(NAMESPACES.CARS);
  usePageTitle(t('edit.title'));
  const { carId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: membership } = useMembership();
  const familyId = membership?.family.id;
  const vehicle = useVehicle(familyId, carId);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const fuelTypes = useFuelTypes();
  const members = useFamilyMembers(familyId);
  const carPath = generatePath(ROUTES.CAR, { carId });
  const refreshVehicles = () =>
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.vehicles(familyId) });
  // Reminders carry the car's name, and an archived car has none.
  queryClient.invalidateQueries({ queryKey: QUERY_KEYS.openReminders(familyId) });
  const refreshMembers = () =>
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.familyMembers(familyId) });

  const update = useMutation({
    mutationFn: (values) => updateVehicle(carId, values),
    onSuccess: async () => {
      await refreshVehicles();
      navigate(carPath);
    },
    onError: (error) => {
      // A ticked driver left the family meanwhile: refresh the list so the admin can tick again.
      if (error?.hint === DRIVER_LIST_CHANGED_HINT) refreshMembers();
    },
  });
  const archive = useMutation({
    mutationFn: (isArchived) => setVehicleArchived(carId, isArchived),
    onSuccess: async (_, isArchived) => {
      await refreshVehicles();
      if (isArchived) navigate(ROUTES.CARS);
    },
  });

  const loadError = vehicle.error ?? fuelTypes.error ?? members.error;
  if (loadError) throw loadError;
  if (vehicle.isPending || fuelTypes.isPending || members.isPending) return <LoadingScreen />;
  if (!vehicle.data) return <CarNotFound />;

  // An archived car keeps its drivers as they are; it gets every active member when restored.
  const isArchived = vehicle.data.isArchived;
  const memberIds = members.data.map((member) => member.id);

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('edit.title')}</h1>
      <CarForm
        // Restoring the car on this page adds the drivers section: start the form again with them.
        key={isArchived ? 'archived' : 'active'}
        fuelTypes={fuelTypes.data}
        drivers={isArchived ? undefined : toDriverOptions(members.data)}
        defaultValues={toCarFormValues(vehicle.data, isArchived ? undefined : memberIds)}
        submitLabel={t('edit.submit')}
        pendingLabel={t('edit.saving')}
        isPending={update.isPending}
        error={update.error && t(vehicleErrorKey(update.error))}
        onSubmit={(values) => update.mutate(values)}
        onDirtyChange={setHasUnsavedChanges}
      />
      <ArchiveSection
        vehicle={vehicle.data}
        isBusy={archive.isPending || update.isPending}
        hasUnsavedChanges={hasUnsavedChanges}
        onChange={(isArchived) => archive.mutate(isArchived)}
      />
      <FormAlert>{archive.error && t(vehicleErrorKey(archive.error))}</FormAlert>
      <Link className={styles.link} to={carPath}>
        {t('edit.back')}
      </Link>
    </main>
  );
}
