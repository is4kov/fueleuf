/**
 * The fake backend of the screenshot run: answers every request the app sends to Supabase (auth,
 * database, file storage, Edge Functions) from in-memory made-up data, inside the browser test.
 * Nothing reaches a real server and no key is needed. Any request it does not know is recorded,
 * and the test fails after taking its picture, so a new screen without fake data is noticed.
 */
import { crc32, deflateSync } from 'node:zlib';

import { NOTIFY_FUNCTION } from '../../../src/constants/notifications.js';
import { FAKE_SUPABASE_URL, FROZEN_NOW } from './constants.js';
import { createFakeData, IDS, SIGNED_IN } from './fixtures.js';
import { answerTable } from './postgrest.js';

const FAKE_HOST = new URL(FAKE_SUPABASE_URL).host;
/** supabase-js keeps the session in localStorage under `sb-<first part of the host>-auth-token`. */
const SESSION_STORAGE_KEY = `sb-${FAKE_HOST.split('.')[0]}-auth-token`;
/** Ten years after the frozen clock: the session never needs a refresh during a run. */
const SESSION_EXPIRES_AT = Math.floor(Date.parse(FROZEN_NOW) / 1000) + 10 * 365 * 24 * 3600;

/** A stand-in photo for expense galleries: a plain picture, no real receipt. */
const PHOTO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 4 3">' +
  '<rect width="4" height="3" fill="#94a3b8"/><circle cx="2" cy="1.5" r="0.8" fill="#e2e8f0"/></svg>';

/**
 * A plain grey square PNG, the picture every map tile gets: the map loads and shows its pin and
 * controls, but no OpenStreetMap tile is ever downloaded.
 * @param {number} size - width and height in pixels
 * @returns {Buffer} the PNG file
 */
function greyTile(size = 256) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // 8 bits per sample
  header[9] = 0; // greyscale
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(size, 0xdd)]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: size }, () => row)))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const MAP_TILE = greyTile();

const base64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** The signed-in user, as the auth server returns it. */
const USER = {
  id: SIGNED_IN.userId,
  aud: 'authenticated',
  role: 'authenticated',
  email: SIGNED_IN.email,
  app_metadata: { provider: 'email' },
  user_metadata: {},
  created_at: '2026-01-01T00:00:00.000Z',
};

/** A session like the one the auth server returns after sign-in (the token is not signed). */
const SESSION = {
  access_token: [
    base64url({ alg: 'HS256', typ: 'JWT' }),
    base64url({
      sub: USER.id,
      email: USER.email,
      role: 'authenticated',
      aud: 'authenticated',
      exp: SESSION_EXPIRES_AT,
      session_id: IDS.FAMILY,
    }),
    'fake-signature',
  ].join('.'),
  refresh_token: 'fake-refresh-token',
  token_type: 'bearer',
  expires_in: SESSION_EXPIRES_AT - Math.floor(Date.parse(FROZEN_NOW) / 1000),
  expires_at: SESSION_EXPIRES_AT,
  user: USER,
};

/**
 * A database error the way PostgREST sends it.
 * @param {string} code - Postgres error code, e.g. `42501` (refused)
 * @param {string} [hint] - the hint the app reads to pick its message
 * @param {number} [status] - HTTP status
 * @returns {{ status: number, body: object }} the response
 */
export function dbError(code, hint = null, status = 400) {
  return { status, body: { code, message: 'fake error', details: null, hint } };
}

/** An auth server error, e.g. a wrong sign-in code (`otp_expired`). */
export function authError(code, status = 400) {
  return { status, body: { code, error_code: code, msg: 'fake error', message: 'fake error' } };
}

export class FakeSupabase {
  constructor() {
    /** The made-up database; scenarios may change it before the page opens. */
    this.data = createFakeData();
    /** Requests nobody answered: the test fails on them. */
    this.unknown = [];
    /** Requests that left for the internet: the test fails on them too. */
    this.outside = [];
    this.overrides = new Map();
    this.idCount = 0;
    this.signedIn = true;
    /** App files (lazy page chunks) that fail to load, for the error page. */
    this.brokenAppFiles = [];
  }

  /**
   * Replaces the answer to one kind of request, e.g. an error for a scenario.
   * @param {string} key - `<METHOD> <path>` after the service prefix: `POST rpc/check_access_password`,
   *   `POST expenses`, `POST auth/verify`
   * @param {{ status: number, body: unknown } | Function} response - the answer, or a
   *   function of the request that returns one
   */
  respond(key, response) {
    this.overrides.set(key, response);
  }

  /**
   * Makes the app's own files whose address matches fail to load, e.g. a page's code chunk.
   * @param {RegExp} pattern - matched against the file address
   */
  breakAppFile(pattern) {
    this.brokenAppFiles.push(pattern);
  }

  /** Opens the app signed out (the session is not stored). */
  signOut() {
    this.signedIn = false;
  }

