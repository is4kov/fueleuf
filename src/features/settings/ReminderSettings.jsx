import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import FormAlert from '../../components/form/FormAlert.jsx';
import SelectField from '../../components/form/SelectField.jsx';
import { MEMBER_ROLES } from '../../constants/family.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { REMINDER_LEAD_DAYS_OPTIONS, REMINDER_LEAD_KM_OPTIONS } from '../../constants/limits.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { formatKm } from '../../lib/format/formatKm.js';
import { updateReminderSettings } from '../../lib/reminders/reminderApi.js';
import { useReminderSettings } from '../../lib/reminders/useReminders.js';
import styles from './SettingsPage.module.css';

/**
 * How early reminders show, for the whole family: days before the date and km before the mileage.
 * The admin picks from two lists, saved at once and one after another; other members see the values.
 * @param {object} props
 * @param {import('../../lib/family/familyApi.js').Membership} props.membership - the user's membership
 * @returns {JSX.Element} the settings section
 */
export default function ReminderSettings({ membership }) {
  const { t, i18n } = useTranslation(NAMESPACES.REMINDERS);
  const queryClient = useQueryClient();
  const familyId = membership.family.id;
  const settings = useReminderSettings(familyId);
  const save = useMutation({
    mutationFn: (values) => updateReminderSettings(familyId, values),
    // One save at a time, in the order picked: two quick changes never reach the server crossed.
    scope: { id: `reminder-settings-${familyId}` },
    onSuccess: (_result, values) =>
      queryClient.setQueryData(QUERY_KEYS.reminderSettings(familyId), values),
  });

  // The new choice shows while it is being saved; after a failure the saved one comes back.
  const current = save.isPending ? save.variables : settings.data;
  const isAdmin = membership.role === MEMBER_ROLES.ADMIN;
  const daysLabel = (days) => t(`settings.days.${days}`);
  const kmLabel = (km) => formatKm(km, i18n.resolvedLanguage);

  return (
    <section className={styles.section} aria-labelledby="settings-reminders">
      <h2 className={styles.sectionTitle} id="settings-reminders">
        {t('settings.title')}
      </h2>
      <p className={styles.muted}>{t('settings.text')}</p>
      {settings.isPending && <p className={styles.muted}>{t('common:loading')}</p>}
      <FormAlert>{settings.error && !current && t('list.loadFailed')}</FormAlert>
      {current && isAdmin && (
        <>
          <SelectField
            label={t('settings.leadDays')}
            options={REMINDER_LEAD_DAYS_OPTIONS.map((days) => ({
              value: String(days),
              label: daysLabel(days),
            }))}
            value={String(current.leadDays)}
            onChange={(event) => save.mutate({ ...current, leadDays: Number(event.target.value) })}
          />
          <SelectField
            label={t('settings.leadKm')}
            options={REMINDER_LEAD_KM_OPTIONS.map((km) => ({
              value: String(km),
              label: kmLabel(km),
            }))}
            value={String(current.leadKm)}
            onChange={(event) => save.mutate({ ...current, leadKm: Number(event.target.value) })}
          />
          <p role="status">{save.isSuccess && t('settings.saved')}</p>
          <FormAlert>{save.error && t('common:errors.saveFailed')}</FormAlert>
        </>
      )}
      {current && !isAdmin && (
        <>
          <dl className={styles.details}>
            <dt>{t('settings.leadDays')}</dt>
            <dd>{daysLabel(current.leadDays)}</dd>
            <dt>{t('settings.leadKm')}</dt>
            <dd>{kmLabel(current.leadKm)}</dd>
          </dl>
          <p className={styles.muted}>{t('settings.adminOnly')}</p>
        </>
      )}
    </section>
  );
}
