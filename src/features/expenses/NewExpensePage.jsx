import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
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
import { notifyNewExpense } from '../../lib/notifications/pushApi.js';
import { discardExpensePhotos } from '../../lib/photos/expensePhotoApi.js';
import { expenseErrorKey } from '../../lib/expenses/expenseErrorKey.js';
import { useOpenReminders } from '../../lib/reminders/useReminders.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import ExpenseForm from './ExpenseForm.jsx';
import styles from './ExpensePages.module.css';
import { newExpenseValues } from './newExpenseValues.js';
import PhotoField from './PhotoField.jsx';
import PhotoUploadRetry from './PhotoUploadRetry.jsx';
import { uploadPendingPhotos, usePendingPhotos } from './usePendingPhotos.js';
import { usePhotoReading } from './usePhotoReading.js';
import { useExpenseFormData } from './useExpenseFormData.js';

/**
 * Any member adds an expense for any active car of the family. `?car=<id>` picks the car.
 * The navigation state may carry `returnTo` (where to go after saving; home by default) and
 * `draft` (values known in advance).
 * Picked photos are read on the phone (receipt QR code and text, dashboard odometer); what they
 * show fills the empty fields, each marked "from photo" for checking. Picked photos upload right after the expense is saved. If some fail, the expense stays saved and
 * the page offers to try them again or to go on without them.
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
  // Only for the note that an entry clears a reminder: the form works without it.
  const reminders = useOpenReminders(familyId);

  const photos = usePendingPhotos();
  const reading = usePhotoReading(photos.photos);
  // The new expense, once saved, while some of its photos still need uploading.
  const [savedId, setSavedId] = useState(null);
  const [limitReached, setLimitReached] = useState(false);

  const finish = () =>
    navigate(returnTo, { replace: true, state: { notice: NOTICES.EXPENSE_SAVED } });
  /**
   * After an upload: leave when every photo is in, otherwise keep the failed ones for a retry
   * (and say when some were dropped for the limit).
   */
  const afterUpload = async (expenseId, { failed, limitReached: overLimit }) => {
    await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.expenses(familyId) });
    if (failed.length === 0 && !overLimit) {
      finish();
      return;
    }
    photos.keepOnly(failed);
    setLimitReached(overLimit);
    setSavedId(expenseId);
  };
  const create = useMutation({
    mutationFn: async (values) => {
      const expenseId = await createExpense(familyId, values);
      // Tells the car's other drivers (#55); never waited for and never fails the save.
      notifyNewExpense(expenseId);
      localStorage.setItem(STORAGE_KEYS.LAST_CAR, values.vehicleId);
      return { expenseId, result: await uploadPendingPhotos(familyId, expenseId, photos.photos) };
    },
    onSuccess: ({ expenseId, result }) => afterUpload(expenseId, result),
  });
  const retry = useMutation({
    mutationFn: () => uploadPendingPhotos(familyId, savedId, photos.photos),
    onSuccess: (result) => afterUpload(savedId, result),
  });
  /** Gives up on the failed photos: removes what reached the storage, then leaves. */
  const skip = useMutation({
    mutationFn: () => discardExpensePhotos(photos.photos.map((item) => item.key)),
    onSettled: finish,
  });

  if (data.error) throw data.error;

  const activeVehicles = data.vehicles.filter((vehicle) => !vehicle.isArchived);

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('new.title')}</h1>
      {savedId ? (
        <PhotoUploadRetry
          pending={photos.photos}
          limitReached={limitReached}
          onRemove={(key) => {
            photos.remove(key);
            discardExpensePhotos([key]);
          }}
          isPending={retry.isPending || skip.isPending}
          onRetry={() => retry.mutate()}
          onSkip={() => skip.mutate()}
        />
      ) : data.isPending ? (
        <LoadingScreen />
      ) : activeVehicles.length === 0 ? (
        <NoCars isAdmin={data.membership?.role === MEMBER_ROLES.ADMIN} />
      ) : (
        <ExpenseForm
          familyId={familyId}
          vehicles={activeVehicles}
          categories={data.categories}
          fuelTypes={data.fuelTypes}
          members={data.members.map((member) => ({
            value: member.id,
            label: member.displayName,
          }))}
          memberId={data.membership.id}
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
          isBlocked={photos.isPreparing}
          photoValues={reading.values}
          openReminders={reminders.data}
          error={create.error && t(expenseErrorKey(create.error))}
          onSubmit={(values) => create.mutate(values)}
        >
          <PhotoField
            pending={photos.photos}
            errors={photos.errors}
            onAdd={photos.add}
            onRemovePending={photos.remove}
            isBusy={create.isPending}
            readingNotes={reading.notes}
          />
        </ExpenseForm>
      )}
      {!savedId && (
        <Link className={styles.link} to={returnTo}>
          {t('new.cancel')}
        </Link>
      )}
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
