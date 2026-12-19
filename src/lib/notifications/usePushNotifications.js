import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { PUSH_SUPPORT } from '../../constants/notifications.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { getPushSubscription, turnOffPush, turnOnPush } from './pushApi.js';
import { getPushSupport, notificationPermission } from './pushSupport.js';

/**
 * Push notifications on this phone: whether they can work here, whether they are on, and the
 * actions to turn them on (asks the phone's permission question, so call it from a tap) or off.
 * @returns {{
 *   support: 'supported' | 'needsInstall' | 'unsupported',
 *   permission: NotificationPermission,
 *   isOn: boolean,
 *   isLoading: boolean,
 *   turnOn: import('@tanstack/react-query').UseMutationResult<boolean, Error, void>,
 *   turnOff: import('@tanstack/react-query').UseMutationResult<void, Error, void>,
 * }}
 */
export function usePushNotifications() {
  const { i18n } = useTranslation();
  const queryClient = useQueryClient();
  const support = getPushSupport();
  const isSupported = support === PUSH_SUPPORT.SUPPORTED;

  const status = useQuery({
    queryKey: QUERY_KEYS.pushSubscription(),
    queryFn: async () =>
      notificationPermission() === 'granted' && (await getPushSubscription()) !== null,
    enabled: isSupported,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.pushSubscription() });
  const turnOn = useMutation({
    mutationFn: () => turnOnPush(i18n.resolvedLanguage),
    onSettled: refresh,
  });
  const turnOff = useMutation({ mutationFn: turnOffPush, onSettled: refresh });

  return {
    support,
    permission: isSupported ? notificationPermission() : 'default',
    isOn: status.data === true,
    isLoading: isSupported && status.isPending,
    turnOn,
    turnOff,
  };
}
