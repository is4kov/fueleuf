/**
 * `notify` Edge Function (#55): sends push notifications. The app calls it right after an action
 * that others should hear about, with `{ kind, id }`, e.g. `{ kind: 'new_expense', id: <expense> }`.
 * The caller's sign-in is checked here; the database decides who gets what and makes sure each
 * notification goes out once (`claim_<kind>_notification()`). Texts come from the app's locale
 * files, in each phone's language. Phones that stopped accepting pushes are removed.
 *
 * Secrets (Supabase → Edge Functions → Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (from
 * `npx web-push generate-vapid-keys`) and VAPID_SUBJECT (`mailto:` address the push services can
 * contact). SUPABASE_URL and the API keys are provided by Supabase.
 */
import { createClient } from 'npm:@supabase/supabase-js@2';
import * as webpush from 'jsr:@negrel/webpush@0.5.0';

import enCommon from '../../../src/locales/en-US/common.json' with { type: 'json' };
import enNotifications from '../../../src/locales/en-US/notifications.json' with { type: 'json' };
import ukCommon from '../../../src/locales/uk-UA/common.json' with { type: 'json' };
import ukNotifications from '../../../src/locales/uk-UA/notifications.json' with { type: 'json' };
import { NOTIFICATION_KINDS } from '../../../src/constants/notifications.js';
import { newExpenseMessage } from './messages.js';
import { vapidKeysToJwk } from './vapid.js';

/** Texts of every app language (keep in step with SUPPORTED_LANGUAGES). */
const TEXTS = Object.freeze({
  'uk-UA': { common: ukCommon, notifications: ukNotifications },
  'en-US': { common: enCommon, notifications: enNotifications },
});

/**
 * One entry per notification type: the database function that claims it and returns the phones
 * (with the values its text needs), and how its message is built. A new type adds a line here, a
 * claim function, a `sent_notifications.kind` value and its texts under `push.<kind>`.
 */
const KINDS = Object.freeze({
  [NOTIFICATION_KINDS.NEW_EXPENSE]: {
    claim: (admin, id, callerId) =>
      admin.rpc('claim_new_expense_notification', { p_expense_id: id, p_caller_id: callerId }),
    message: (row, id) => newExpenseMessage(row, id, TEXTS),
  },
});

/** How long a push service keeps trying to deliver a message to a phone that is off: one day. */
const PUSH_TTL_SECONDS = 24 * 60 * 60;

/** A push service answers 404 or 410 when the phone's subscription no longer exists. */
const GONE_STATUSES = new Set([404, 410]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** CORS: the app (GitHub Pages) calls the function from another origin. */
const CORS_HEADERS = Object.freeze({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
});

/**
 * @param {number} status
 * @param {object} body
 * @returns {Response}
 */
const reply = (status, body) => Response.json(body, { status, headers: CORS_HEADERS });

/**
 * A key of a Supabase-provided JSON dictionary of keys (`SUPABASE_SECRET_KEYS`), or the legacy key.
 * @param {string} dictionaryName
 * @param {string} legacyName
 * @returns {string | undefined}
 */
function supabaseKey(dictionaryName, legacyName) {
  const dictionary = Deno.env.get(dictionaryName);
  if (dictionary) return JSON.parse(dictionary).default;
  return Deno.env.get(legacyName);
}

let appServerPromise;

/**
 * The push sender with the app's VAPID keys, made once per instance; null when the keys are not
 * set up yet.
 * @returns {Promise<import('jsr:@negrel/webpush@0.5.0').ApplicationServer | null>}
 */
function getAppServer() {
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY');
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY');
  const subject = Deno.env.get('VAPID_SUBJECT');
  if (!publicKey || !privateKey || !subject) return Promise.resolve(null);
  appServerPromise ??= webpush
    .importVapidKeys(vapidKeysToJwk(publicKey, privateKey))
    .then((vapidKeys) => webpush.ApplicationServer.new({ contactInformation: subject, vapidKeys }));
  return appServerPromise;
}

/**
 * The signed-in user behind the request's access token, or null.
 * @param {Request} request
 * @returns {Promise<string | null>} the user id
 */
async function callerId(request) {
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const client = createClient(
    Deno.env.get('SUPABASE_URL'),
    supabaseKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await client.auth.getUser(token);
  return error ? null : (data.user?.id ?? null);
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS });
  if (request.method !== 'POST') return reply(405, { error: 'method_not_allowed' });

  const userId = await callerId(request);
  if (!userId) return reply(401, { error: 'not_signed_in' });

  const { kind, id } = await request.json().catch(() => ({}));
  const type = Object.hasOwn(KINDS, kind) ? KINDS[kind] : null;
  if (!type || typeof id !== 'string' || !UUID.test(id)) {
    return reply(400, { error: 'bad_request' });
  }

  // Checked before claiming, so a notification is never marked sent while it cannot be sent.
  const appServer = await getAppServer();
  if (!appServer) return reply(503, { error: 'push_not_set_up' });

  const admin = createClient(
    Deno.env.get('SUPABASE_URL'),
    supabaseKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data: rows, error } = await type.claim(admin, id, userId);
  if (error) {
    console.error('claim failed', error);
    return reply(500, { error: 'claim_failed' });
  }

  const results = await Promise.allSettled(
    rows.map((row) =>
      appServer
        .subscribe({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth_secret } })
        .pushTextMessage(JSON.stringify(type.message(row, id)), { ttl: PUSH_TTL_SECONDS }),
    ),
  );

  const gone = [];
  results.forEach((result, index) => {
    if (result.status === 'fulfilled') return;
    const status = result.reason?.response?.status;
    if (GONE_STATUSES.has(status)) gone.push(rows[index].endpoint);
    else console.error('push failed', status ?? String(result.reason));
  });
  if (gone.length > 0) {
    const { error: deleteError } = await admin
      .from('push_subscriptions')
      .delete()
      .in('endpoint', gone);
    if (deleteError) console.error('removing gone phones failed', deleteError);
  }

  const sent = results.filter((result) => result.status === 'fulfilled').length;
  return reply(200, { sent, gone: gone.length });
});
