import { generatePath } from 'react-router';

import { ROUTES } from '../../constants/routes.js';

/**
 * The full link to share for an invite token: the app's address plus the hash route, e.g.
 * `https://<owner>.github.io/fueleuf/#/invite/<token>`.
 * @param {string} token - the invite token
 * @param {{ origin: string, pathname: string }} [location=window.location] - where the app runs
 * @returns {string} the invite URL
 */
export function buildInviteUrl(token, { origin, pathname } = window.location) {
  return `${origin}${pathname}#${generatePath(ROUTES.INVITE, { token })}`;
}
