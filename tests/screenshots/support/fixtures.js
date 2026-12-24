/**
 * The made-up family every screenshot shows (public repo: neutral values only, never real data and
 * never words of a UI language). `createFakeData()` returns fresh tables for each scenario, shaped
 * like the rows PostgREST returns, with the embedded relations the app selects already filled in.
 */
import { DEFAULT_CURRENCY } from '../../../src/constants/expenses.js';

/** A fixed, valid UUID per made-up record, so links and keys look like the real ones. */
const uuid = (suffix) => `00000000-0000-4000-8000-${suffix.padStart(12, '0')}`;

export const IDS = Object.freeze({
  FAMILY: uuid('f1'),
  USER_A: uuid('a1'),
  USER_B: uuid('b1'),
  MEMBER_A: uuid('a2'),
  MEMBER_B: uuid('b2'),
  CAR_A: uuid('ca'),
  CAR_B: uuid('cb'),
  CAR_C: uuid('cc'),
  INVITE: uuid('e1'),
});

/** The signed-in person: the family admin. */
export const SIGNED_IN = Object.freeze({
  userId: IDS.USER_A,
  memberId: IDS.MEMBER_A,
  email: 'member-a@example.test',
});

/** Fuels, as seeded by the migrations. */
const FUEL_TYPES = [
  { key: 'petrol', unit: 'l', sort_order: 10 },
  { key: 'diesel', unit: 'l', sort_order: 20 },
  { key: 'lpg', unit: 'l', sort_order: 30 },
  { key: 'cng', unit: 'm3', sort_order: 40 },
  { key: 'electric', unit: 'kwh', sort_order: 50 },
];

/** Expense categories, as seeded by the migrations. */
const CATEGORIES = [
  ['fuel', 10],
  ['maintenance', 20],
  ['tires_wheels', 25],
  ['repair', 30],
  ['parts', 40],
  ['wash', 50],
  ['parking', 60],
  ['insurance', 70],
  ['tax', 80],
  ['other', 90],
].map(([key, sort_order]) => ({ key, sort_order }));

const FUEL_ORDER = Object.fromEntries(FUEL_TYPES.map((fuel) => [fuel.key, fuel.sort_order]));

/**
 * A car row with its fuels and drivers embedded.
 * @param {object} car - columns of the car
 * @param {string[]} fuels - fuel keys
 * @param {string[]} drivers - member ids
 * @returns {object} the row
 */
function vehicle(car, fuels, drivers) {
  return {
    family_id: IDS.FAMILY,
    make: null,
    model: null,
    year: null,
    plate: null,
    initial_odometer_km: 0,
    is_archived: false,
    ...car,
    vehicle_fuel_types: fuels.map((fuel) => ({
      fuel_type: fuel,
      fuel_types: { sort_order: FUEL_ORDER[fuel] },
    })),
    vehicle_drivers: drivers.map((member_id) => ({ member_id })),
  };
}

const MEMBER_NAMES = { [IDS.MEMBER_A]: 'member-a', [IDS.MEMBER_B]: 'member-b' };
const USER_OF = { [IDS.MEMBER_A]: IDS.USER_A, [IDS.MEMBER_B]: IDS.USER_B };

let expenseCount = 0;

/**
 * An expense row with the driver and photo count embedded the way the app selects them.
 * @param {object} values - columns that differ from an everyday entry
 * @returns {object} the row
 */
export function expense(values) {
  expenseCount += 1;
  const driver = values.driver_member_id ?? IDS.MEMBER_A;
  const createdAt = values.created_at ?? `${values.expense_date}T08:00:00.000Z`;
  const { photo_count: photoCount = 0, ...columns } = values;
  return {
    id: uuid(`e${String(expenseCount).padStart(3, '0')}`),
    family_id: IDS.FAMILY,
    vehicle_id: IDS.CAR_A,
    amount_minor: 0,
    bonus_minor: null,
    is_free: false,
    currency: DEFAULT_CURRENCY,
    odometer_km: null,
    odometer_is_approx: false,
    fuel_type: null,
    quantity: null,
    quantity_is_approx: false,
    price_per_unit_minor: null,
    is_full_tank: false,
    description: null,
    driver_member_id: driver,
    remind_after_months: null,
    remind_after_km: null,
    latitude: null,
    longitude: null,
    deleted_at: null,
    created_by: USER_OF[driver],
    updated_by: USER_OF[driver],
    updated_at: createdAt,
    ...columns,
    created_at: createdAt,
    driver: { display_name: MEMBER_NAMES[driver], is_active: true },
    photos: [{ count: photoCount }],
  };
}

/**
 * Fresh tables for one scenario: a family of two, two active cars and an archived one, and half a
 * year of expenses in several categories. Scenarios change them before the page opens when they
 * need another state (no family, no expenses...).
 * @returns {Record<string, object[]>} table name -> rows
 */
