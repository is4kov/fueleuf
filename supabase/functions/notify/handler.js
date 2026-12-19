/**
 * The `notify` request handler (#55), without Deno or package imports: `index.js` passes in the
 * real clients, the tests pass in stand-ins. See index.js for what the function does.
 */

/** How long a push service keeps trying to deliver a message to a phone that is off: one day. */
export const PUSH_TTL_SECONDS = 24 * 60 * 60;

/** A push service answers 404 or 410 when the phone's subscription no longer exists. */
const GONE_STATUSES = new Set([404, 410]);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** CORS: the app (GitHub Pages) calls the function from another origin. */
export const CORS_HEADERS = Object.freeze({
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
 * @typedef {object} NotificationKind - one notification type
 * @property {(admin: object, id: string, callerId: string) => Promise<{ data: object[] | null, error: unknown }>} claim
 *   marks it sent and returns the phones to notify, with the values its text needs
 * @property {(row: object, id: string) => object} message - the push message for one phone
 */

/**
 * @typedef {object} NotifyDeps
 * @property {(request: Request) => Promise<string | null>} getCallerId - the signed-in user, or null
 * @property {() => Promise<{ subscribe: Function } | null>} getAppServer - the push sender, or
 *   null when the push keys are not set up
 * @property {() => object} createAdmin - a Supabase client with the secret key
 * @property {Readonly<Record<string, NotificationKind>>} kinds - the notification types
 * @property {(message: string, detail?: unknown) => void} [logError]
 */

/**
 * Handles one request: `POST { kind, id }` from a signed-in person.
 * @param {Request} request
 * @param {NotifyDeps} deps
 * @returns {Promise<Response>} 200 `{ sent, gone }`, or 400/401/405/500/503 with `{ error }`
 */
export async function handleNotify(request, deps) {
  const { getCallerId, getAppServer, createAdmin, kinds, logError = console.error } = deps;
  if (request.method === 'OPTIONS') return new Response(null, { headers: CORS_HEADERS });
  if (request.method !== 'POST') return reply(405, { error: 'method_not_allowed' });

  // verify_jwt is off for this function: this is the only sign-in check.
  const userId = await getCallerId(request);
  if (!userId) return reply(401, { error: 'not_signed_in' });

  const { kind, id } = await request.json().catch(() => ({}));
  const type = typeof kind === 'string' && Object.hasOwn(kinds, kind) ? kinds[kind] : null;
  if (!type || typeof id !== 'string' || !UUID.test(id)) {
    return reply(400, { error: 'bad_request' });
  }

  // Checked before claiming, so a notification is never marked sent while it cannot be sent.
  const appServer = await getAppServer();
  if (!appServer) return reply(503, { error: 'push_not_set_up' });

  const admin = createAdmin();
  const { data: rows, error } = await type.claim(admin, id, userId);
  if (error) {
    logError('claim failed', error);
    return reply(500, { error: 'claim_failed' });
  }

  // Each phone on its own: a bad row (stored key, value) fails only that phone, never the others.
  const results = await Promise.allSettled(
    (rows ?? []).map(async (row) =>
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
    else logError('push failed', status ?? String(result.reason));
  });
  if (gone.length > 0) {
    const { error: deleteError } = await admin
      .from('push_subscriptions')
      .delete()
      .in('endpoint', gone);
    if (deleteError) logError('removing gone phones failed', deleteError);
  }

  const sent = results.filter((result) => result.status === 'fulfilled').length;
  return reply(200, { sent, gone: gone.length });
}
