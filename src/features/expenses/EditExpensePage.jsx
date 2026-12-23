import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { generatePath, Link, useLocation, useNavigate, useParams } from 'react-router';

import PhotoViewer from '../../components/expenses/PhotoViewer.jsx';
import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { NOTICES } from '../../constants/notices.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { ROUTES } from '../../constants/routes.js';
import { useAuth } from '../../lib/auth/useAuth.js';
import { deleteExpense, updateExpense } from '../../lib/expenses/expenseApi.js';
import { expenseErrorKey, photoDeleteErrorKey } from '../../lib/expenses/expenseErrorKey.js';
import { useCanChangeExpense } from '../../lib/expenses/useCanChangeExpense.js';
import { useExpense } from '../../lib/expenses/useExpenses.js';
import { canDeleteExpensePhoto } from '../../lib/photos/canDeleteExpensePhoto.js';
import { deleteExpensePhoto, discardExpensePhotos } from '../../lib/photos/expensePhotoApi.js';
import { useExpensePhotos } from '../../lib/photos/useExpensePhotos.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import DeleteExpenseSection from './DeleteExpenseSection.jsx';
import ExpenseForm from './ExpenseForm.jsx';
import ExpenseNotFound from './ExpenseNotFound.jsx';
import styles from './ExpensePages.module.css';
import { EMPTY_EXPENSE_VALUES, toExpenseFormValues } from './expenseSchema.js';
import { useExpenseFormData } from './useExpenseFormData.js';
import PhotoField from './PhotoField.jsx';
import PhotoUploadRetry from './PhotoUploadRetry.jsx';
import { uploadPendingPhotos, usePendingPhotos } from './usePendingPhotos.js';

/**
 * Its author (within 24 hours of adding it) or the admin edits or deletes (soft delete) an expense
 * (#39); anyone else gets a short note instead of the form. Whether the form shows is decided when
 * the page opens, so it does not vanish at the deadline: a late save is refused by the database
 * with a message. An entry of an archived car can still be fixed; it cannot be moved onto another
 * archived car. After saving or deleting, the page goes to `state.returnTo`, or to the expense's
 * car. Stored photos are deleted at once (for good, after a question), by a member only their own
 * ones (#60); new ones upload after the expense is saved, with a retry when some fail.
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
  const canChange = useCanChangeExpense();
  const { user } = useAuth();
  const [openedAt] = useState(() => new Date());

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
  const storedPhotos = useExpensePhotos(familyId, expenseId);
  const photos = usePendingPhotos();
  // Some new photos did not upload after saving: the page offers a retry instead of the form.
  const [hasFailedPhotos, setHasFailedPhotos] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  const [openPhotoIndex, setOpenPhotoIndex] = useState(null);
  /**
   * After an upload: leave when every photo is in, otherwise keep the failed ones for a retry
   * (and say when some were dropped for the limit).
   */
  const afterUpload = ({ failed, limitReached: overLimit }) => {
    if (failed.length === 0 && !overLimit) {
      finish(NOTICES.EXPENSE_SAVED);
      return;
    }
    photos.keepOnly(failed);
    setLimitReached(overLimit);
    setHasFailedPhotos(true);
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.expenses(familyId) });
  };
  const update = useMutation({
    mutationFn: async (values) => {
      await updateExpense(expenseId, values);
      return uploadPendingPhotos(familyId, expenseId, photos.photos);
    },
    onSuccess: afterUpload,
  });
  const retry = useMutation({
    mutationFn: () => uploadPendingPhotos(familyId, expenseId, photos.photos),
    onSuccess: afterUpload,
  });
  /** Gives up on the failed photos: removes what reached the storage, then leaves. */
  const skip = useMutation({
    mutationFn: () => discardExpensePhotos(photos.photos.map((item) => item.key)),
    onSettled: () => finish(NOTICES.EXPENSE_SAVED),
  });
  const removePhoto = useMutation({
    mutationFn: deleteExpensePhoto,
    onSettled: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.expenses(familyId) }),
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
  if (!canChange(entry, openedAt)) {
    return (
      <main className={styles.page}>
        <h1 className={styles.title}>{t('edit.title')}</h1>
        <p>{t('errors.changeClosed')}</p>
        <Link className={styles.link} to={returnTo}>
          {t('edit.back')}
        </Link>
      </main>
    );
  }
  const car = data.vehicles.find((vehicle) => vehicle.id === entry.vehicleId);
  // Active cars, plus the entry's own car if it is archived, so the form can show it.
  const vehicles = data.vehicles.filter(
    (vehicle) => !vehicle.isArchived || vehicle.id === entry.vehicleId,
  );
  const members = data.members.map((member) => ({ value: member.id, label: member.displayName }));
  if (!members.some((member) => member.value === entry.driverMemberId)) {
    members.push({
      value: entry.driverMemberId,
      label: t('form.formerMember', { name: entry.driverName }),
    });
  }
  const isBusy = update.isPending || remove.isPending || removePhoto.isPending;

  if (hasFailedPhotos) {
    return (
      <main className={styles.page}>
        <h1 className={styles.title}>{t('edit.title')}</h1>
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
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('edit.title')}</h1>
      {car?.isArchived && <p className={styles.muted}>{t('edit.archivedCar')}</p>}
      <ExpenseForm
        familyId={familyId}
        vehicles={vehicles}
        categories={data.categories}
        fuelTypes={data.fuelTypes}
        members={members}
        memberId={data.membership.id}
        defaultValues={{
          ...EMPTY_EXPENSE_VALUES,
          ...toExpenseFormValues(entry, i18n.resolvedLanguage),
        }}
        expenseId={expenseId}
        submitLabel={t('edit.submit')}
        pendingLabel={t('edit.saving')}
        isPending={isBusy}
        isBlocked={photos.isPreparing}
        error={update.error && t(expenseErrorKey(update.error))}
        onSubmit={(values) => update.mutate(values)}
      >
        <PhotoField
          stored={storedPhotos.data ?? []}
          pending={photos.photos}
          errors={photos.errors}
          onAdd={photos.add}
          onRemovePending={photos.remove}
          onDeleteStored={(photo) => removePhoto.mutate(photo)}
          canDeleteStored={(photo) =>
            canDeleteExpensePhoto(
              photo,
              entry,
              { userId: user?.id, role: data.membership.role },
              openedAt,
            )
          }
          onOpenStored={setOpenPhotoIndex}
          isBusy={isBusy}
          isAddBlocked={!storedPhotos.isSuccess}
          error={
            storedPhotos.error
              ? t('photos.errors.loadFailed')
              : removePhoto.error
                ? t(photoDeleteErrorKey(removePhoto.error))
                : undefined
          }
        />
      </ExpenseForm>
      {openPhotoIndex !== null && storedPhotos.data && (
        <PhotoViewer
          photos={storedPhotos.data}
          startIndex={openPhotoIndex}
          onClose={() => setOpenPhotoIndex(null)}
        />
      )}
      <DeleteExpenseSection isBusy={isBusy} onDelete={() => remove.mutate()} />
      <FormAlert>{remove.error && t(expenseErrorKey(remove.error))}</FormAlert>
      <Link className={styles.link} to={returnTo}>
        {t('edit.back')}
      </Link>
    </main>
  );
}