  /**
   * Intercepts the page's requests: the fake Supabase answers its own, the local app server is
   * passed through, map tiles get a grey square, and any other site is refused.
   * @param {import('@playwright/test').Page} page - the page under test
   */
  async install(page) {
    if (this.signedIn) {
      await page.addInitScript(
        ([key, session]) => window.localStorage.setItem(key, session),
        [SESSION_STORAGE_KEY, JSON.stringify(SESSION)],
      );
    }
    await page.route('**/*', (route) => this.route(route));
  }

  async route(route) {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname === 'localhost') {
      const isBroken = this.brokenAppFiles.some((pattern) => pattern.test(url.pathname));
      return isBroken ? route.abort('failed') : route.continue();
    }
    if (url.hostname.endsWith('tile.openstreetmap.org')) {
      return route.fulfill({ status: 200, contentType: 'image/png', body: MAP_TILE });
    }
    if (url.host !== FAKE_HOST) {
      this.outside.push(request.url());
      return route.abort('blockedbyclient');
    }
    if (request.method() === 'OPTIONS') {
      return route.fulfill({ status: 204, headers: corsHeaders() });
    }
    const response = await this.answer(request, url);
    // A response with its own content type (a photo) is sent as is; anything else is JSON.
    const isRaw = Boolean(response.contentType);
    return route.fulfill({
      status: response.status,
      headers: {
        ...corsHeaders(),
        'content-type': response.contentType ?? 'application/json',
      },
      body: isRaw ? response.body : JSON.stringify(response.body ?? null),
    });
  }

  /**
   * The answer to one request to the fake Supabase.
   * @param {import('@playwright/test').Request} request - the request
   * @param {URL} url - its address
   * @returns {Promise<{ status: number, body: unknown, contentType?: string }>}
   */
  async answer(request, url) {
    const method = request.method();
    const [, service, , ...rest] = url.pathname.split('/');
    const path = rest.join('/');
    const key = `${method} ${service === 'rest' ? path : `${service}/${path}`}`;
    const body = parseBody(request.postData());
    const override = this.overrides.get(key);
    if (override !== undefined) {
      return typeof override === 'function' ? override({ body, url }) : override;
    }

    let answer;
    try {
      answer = this.answerKnown({ request, url, method, service, path, body });
    } catch (error) {
      // A query the fake database cannot read (e.g. a new kind of filter): listed, not a hang.
      this.unknown.push(`${key} (${error.message})`);
    }
    if (answer) return answer;
    if (!this.unknown.some((entry) => entry.startsWith(key))) this.unknown.push(key);
    return { status: 501, body: { code: 'fake', message: `fake: no answer for ${key}` } };
  }

  /** The built-in answer to a request, or undefined when the fake backend has none. */
  answerKnown({ request, url, method, service, path, body }) {
    return service === 'auth'
      ? this.answerAuth(method, path)
      : service === 'rest' && path.startsWith('rpc/')
        ? this.answerRpc(path.slice('rpc/'.length), body ?? {})
        : service === 'rest'
          ? answerTable(
              { method, table: path, params: url.searchParams, headers: request.headers(), body },
              this.data,
              () => this.newId(),
            )
          : service === 'storage'
            ? this.answerStorage(method, path, body)
            : service === 'functions' && method === 'POST' && path === NOTIFY_FUNCTION
              ? { status: 200, body: {} }
              : undefined;
  }

  /** The signed-in person becomes a member of the made-up family (onboarding, invite). */
  joinFamily(displayName, role) {
    const family = this.data.families[0];
    this.data.family_members.push({
      id: SIGNED_IN.memberId,
      family_id: family.id,
      user_id: SIGNED_IN.userId,
      display_name: displayName,
      role,
      is_active: true,
      family: { id: family.id, name: family.name },
    });
    // Like the trigger family_members_sync_vehicle_drivers (20261214220100_vehicle_driver_rules.sql):
    // a new member drives every active car of the family.
    for (const car of this.data.vehicles) {
      if (car.family_id === family.id && !car.is_archived) {
        car.vehicle_drivers.push({ member_id: SIGNED_IN.memberId });
      }
    }
  }

  newId() {
    this.idCount += 1;
    return `00000000-0000-4000-9000-${String(this.idCount).padStart(12, '0')}`;
  }

  answerAuth(method, path) {
    if (method === 'GET' && path === 'user') {
      return this.signedIn ? { status: 200, body: USER } : authError('no_session', 401);
    }
    if (method === 'POST' && (path === 'token' || path === 'verify')) {
      return { status: 200, body: SESSION };
    }
    if (method === 'POST' && path === 'otp') return { status: 200, body: {} };
    if (method === 'POST' && path === 'logout') return { status: 204, body: null };
    return undefined;
  }

  answerStorage(method, path, body) {
    const [kind, ...rest] = path.split('/');
    if (kind !== 'object') return undefined;
    if (method === 'POST' && rest[0] === 'sign') {
      return {
        status: 200,
        body: body.paths.map((photoPath) => ({
          path: photoPath,
          error: null,
          signedURL: `/object/sign/${rest[1]}/${photoPath}?token=fake`,
        })),
      };
    }
    if (method === 'GET') {
      return { status: 200, body: PHOTO_SVG, contentType: 'image/svg+xml' };
    }
    if (method === 'POST') return { status: 200, body: { Key: rest.join('/') } };
    if (method === 'DELETE') return { status: 200, body: [] };
    return undefined;
  }

  /**
   * Database functions (`supabase.rpc`), computed from the fake tables like the real ones.
   * @param {string} name - function name
   * @param {object} args - its arguments
   * @returns {{ status: number, body: unknown } | undefined} the answer
   */
  answerRpc(name, args) {
    const ok = (body) => ({ status: 200, body });
    const live = this.data.expenses.filter((row) => row.deleted_at == null);
    switch (name) {
      // Each fake names the migration it copies; update both together (migrations.md rule 11).
      // 20261214000000_check_access_password.sql
      case 'check_access_password':
        return ok(true);
      // 20261212000000_money_minor_units_names.sql
      case 'expense_totals':
        return ok(expenseTotals(live, args));
      // 20261212000000_money_minor_units_names.sql
      case 'latest_expenses_by_category':
        return ok(latestByCategory(live, args.p_vehicle_id));
      // 20261218200200_open_reminders_function.sql (fixed rows from fixtures.js)
      case 'open_reminders':
        return ok(this.data.open_reminders);
      // 20261210020000_create_family_function.sql (create_family), 20261211120100_invite_functions.sql
      // (accept_invite); joinFamily() also copies the driver trigger of 20261214220100_vehicle_driver_rules.sql
      case 'create_family':
      case 'accept_invite':
        this.joinFamily(args.p_display_name, name === 'create_family' ? 'admin' : 'member');
        return ok(IDS.FAMILY);
      // 20261214220200_vehicle_functions_drivers.sql (no rows added)
      case 'create_vehicle':
        return ok(this.newId());
      // 20261211120100_invite_functions.sql (get_invite, create_invite)
      case 'get_invite':
        return ok([{ family_name: 'family-a', status: 'valid' }]);
      case 'create_invite': {
        const invite = {
          id: this.newId(),
          family_id: args.p_family_id,
          token: 'invite-token-b',
          created_at: FROZEN_NOW,
          expires_at: '2026-06-16T09:00:00.000Z',
          is_used_up: false,
          revoked_at: null,
        };
        this.data.invites.push(invite);
        return ok([{ id: invite.id, token: invite.token, expires_at: invite.expires_at }]);
      }
      // These answer only and leave the data unchanged.
      case 'update_vehicle': // 20261214220200_vehicle_functions_drivers.sql
      case 'transfer_family_admin': // 20261210020100_transfer_family_admin_function.sql
      case 'dismiss_reminder': // 20261218200300_dismiss_reminder_function.sql
      case 'save_push_subscription': // 20261219100400_push_subscription_limits.sql
      case 'delete_push_subscription': // 20261219100100_push_subscription_functions.sql
        return ok(null);
      default:
        return undefined;
    }
  }
}

