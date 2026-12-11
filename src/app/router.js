import { createHashRouter } from 'react-router';

import { restoreRouteFromQuery } from '../lib/pwa/platform.js';
import { routes } from './routes.jsx';

/**
 * Hash router: GitHub Pages cannot serve deep links such as /cars/123,
 * so URLs look like /fueleuf/#/cars/123. See .claude/rules/routing.md.
 */
// A route passed through the Android "Open in Chrome" intent goes back into the hash first.
restoreRouteFromQuery();

export const router = createHashRouter(routes);
