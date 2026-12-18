import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { fetchOpenReminders, fetchReminderSettings } from './reminderApi.js';

/**
 * The family's reminders that still count, due or not (cached).
 * @param {string | undefined} familyId - the family; the query waits until it is known
 * @returns {import('@tanstack/react-query').UseQueryResult<import('./reminderApi.js').OpenReminder[]>}
 */
export function useOpenReminders(familyId) {
  return useQuery({
    queryKey: QUERY_KEYS.openReminders(familyId),
    queryFn: fetchOpenReminders,
    enabled: Boolean(familyId),
  });
}

/**
 * How early the family's reminders show (cached).
 * @param {string | undefined} familyId - the family; the query waits until it is known
 * @returns {import('@tanstack/react-query').UseQueryResult<import('./reminderApi.js').ReminderSettings>}
 */
export function useReminderSettings(familyId) {
  return useQuery({
    queryKey: QUERY_KEYS.reminderSettings(familyId),
    queryFn: () => fetchReminderSettings(familyId),
    enabled: Boolean(familyId),
  });
}