export function createFakeData() {
  expenseCount = 0;
  const family = {
    id: IDS.FAMILY,
    name: 'family-a',
    reminder_lead_days: 7,
    reminder_lead_km: 500,
  };
  const familyRef = { id: family.id, name: family.name };
  return {
    families: [family],
    family_members: [
      {
        id: IDS.MEMBER_A,
        family_id: IDS.FAMILY,
        user_id: IDS.USER_A,
        display_name: 'member-a',
        role: 'admin',
        is_active: true,
        family: familyRef,
      },
      {
        id: IDS.MEMBER_B,
        family_id: IDS.FAMILY,
        user_id: IDS.USER_B,
        display_name: 'member-b',
        role: 'member',
        is_active: true,
        family: familyRef,
      },
    ],
    fuel_types: FUEL_TYPES,
    expense_categories: CATEGORIES,
    vehicles: [
      vehicle(
        {
          id: IDS.CAR_A,
          name: 'car-a',
          make: 'make-a',
          model: 'model-a',
          year: 2018,
          plate: 'plate-a',
          initial_odometer_km: 120_000,
        },
        ['petrol', 'lpg'],
        [IDS.MEMBER_A, IDS.MEMBER_B],
      ),
      vehicle(
        { id: IDS.CAR_B, name: 'car-b', make: 'make-b', model: 'model-b', year: 2023 },
        ['electric'],
        [IDS.MEMBER_B],
      ),
      vehicle({ id: IDS.CAR_C, name: 'car-c', is_archived: true }, ['diesel'], [IDS.MEMBER_A]),
    ],
    expenses: [
      expense({
        category_key: 'fuel',
        expense_date: '2026-06-14',
        amount_minor: 185_000,
        fuel_type: 'lpg',
        quantity: 42.5,
        odometer_km: 131_250,
        is_full_tank: true,
        latitude: 50.45,
        longitude: 30.52,
        photo_count: 2,
        created_at: '2026-06-14T16:20:00.000Z',
      }),
      expense({
        category_key: 'fuel',
        expense_date: '2026-06-10',
        amount_minor: 120_000,
        bonus_minor: 15_000,
        fuel_type: 'petrol',
        quantity: 22.3,
        quantity_is_approx: true,
        odometer_km: 130_900,
        driver_member_id: IDS.MEMBER_B,
      }),
      expense({
        category_key: 'wash',
        expense_date: '2026-06-08',
        amount_minor: 35_000,
        description: 'note-a',
      }),
      expense({
        category_key: 'maintenance',
        expense_date: '2026-05-20',
        amount_minor: 640_000,
        odometer_km: 130_000,
        description: 'note-b',
        remind_after_months: 12,
        remind_after_km: 10_000,
      }),
      expense({
        category_key: 'fuel',
        expense_date: '2026-05-18',
        amount_minor: 172_000,
        fuel_type: 'lpg',
        quantity: 40,
        odometer_km: 129_700,
        odometer_is_approx: true,
        is_full_tank: true,
      }),
      expense({
        category_key: 'fuel',
        vehicle_id: IDS.CAR_B,
        expense_date: '2026-05-15',
        amount_minor: 54_000,
        fuel_type: 'electric',
        quantity: 45,
        driver_member_id: IDS.MEMBER_B,
      }),
      expense({
        category_key: 'tires_wheels',
        expense_date: '2025-12-01',
        amount_minor: 1_250_000,
        odometer_km: 127_500,
        remind_after_months: 6,
      }),
      expense({
        category_key: 'insurance',
        expense_date: '2025-12-20',
        amount_minor: 980_000,
        remind_after_months: 6,
      }),
      expense({
        category_key: 'repair',
        expense_date: '2026-01-05',
        amount_minor: 0,
        is_free: true,
        description: 'note-c',
      }),
      expense({
        category_key: 'parking',
        expense_date: '2025-12-20',
        amount_minor: 8_000,
      }),
      expense({
        category_key: 'tax',
        expense_date: '2025-11-01',
        amount_minor: 210_000,
      }),
      expense({
        category_key: 'fuel',
        expense_date: '2025-10-28',
        amount_minor: 160_000,
        fuel_type: 'petrol',
        quantity: 30,
        odometer_km: 121_000,
      }),
    ],
    // The two photos of the newest expense (`photo_count: 2` above): one added by its author, one
    // by the other person.
    expense_photos: ['p1', 'p2'].map((name, index) => ({
      id: uuid(`d${index + 1}`),
      expense_id: uuid('e001'),
      storage_path: `${IDS.FAMILY}/${uuid('e001')}/${name}.jpg`,
      created_by: index === 0 ? IDS.USER_A : IDS.USER_B,
      width: 1200,
      height: 900,
      created_at: `2026-06-14T16:2${index}:00.000Z`,
    })),
    invites: [
      {
        id: IDS.INVITE,
        family_id: IDS.FAMILY,
        token: 'invite-token-a',
        created_at: '2026-06-15T07:00:00.000Z',
        expires_at: '2026-06-16T07:00:00.000Z',
        is_used_up: false,
        revoked_at: null,
      },
    ],
    /** Rows `open_reminders()` returns (tires and insurance above): one overdue, one due soon. */
    open_reminders: [
      {
        expense_id: uuid('e007'),
        vehicle_id: IDS.CAR_A,
        vehicle_name: 'car-a',
        category_key: 'tires_wheels',
        category_sort_order: 25,
        expense_date: '2025-12-01',
        odometer_km: 127_500,
        remind_after_months: 6,
        remind_after_km: null,
        current_odometer_km: 131_250,
      },
      {
        expense_id: uuid('e008'),
        vehicle_id: IDS.CAR_A,
        vehicle_name: 'car-a',
        category_key: 'insurance',
        category_sort_order: 70,
        expense_date: '2025-12-20',
        odometer_km: null,
        remind_after_months: 6,
        remind_after_km: null,
        current_odometer_km: 131_250,
      },
    ],
  };
}
