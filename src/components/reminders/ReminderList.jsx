import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { NAMESPACES } from '../../constants/i18n.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { todayIsoDate } from '../../lib/date/isoDate.js';
import { dueReminders } from '../../lib/reminders/dueReminders.js';
import { dismissReminder } from '../../lib/reminders/reminderApi.js';
import { useOpenReminders, useReminderSettings } from '../../lib/reminders/useReminders.js';
import FormAlert from '../form/FormAlert.jsx';
import ReminderItem from './ReminderItem.jsx';
import styles from './ReminderList.module.css';

/**
 * The reminders that are due soon or overdue, each with a dismiss action. Takes no space while
 * there are none. A failed load shows a message and never blocks the page around it.
 * @param {object} props
 * @param {string | undefined} props.familyId - the family; nothing shows until it is known
 * @param {string} [props.vehicleId] - show this car's reminders only, without its name
 * @returns {JSX.Element} the section
 */
export default function ReminderList({ familyId, vehicleId }) {
  const { t, i18n } = useTranslation(NAMESPACES.REMINDERS);
  const queryClient = useQueryClient();
  const reminders = useOpenReminders(familyId);
  const settings = useReminderSettings(familyId);
  const statusRef = useRef(null);
  const dismiss = useMutation({
    mutationFn: dismissReminder,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.expenses(familyId) }),
  });

  // The dismissed item, and the focused button with it, is gone: the confirmation takes the focus.
  useEffect(() => {
    if (dismiss.isSuccess) statusRef.current?.focus();
  }, [dismiss.isSuccess]);

  const isReady = reminders.data && settings.data;
  const due = isReady
    ? dueReminders(
        vehicleId
          ? reminders.data.filter((reminder) => reminder.vehicleId === vehicleId)
          : reminders.data,
        settings.data,
        todayIsoDate(),
        i18n.resolvedLanguage,
      )
    : [];
  const hasLoadError = !isReady && Boolean(reminders.error ?? settings.error);

  return (
    <>
      {due.length > 0 && (
        <section className={styles.section} aria-labelledby="reminders-title">
          <h2 className={styles.title} id="reminders-title">
            {t('list.title')}
          </h2>
          <ul className={styles.list}>
            {due.map((reminder) => (
              <ReminderItem
                key={reminder.expenseId}
                reminder={reminder}
                showCar={!vehicleId}
                isBusy={dismiss.isPending}
                onAsk={dismiss.reset}
                onDismiss={() => dismiss.mutate(reminder.expenseId)}
              />
            ))}
          </ul>
          <FormAlert>{dismiss.error && t('common:errors.saveFailed')}</FormAlert>
        </section>
      )}
      <FormAlert>{hasLoadError && t('list.loadFailed')}</FormAlert>
      <p ref={statusRef} className={styles.status} role="status" tabIndex={-1}>
        {dismiss.isSuccess && t('dismiss.done')}
      </p>
    </>
  );
}
