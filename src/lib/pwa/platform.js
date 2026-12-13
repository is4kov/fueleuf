import { ROUTE_QUERY_PARAM } from '../../constants/pwa.js';

/** Phone platforms the install guide knows. */
export const PLATFORMS = Object.freeze({ IOS: 'ios', ANDROID: 'android', OTHER: 'other' });

/** In-app browsers of messengers and social apps, named in their user agent. */
const IN_APP_BROWSER_TOKENS = /\b(FBAN|FBAV|Instagram|Line\/|Viber|Telegram|WhatsApp)/i;

/**
 * Tells the phone platform from the user agent. iPadOS reports itself as a Mac,
 * so a "Mac" with a touch screen counts as iOS.
 * @param {string} userAgent - `navigator.userAgent`
 * @param {number} [maxTouchPoints=0] - `navigator.maxTouchPoints`
 * @returns {'ios' | 'android' | 'other'} one of `PLATFORMS`
 */
export const detectPlatform = (userAgent, maxTouchPoints = 0) => {
  if (/iPhone|iPad|iPod/.test(userAgent)) return PLATFORMS.IOS;
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return PLATFORMS.IOS;
  if (/Android/.test(userAgent)) return PLATFORMS.ANDROID;
  return PLATFORMS.OTHER;
};

/**
 * Tells whether the page runs inside an app's built-in browser (Telegram, Viber, Instagram...),
 * where adding to the home screen is not available. Besides named apps, it catches any iOS web view
 * (no `Safari/` token; Chrome and Firefox on iOS keep it) and any Android web view (`; wv)`).
 * Safari View Controller looks exactly like Safari and is not detected, but it has its own
 * open-in-Safari button.
 * @param {string} userAgent - `navigator.userAgent`
 * @param {number} [maxTouchPoints=0] - `navigator.maxTouchPoints`
 * @returns {boolean} true inside an in-app browser
 */
export const isInAppBrowser = (userAgent, maxTouchPoints = 0) => {
  if (IN_APP_BROWSER_TOKENS.test(userAgent)) return true;
  const platform = detectPlatform(userAgent, maxTouchPoints);
  if (platform === PLATFORMS.IOS) return !/Safari\//.test(userAgent);
  if (platform === PLATFORMS.ANDROID) return /; wv\)/.test(userAgent);
  return false;
};

/**
 * Tells whether the app runs installed (from the home screen) rather than in a browser tab.
 * @returns {boolean} true when installed
 */
export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

/**
 * Builds a link that opens the given page in the phone's main browser from an in-app browser:
 * Chrome via an Android intent, Safari via the `x-safari-https` scheme (iOS 17+).
 * The intent syntax uses `#` itself, so on Android the `#` route travels as `?route=` instead and
 * `restoreRouteFromQuery()` puts it back when the page loads in Chrome.
 * @param {URL} url - the page to open, usually `new URL(window.location.href)`
 * @param {'ios' | 'android' | 'other'} platform - one of `PLATFORMS`
 * @returns {string | null} the link, or null when the platform has no such link
 */
export const buildOpenInBrowserUrl = (url, platform) => {
  if (url.protocol !== 'https:') return null;
  if (platform === PLATFORMS.IOS) return `x-safari-${url.href}`;
  if (platform === PLATFORMS.ANDROID) {
    const search = new URLSearchParams(url.search);
    if (url.hash.startsWith('#/')) search.set(ROUTE_QUERY_PARAM, url.hash.slice(1));
    const query = search.size > 0 ? `?${search}` : '';
    const target = `${url.host}${url.pathname}${query}`;
    return `intent://${target}#Intent;scheme=https;package=com.android.chrome;end`;
  }
  return null;
};

/**
 * Moves a route carried as `?route=` (see `buildOpenInBrowserUrl`) back into the `#` route, so the
 * page opened from the Android intent shows what the in-app browser showed (e.g. an invite link).
 * Only app paths (starting with a single `/`) are taken. Runs once, before the router starts.
 * @param {Location} [location=window.location] - the current location
 * @param {History} [history=window.history] - used to replace the URL without a reload
 */
export const restoreRouteFromQuery = (location = window.location, history = window.history) => {
  const search = new URLSearchParams(location.search);
  const route = search.get(ROUTE_QUERY_PARAM);
  if (route === null) return;
  search.delete(ROUTE_QUERY_PARAM);
  const query = search.size > 0 ? `?${search}` : '';
  const hash = /^\/(?!\/)/.test(route) ? `#${route}` : location.hash;
  history.replaceState(history.state, '', `${location.pathname}${query}${hash}`);
};
