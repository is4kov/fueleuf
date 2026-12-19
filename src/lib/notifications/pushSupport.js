import { PUSH_SUPPORT } from '../../constants/notifications.js';
import { detectPlatform, isStandalone, PLATFORMS } from '../pwa/platform.js';

/** The app's public push key (VAPID), from the repository variable; empty when not set up. */
export const VAPID_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '';

/**
 * Tells whether this phone can get push notifications. iPhones and iPads get them only in the
 * app added to the home screen (iOS 16.4+), never in a Safari tab. Without the app's push key
 * (not set up yet) nothing is offered.
 * @param {object} [env] - for tests; defaults to the real browser
 * @param {Window} [env.win=window]
 * @param {Navigator} [env.nav=navigator]
 * @param {string} [env.vapidKey=VAPID_PUBLIC_KEY]
 * @returns {'supported' | 'needsInstall' | 'unsupported'} one of `PUSH_SUPPORT`
 */
export function getPushSupport({
  win = window,
  nav = navigator,
  vapidKey = VAPID_PUBLIC_KEY,
} = {}) {
  if (!vapidKey) return PUSH_SUPPORT.UNSUPPORTED;
  const canPush = 'serviceWorker' in nav && 'PushManager' in win && 'Notification' in win;
  if (canPush) return PUSH_SUPPORT.SUPPORTED;
  const isIos = detectPlatform(nav.userAgent, nav.maxTouchPoints) === PLATFORMS.IOS;
  return isIos && !isStandalone() ? PUSH_SUPPORT.NEEDS_INSTALL : PUSH_SUPPORT.UNSUPPORTED;
}

/**
 * The browser's notification permission: `default` (not asked yet), `granted` or `denied`.
 * @returns {NotificationPermission}
 */
export function notificationPermission() {
  return globalThis.Notification?.permission ?? 'default';
}

/**
 * Turns a base64url key (VAPID) into the bytes `pushManager.subscribe()` takes.
 * @param {string} base64url
 * @returns {Uint8Array}
 */
export function keyToBytes(base64url) {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}
