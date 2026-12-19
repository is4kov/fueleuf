import { NOTIFICATION_KINDS, NOTIFY_FUNCTION } from '../../constants/notifications.js';
import { supabase } from '../supabase/client.js';
import { unwrap } from '../supabase/unwrap.js';
import { keyToBytes, notificationPermission, VAPID_PUBLIC_KEY } from './pushSupport.js';

/**
 * The push subscription of this phone, or null when notifications are off here (also when there is
 * no service worker, e.g. in development or a browser without push). Never waits for a service
 * worker that may never come.
 * @returns {Promise<PushSubscription | null>}
 */
export async function getPushSubscription() {
  const registration = await navigator.serviceWorker?.getRegistration();
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

/**
 * Stores this phone's subscription for the signed-in person, with the app language it shows.
 * @param {PushSubscription} subscription
 * @param {string} language - e.g. `uk-UA`: notifications are written in it
 * @returns {Promise<void>}
 */
async function saveSubscription(subscription, language) {
  const { endpoint, keys } = subscription.toJSON();
  unwrap(
    await supabase.rpc('save_push_subscription', {
      p_endpoint: endpoint,
      p_p256dh: keys.p256dh,
      p_auth_secret: keys.auth,
      p_language: language,
    }),
  );
}

/**
 * Turns notifications on for this phone: asks the phone's own permission question (must follow a
 * tap), subscribes with the app's push key and stores the subscription.
 * @param {string} language - the app language, e.g. `uk-UA`
 * @returns {Promise<boolean>} false when the person said no to the permission question
 */
export async function turnOnPush(language) {
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyToBytes(VAPID_PUBLIC_KEY),
    }));
  await saveSubscription(subscription, language);
  return true;
}

/**
 * Turns notifications off for this phone (the Settings switch, and sign-out). The browser is
 * always unsubscribed, even when removing the stored subscription fails (offline, sign-in
 * expired): a signed-out phone must never keep showing the family's expenses. A row left behind
 * is removed by the `notify` function the next time, when the push service answers that the
 * phone is gone.
 * @returns {Promise<void>}
 * @throws only when the browser itself refuses to unsubscribe
 */
export async function turnOffPush() {
  const subscription = await getPushSubscription();
  if (!subscription) return;
  try {
    unwrap(await supabase.rpc('delete_push_subscription', { p_endpoint: subscription.endpoint }));
  } catch {
    // Left for `notify` to clean up (see above).
  } finally {
    await subscription.unsubscribe();
  }
}

/**
 * Saves this phone's subscription again, if notifications are on: keeps the stored language and
 * keys current after a language switch or when the browser renewed the subscription.
 * @param {string} language - the app language
 * @returns {Promise<void>}
 */
export async function refreshPushSubscription(language) {
  if (notificationPermission() !== 'granted') return;
  const subscription = await getPushSubscription();
  if (subscription) await saveSubscription(subscription, language);
}

/**
 * Asks the server to tell the car's other drivers about an expense just added. The server checks
 * that the signed-in person added it and sends each notification once. Never throws: saving the
 * expense must not depend on it.
 * @param {string} expenseId - the new expense
 * @returns {Promise<void>}
 */
export async function notifyNewExpense(expenseId) {
  try {
    await supabase.functions.invoke(NOTIFY_FUNCTION, {
      body: { kind: NOTIFICATION_KINDS.NEW_EXPENSE, id: expenseId },
    });
  } catch {
    // Best effort: a missed notification is not worth an error on the saved expense.
  }
}