/** Lets the app's origin call the fake Supabase origin, as the real one does. */
function corsHeaders() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': '*',
    'access-control-expose-headers': '*',
  };
}

function parseBody(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** `expense_totals()`: money per car, year and category for the filters. */
function expenseTotals(expenses, { p_vehicle_id: vehicleId, p_from: from, p_to: to }) {
  const groups = new Map();
  for (const row of expenses) {
    if (vehicleId && row.vehicle_id !== vehicleId) continue;
    if (from && row.expense_date < from) continue;
    if (to && row.expense_date > to) continue;
    const year = Number(row.expense_date.slice(0, 4));
    const key = [row.vehicle_id, year, row.category_key, row.currency].join('|');
    const group = groups.get(key) ?? {
      vehicle_id: row.vehicle_id,
      year,
      category_key: row.category_key,
      currency: row.currency,
      amount_minor: 0,
      bonus_minor: 0,
      entry_count: 0,
    };
    group.amount_minor += row.amount_minor;
    group.bonus_minor += row.bonus_minor ?? 0;
    group.entry_count += 1;
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** `latest_expenses_by_category()`: the newest entry of each category for one car. */
function latestByCategory(expenses, vehicleId) {
  const latest = new Map();
  for (const row of expenses) {
    if (row.vehicle_id !== vehicleId) continue;
    const current = latest.get(row.category_key);
    if (!current || row.expense_date > current.expense_date) latest.set(row.category_key, row);
  }
  return [...latest.values()].map((row) => ({
    id: row.id,
    category_key: row.category_key,
    expense_date: row.expense_date,
    odometer_km: row.odometer_km,
    odometer_is_approx: row.odometer_is_approx,
    amount_minor: row.amount_minor,
    bonus_minor: row.bonus_minor,
    is_free: row.is_free,
    currency: row.currency,
  }));
}
