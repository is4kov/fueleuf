import { useEffect } from 'react';

import { APP_NAME } from '../../constants/app.js';

/**
 * Sets the browser tab and screen reader page title as "<title> · FueLeuf".
 * Every page calls it, so each screen is announced by name after navigation.
 * @param {string} [title] - translated page title; omit for the home page to show just the app name
 */
export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · ${APP_NAME}` : APP_NAME;
  }, [title]);
}
