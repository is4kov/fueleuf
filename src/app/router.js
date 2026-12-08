import { createHashRouter } from 'react-router';

import { routes } from './routes.jsx';

/**
 * Hash router: GitHub Pages cannot serve deep links such as /cars/123,
 * so URLs look like /fueleuf/#/cars/123. See .claude/rules/routing.md.
 */
export const router = createHashRouter(routes);
