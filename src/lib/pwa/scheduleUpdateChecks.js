import { UPDATE_CHECK_INTERVAL_MS } from '../../constants/pwa.js';

/**
 * Asks the browser to look for a new service worker, if the phone is online.
 * A failed check (network drop, server error) is harmless: the next check retries.
 * @param {ServiceWorkerRegistration} registration - the app's service worker registration
 */
const checkForUpdate = (registration) => {
  if (!navigator.onLine) return;
  registration.update().catch(() => {});
};

/**
 * Keeps an open app looking for new versions: every `UPDATE_CHECK_INTERVAL_MS`, and each time
 * the app comes back to the foreground. iOS freezes an installed app in the background, so its
 * timer rarely fires there; the foreground check is what finds updates on iPhones.
 * Signature matches vite-plugin-pwa's `onRegisteredSW` callback.
 * @param {string} _url - service worker URL (unused)
 * @param {ServiceWorkerRegistration | undefined} registration - the registration, if the browser has one
 */
export const scheduleUpdateChecks = (_url, registration) => {
  if (!registration) return;
  setInterval(() => checkForUpdate(registration), UPDATE_CHECK_INTERVAL_MS);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate(registration);
  });
};
