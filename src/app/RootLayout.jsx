import { Outlet } from 'react-router';

import { useRouteFocus } from '../lib/routing/useRouteFocus.js';
import UpdatePrompt from './UpdatePrompt.jsx';

/**
 * Top-level layout for every route. Guards and app layouts (header, bottom tabs) nest
 * under it later, see docs/ROUTES.md.
 * @returns {JSX.Element} the current page and the update prompt
 */
export default function RootLayout() {
  useRouteFocus();
  return (
    <>
      <Outlet />
      <UpdatePrompt />
    </>
  );
}
