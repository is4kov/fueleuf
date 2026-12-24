import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DISPLAY_NAME_MAX_LENGTH } from '../../src/constants/limits.js';
import { createAdminClient, createPublicClient } from './supabaseClient.js';

/** Postgres error codes the RLS tests expect. */
export const PG = {
  INSUFFICIENT_PRIVILEGE: '42501',
  FOREIGN_KEY_VIOLATION: '23503',
  CHECK_VIOLATION: '23514',
  INVALID_PARAMETER_VALUE: '22023',
  UNIQUE_VIOLATION: '23505',
  GENERATED_ALWAYS: '428C9',
  NO_DATA_FOUND: 'P0002',
};

/**
 * Throws when a setup query failed, so a broken fixture never looks like a passing check.
 * @template T
 * @param {{ data: T, error: unknown }} result
 * @returns {T}
 */
export function must({ data, error }) {
  if (error) throw new Error(`Fixture query failed: ${JSON.stringify(error)}`);
  return data;
}

/**
 * Creates a confirmed user with made-up credentials and returns a client signed in as them.
 * @param {import('@supabase/supabase-js').SupabaseClient} admin
 * @param {string} label
 */
export async function createSignedInUser(admin, label) {
  const email = `${label}-${randomUUID()}@example.com`;
  const password = randomBytes(18).toString('base64url');
  const { user } = must(
    await admin.auth.admin.createUser({ email, password, email_confirm: true }),
  );
  const client = createPublicClient();
  must(await client.auth.signInWithPassword({ email, password }));
  return { userId: user.id, client };
}

/**
 * Hex literal of a random invite token's SHA-256, in the form PostgREST accepts for `bytea`.
 * @returns {string}
 */
export function randomTokenHash() {
  return `\\x${createHash('sha256').update(randomBytes(32)).digest('hex')}`;
}

/**
 * A made-up family: an admin, an active member and a deactivated member (each signed in), one
 * bi-fuel car (petrol + lpg), one fuel expense added by the member and one invite. Data is created
 * with the secret key.
 * @param {string} label short tag used in names and emails, e.g. 'a'
 */
export async function createFamily(label) {
  const admin = createAdminClient();
  const users = {
    admin: await createSignedInUser(admin, `${label}-admin`),
    member: await createSignedInUser(admin, `${label}-member`),
    inactive: await createSignedInUser(admin, `${label}-inactive`),
  };

  const family = must(
    await admin
      .from('families')
      .insert({ name: `family-${label}`, created_by: users.admin.userId })
      .select()
      .single(),
  );

  const memberRows = must(
    await admin
      .from('family_members')
      // Every row lists every column: a bulk insert sends null for a missing one, not the default.
      .insert(
        [
          { userId: users.admin.userId, name: `admin-${label}`, role: 'admin', isActive: true },
          { userId: users.member.userId, name: `member-${label}`, role: 'member', isActive: true },
          {
            userId: users.inactive.userId,
            name: `former-${label}`,
            role: 'member',
            isActive: false,
          },
        ].map(({ userId, name, role, isActive }) => ({
          family_id: family.id,
          user_id: userId,
          // The longest name the database takes (#106); long labels are cut.
          display_name: name.slice(0, DISPLAY_NAME_MAX_LENGTH),
          role,
          is_active: isActive,
        })),
      )
      .select(),
  );
  const memberId = (userId) => memberRows.find((row) => row.user_id === userId).id;

  // A car must have a fuel when the transaction ends, so car and fuels go in one call.
  const vehicleId = must(
    await admin.rpc('create_vehicle', {
      p_family_id: family.id,
      p_name: `car-${label}`,
      p_make: null,
      p_model: null,
      p_year: null,
      p_plate: null,
      p_initial_odometer_km: 100_000,
      p_fuel_types: ['petrol', 'lpg'],
    }),
  );
  const vehicle = must(await admin.from('vehicles').select().eq('id', vehicleId).single());

  const expense = must(
    await admin
      .from('expenses')
      .insert({
        family_id: family.id,
        vehicle_id: vehicle.id,
        category_key: 'fuel',
        amount_minor: 150_000,
        odometer_km: 100_400,
        fuel_type: 'lpg',
        quantity: 40,
        price_per_unit_minor: 3_750,
        is_full_tank: true,
        driver_member_id: memberId(users.member.userId),
        // Added by the member just now, so they may still change it (#39).
        created_by: users.member.userId,
      })
      .select()
      .single(),
  );

  const invite = must(
    await admin
      .from('invites')
      .insert({ family_id: family.id, token_hash: randomTokenHash() })
      .select()
      .single(),
  );

  return {
    family,
    vehicle,
    expense,
    invite,
    members: {
      admin: memberId(users.admin.userId),
      member: memberId(users.member.userId),
      inactive: memberId(users.inactive.userId),
    },
    userIds: {
      admin: users.admin.userId,
      member: users.member.userId,
      inactive: users.inactive.userId,
    },
    as: { admin: users.admin.client, member: users.member.client, inactive: users.inactive.client },
  };
}

/**
 * Removes the families (their rows cascade) and their users.
 * @param {Array<Awaited<ReturnType<typeof createFamily>>>} families
 */
export async function removeFamilies(families) {
  const admin = createAdminClient();
  for (const fixture of families.filter(Boolean)) {
    must(await admin.from('expenses').delete().eq('family_id', fixture.family.id));
    must(await admin.from('families').delete().eq('id', fixture.family.id));
    for (const userId of Object.values(fixture.userIds)) {
      must(await admin.auth.admin.deleteUser(userId));
    }
  }
}
