/** localStorage keys. Prefixed so they never clash with other apps on the same origin. */
export const STORAGE_KEYS = Object.freeze({
  LANGUAGE: 'fueleuf.language',
  /** The car of the last saved expense, offered first on the next one. */
  LAST_CAR: 'fueleuf.lastCar',
  /** Set once the text reader has been downloaded: later photo reads skip the download note. */
  OCR_DOWNLOADED: 'fueleuf.ocrDownloaded',
  /** Set once the home screen card about notifications was answered (#55): it never shows again. */
  NOTIFICATIONS_PROMPT_DONE: 'fueleuf.notificationsPromptDone',
});
