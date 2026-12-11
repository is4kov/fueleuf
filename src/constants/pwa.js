/**
 * How often an open app checks for a new version, so a long-running installed app still updates.
 * It also checks each time the app returns to the foreground (lib/pwa/scheduleUpdateChecks.js).
 */
export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;

/**
 * Query parameter that carries the hash route through the Android "Open in Chrome" intent, whose
 * syntax uses `#` itself: `?route=/invite/<token>` becomes `#/invite/<token>` again on load.
 */
export const ROUTE_QUERY_PARAM = 'route';
