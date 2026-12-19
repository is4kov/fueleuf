import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { PUSH_SUPPORT } from '../../constants/notifications.js';
import { refreshPushSubscription } from './pushApi.js';
import { getPushSupport } from './pushSupport.js';

/**
 * Keeps this phone's stored push subscription current while someone is signed in: saved again on
 * start and after a language switch, so notifications come in the language the app shows.
 * Failures are left for the next start.
 * @param {string | undefined} userId - the signed-in user, if any
 */
export function usePushRefresh(userId) {
  const { i18n } = useTranslation();
  const language = i18n.resolvedLanguage;

  useEffect(() => {
    if (!userId || getPushSupport() !== PUSH_SUPPORT.SUPPORTED) return;
    refreshPushSubscription(language).catch(() => {});
  }, [userId, language]);
}
