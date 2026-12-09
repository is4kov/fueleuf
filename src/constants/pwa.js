/**
 * How often an open app checks for a new version, so a long-running installed app still updates.
 * It also checks each time the app returns to the foreground (lib/pwa/scheduleUpdateChecks.js).
 */
export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000;
