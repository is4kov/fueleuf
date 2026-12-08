import { Outlet } from 'react-router';

import { useRouteFocus } from '../lib/routing/useRouteFocus.js';
import InAppBrowserBanner from './InAppBrowserBanner.jsx';
import UpdatePrompt from './UpdatePrompt.jsx';

/**
 * Top-level layout for every route. Guards and app layouts (header, bottom tabs) nest
 * under it later, see docs/ROUTES.md.
 * @returns {JSX.Element} the in-app browser banner, the current page and the update prompt
 */
export default function RootLayout() {
  useRouteFocus();
  return (
    <>
      <InAppBrowserBanner />
      <Outlet />
      <UpdatePrompt />
    </>
  );
}
