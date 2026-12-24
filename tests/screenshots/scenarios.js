/**
 * The screens the screenshot run takes (#83): one scenario per page and state (errors, pop-ups,
 * the result of a tap). A scenario says which page code it shows (`covers`, prefixes of paths
 * under src/features/), so a PR only gets pictures of what it changed (scripts/pick-screenshots.js).
 * Any other app file (shared code, layout, styles, translations) takes every scenario.
 *
 * Fields:
 * - `name`: part of the file name, unique, kebab-case.
 * - `covers`: prefixes of the src/features/ paths whose code the picture shows.
 * - `route`: app route to open.
 * - `prepare(fake)`: optional, changes the fake data or answers before the page opens.
 * - `act({ page, tt })`: optional, reaches the state after the page opens (taps, typing).
 * - `allowPageErrors`: optional, the scenario breaks the page on purpose.
 *
 * Buttons and fields are found by role and translation key (`tt`), never by typed text, and typed
 * values are neutral made-up values. A new page, state, error or pop-up adds its scenario here in
 * the same PR.
 */
import { HISTORY_PERIODS } from '../../src/constants/expenses.js';
import { DISPLAY_NAME_MAX_LENGTH } from '../../src/constants/limits.js';
import { ROUTES } from '../../src/constants/routes.js';
import { authError, dbError } from './support/fakeSupabase.js';
import { expense, IDS, SIGNED_IN } from './support/fixtures.js';

const route = (path, params) =>
  Object.entries(params).reduce((result, [key, value]) => result.replace(`:${key}`, value), path);

/** The newest expense of the made-up data: fuel, with two photos and a location. */
const FIRST_EXPENSE = '00000000-0000-4000-8000-00000000e001';
/** The fuel entry before it, paid partly with bonuses. */
const SECOND_EXPENSE = '00000000-0000-4000-8000-00000000e002';

/** The tick of the countdown on the code step (src/features/auth/useCountdown.js). */
const COUNTDOWN_TICK_MS = 1000;

const NEW_EXPENSE_FOR_CAR_A = `${ROUTES.EXPENSE_NEW}?car=${IDS.CAR_A}`;

// Shared code (src/lib, src/components, src/app, styles, translations) shows on many screens, so
// a change to it takes every scenario: `covers` lists only files under src/features/.
const AUTH = ['src/features/auth/'];
const ONBOARDING = ['src/features/onboarding/'];
const HOME = ['src/features/home/'];
/** The Expenses page; the entries themselves are shared code (src/components/expenses/). */
const HISTORY = ['src/features/expenses/ExpensesPage', 'src/features/expenses/History'];
const EXPENSE_FORM = ['src/features/expenses/'];
const CARS = ['src/features/cars/'];
const FAMILY = ['src/features/family/'];
const JOIN = ['src/features/invite/'];
const SETTINGS = ['src/features/settings/'];
const ERRORS = ['src/features/errors/'];

/** Opens the app as a signed-in person who is not in a family yet. */
const withoutFamily = (fake) => {
  fake.data.family_members = fake.data.family_members.filter(
    (member) => member.user_id !== SIGNED_IN.userId,
  );
};

/** A family that has added nothing yet. */
const withoutCars = (fake) => {
  fake.data.vehicles = [];
  fake.data.expenses = [];
  fake.data.open_reminders = [];
};

/** Makes the signed-in person an ordinary member; the other person becomes the admin. */
const asMember = (fake) => {
  for (const member of fake.data.family_members) {
    member.role = member.user_id === SIGNED_IN.userId ? 'member' : 'admin';
  }
};

/** A name the rules refuse. */
const REFUSED_NAME = '...';

/** Opens the field of a name in Settings; `label` is the translation key of the name's label. */
const openName = async ({ page, tt }, label) => {
  await page
    .getByRole('button', { name: tt('settings:name.changeLabel', { name: tt(label) }) })
    .click();
  await page.getByRole('textbox', { name: tt(label), exact: true }).waitFor();
};

/** Types a name in Settings and presses Save. */
const saveName = async (context, label, name) => {
  const { page, tt } = context;
  await openName(context, label);
  await page.getByRole('textbox', { name: tt(label), exact: true }).fill(name);
  await page.getByRole('button', { name: tt('settings:name.save'), exact: true }).click();
};

/**
 * Gives a car another full tank, so its fuel consumption can be counted.
 * @param {object} fake - the fake backend
 * @param {object} values - car, fuel, date, odometer and quantity
 */
const addFullTank = (fake, values) =>
  fake.data.expenses.push(
    expense({ category_key: 'fuel', amount_minor: 170_000, is_full_tank: true, ...values }),
  );

/** Three full tanks (or charges) of a car, the middle one with a rough quantity. */
const addFullTanks = (fake, values) => {
  addFullTank(fake, {
    ...values,
    expense_date: '2026-05-20',
    odometer_km: 80_000,
    quantity: 50,
  });
  addFullTank(fake, {
    ...values,
    expense_date: '2026-05-30',
    odometer_km: 80_700,
    quantity: 48,
    quantity_is_approx: true,
  });
  addFullTank(fake, { ...values, expense_date: '2026-06-09', odometer_km: 81_300, quantity: 38 });
};

/** Signs out and passes the access password screen. */
const toEmailStep = async ({ page, tt }) => {
  await page.getByLabel(tt('auth:form.accessPassword')).fill('password-a');
  await page.getByRole('button', { name: tt('auth:password.submit') }).click();
  await page.getByLabel(tt('auth:form.email')).waitFor();
};

/**
 * Stops the one-second tick of the "send again" countdown, so it always shows its first number:
 * how many seconds pass before the picture is not up to the app. Timers of other lengths run on.
 */
const stopCountdown = (page) =>
  page.evaluate((tick) => {
    const { setTimeout: original } = window;
    window.setTimeout = (callback, delay, ...rest) =>
      delay === tick ? 0 : original(callback, delay, ...rest);
  }, COUNTDOWN_TICK_MS);

/** From the email step, asks for a code. */
const toCodeStep = async ({ page, tt }) => {
  await toEmailStep({ page, tt });
  await page.getByLabel(tt('auth:form.email')).fill(SIGNED_IN.email);
  await stopCountdown(page);
  await page.getByRole('button', { name: tt('auth:email.submit') }).click();
  await page.getByLabel(tt('auth:form.code')).waitFor();
};

/** Waits until the map in the open map dialog has loaded (its tiles stay grey). */
const mapLoaded = async ({ page, tt }) => {
  await page.getByRole('dialog').waitFor();
  await page.getByText(tt('expenses:location.map.loading')).waitFor({ state: 'hidden' });
};

/** Opens the first entry of the Expenses list. */
const openFirstEntry = async ({ page }) => {
  await page.locator('main details > summary').first().click();
};

/** @type {Array<{ name: string, covers: string[], route: string, prepare?: Function, act?: Function, allowPageErrors?: boolean }>} */
export const SCENARIOS = [
  // Sign-in: the access password first, then email and code.
  {
    name: 'sign-in-password',
    covers: AUTH,
    route: ROUTES.SIGN_IN,
    prepare: (fake) => fake.signOut(),
  },
  {
    name: 'sign-in-password-wrong',
    covers: AUTH,
    route: ROUTES.SIGN_IN,
    prepare: (fake) => {
      fake.signOut();
      fake.respond('POST rpc/check_access_password', { status: 200, body: false });
    },
    act: async ({ page, tt }) => {
      await page.getByLabel(tt('auth:form.accessPassword')).fill('password-a');
      await page.getByRole('button', { name: tt('auth:password.submit') }).click();
      await page.getByRole('alert').or(page.locator('[aria-invalid="true"]')).first().waitFor();
    },
  },
  {
    name: 'sign-in-password-too-many-tries',
    covers: AUTH,
    route: ROUTES.SIGN_IN,
    prepare: (fake) => {
      fake.signOut();
      fake.respond(
        'POST rpc/check_access_password',
        dbError('22023', 'access_password_too_many_tries'),
      );
    },
    act: async ({ page, tt }) => {
      await page.getByLabel(tt('auth:form.accessPassword')).fill('password-a');
      await page.getByRole('button', { name: tt('auth:password.submit') }).click();
      await page.getByRole('alert').first().waitFor();
    },
  },
  {
    name: 'sign-in-email',
    covers: AUTH,
    route: ROUTES.SIGN_IN,
    prepare: (fake) => fake.signOut(),
    act: toEmailStep,
  },
  {
    name: 'sign-in-email-errors',
    covers: AUTH,
    route: ROUTES.SIGN_IN,
    prepare: (fake) => fake.signOut(),
    act: async ({ page, tt }) => {
      await toEmailStep({ page, tt });
      await page.getByLabel(tt('auth:form.email')).fill('member-a');
      await page.getByRole('button', { name: tt('auth:email.submit') }).click();
      await page.locator('[aria-invalid="true"]').first().waitFor();
    },
  },
  {
    name: 'sign-in-code',
    covers: AUTH,
    route: ROUTES.SIGN_IN,
    prepare: (fake) => fake.signOut(),
    act: toCodeStep,
  },
  {
    name: 'sign-in-code-wrong',
    covers: AUTH,
    route: ROUTES.SIGN_IN,
    prepare: (fake) => {
      fake.signOut();
      fake.respond('POST auth/verify', authError('otp_expired', 403));
    },
    act: async ({ page, tt }) => {
      await toCodeStep({ page, tt });
      await page.getByLabel(tt('auth:form.code')).fill('123456');
      await page.getByRole('button', { name: tt('auth:code.submit') }).click();
      await page.locator('[aria-invalid="true"]').first().waitFor();
    },
  },

  // Onboarding: signed in, no family yet.
  {
    name: 'onboarding',
    covers: ONBOARDING,
    route: ROUTES.ONBOARDING,
    prepare: withoutFamily,
  },
  {
    name: 'onboarding-errors',
    covers: ONBOARDING,
    route: ROUTES.ONBOARDING,
    prepare: withoutFamily,
    act: async ({ page, tt }) => {
      await page.getByRole('button', { name: tt('onboarding:form.submit') }).click();
      await page.locator('[aria-invalid="true"]').first().waitFor();
    },
  },
  {
    name: 'onboarding-name-rules',
    covers: ONBOARDING,
    route: ROUTES.ONBOARDING,
    prepare: withoutFamily,
    act: async ({ page, tt }) => {
      await page.getByLabel(tt('onboarding:form.displayName')).fill('a');
      await page.getByLabel(tt('onboarding:form.familyName')).fill('...');
      await page.getByRole('button', { name: tt('onboarding:form.submit') }).click();
      await page.getByText(tt('common:names.onlySymbols')).waitFor();
    },
  },
  {
    name: 'onboarding-first-car',
    covers: [...ONBOARDING, ...CARS],
    route: ROUTES.ONBOARDING,
    prepare: withoutFamily,
    act: async ({ page, tt }) => {
      await page.getByLabel(tt('onboarding:form.displayName')).fill('member-a');
      await page.getByLabel(tt('onboarding:form.familyName')).fill('family-a');
      await page.getByRole('button', { name: tt('onboarding:form.submit') }).click();
      await page.getByRole('heading', { name: tt('cars:onboarding.title') }).waitFor();
    },
  },

  // Home.
  { name: 'home', covers: HOME, route: ROUTES.HOME },
  {
    name: 'home-no-reminders',
    covers: HOME,
    route: ROUTES.HOME,
    prepare: (fake) => {
      fake.data.open_reminders = [];
    },
  },
  { name: 'home-entry-open', covers: HOME, route: ROUTES.HOME, act: openFirstEntry },
  {
    name: 'home-no-expenses',
    covers: HOME,
    route: ROUTES.HOME,
    prepare: (fake) => {
      fake.data.expenses = [];
      fake.data.open_reminders = [];
    },
  },
  { name: 'home-no-cars', covers: HOME, route: ROUTES.HOME, prepare: withoutCars },
  {
    name: 'home-no-cars-member',
    covers: HOME,
    route: ROUTES.HOME,
    prepare: (fake) => {
      withoutCars(fake);
      asMember(fake);
    },
  },
  {
    name: 'home-cars-archived',
    covers: HOME,
    route: ROUTES.HOME,
    prepare: (fake) => {
      for (const car of fake.data.vehicles) car.is_archived = true;
      fake.data.open_reminders = [];
    },
  },
  {
    name: 'home-load-failed',
    covers: HOME,
    route: ROUTES.HOME,
    prepare: (fake) => {
      fake.respond('POST rpc/expense_totals', dbError('XX000', null, 500));
    },
    // The app tries again a few times before it gives up and shows the message.
    act: async ({ page, tt }) => {
      await page.getByRole('button', { name: tt('expenses:history.retry') }).waitFor();
    },
  },

  // Expenses list.
  { name: 'expenses-list', covers: HISTORY, route: ROUTES.EXPENSES },
  {
    name: 'expenses-entry-open',
    covers: HISTORY,
    route: ROUTES.EXPENSES,
    act: openFirstEntry,
  },
  {
    name: 'expenses-entry-bonuses-open',
    covers: HISTORY,
    route: ROUTES.EXPENSES,
    act: async ({ page }) => {
      await page.locator('main details > summary').nth(1).click();
    },
  },
  {
    // A charge of an electric car: its details speak of a full charge, not a full tank.
    name: 'expenses-entry-charge-open',
    covers: HISTORY,
    route: `${ROUTES.EXPENSES}?car=${IDS.CAR_B}`,
    prepare: (fake) =>
      addFullTank(fake, {
        vehicle_id: IDS.CAR_B,
        fuel_type: 'electric',
        expense_date: '2026-06-09',
        odometer_km: 81_300,
        quantity: 38,
      }),
    act: openFirstEntry,
  },
  {
    name: 'expenses-by-category',
    covers: HISTORY,
    route: `${ROUTES.EXPENSES}?period=${HISTORY_PERIODS.ALL}`,
    act: async ({ page, tt }) => {
      await page
        .getByRole('button', { name: tt('expenses:history.totals.showCategories') })
        .click();
    },
  },
  {
    name: 'expenses-custom-period',
    covers: HISTORY,
    route: `${ROUTES.EXPENSES}?period=${HISTORY_PERIODS.CUSTOM}&from=2026-06-10&to=2026-01-01`,
  },
  {
    name: 'expenses-empty',
    covers: HISTORY,
    route: ROUTES.EXPENSES,
    prepare: (fake) => {
      fake.data.expenses = [];
    },
  },
  {
    name: 'expenses-load-failed',
    covers: HISTORY,
    route: ROUTES.EXPENSES,
    prepare: (fake) => {
      fake.respond('GET expenses', dbError('XX000', null, 500));
    },
    // The app tries again a few times before it gives up and shows the message.
    act: async ({ page, tt }) => {
      await page.getByRole('button', { name: tt('expenses:history.retry') }).waitFor();
    },
  },
  {
    name: 'expenses-photo-viewer',
    covers: HISTORY,
    route: ROUTES.EXPENSES,
    act: async ({ page, tt }) => {
      await openFirstEntry({ page });
      await page.getByRole('button', { name: tt('expenses:photos.open', { number: 1 }) }).click();
      await page.getByRole('dialog').waitFor();
    },
  },
  {
    name: 'expenses-map',
    covers: HISTORY,
    route: ROUTES.EXPENSES,
    act: async ({ page, tt }) => {
      await openFirstEntry({ page });
      await page.getByRole('button', { name: tt('expenses:location.show') }).click();
      await mapLoaded({ page, tt });
    },
  },

  // New and edit expense.
  { name: 'expense-new', covers: EXPENSE_FORM, route: NEW_EXPENSE_FOR_CAR_A },
  {
    // Charging an electric car: the unit and the tick box have their own words.
    name: 'expense-new-charge',
    covers: EXPENSE_FORM,
    route: `${ROUTES.EXPENSE_NEW}?car=${IDS.CAR_B}`,
    act: async ({ page, tt }) => {
      await page.getByLabel(tt('expenses:form.category')).selectOption('fuel');
      await page.getByRole('checkbox', { name: tt('expenses:form.fullCharge') }).waitFor();
    },
  },
  {
    name: 'expense-new-errors',
    covers: EXPENSE_FORM,
    route: NEW_EXPENSE_FOR_CAR_A,
    act: async ({ page, tt }) => {
      await page.getByLabel(tt('expenses:form.category')).selectOption('fuel');
      await page.getByRole('button', { name: tt('expenses:new.submit') }).click();
      await page.locator('[aria-invalid="true"]').first().waitFor();
    },
  },
  {
    name: 'expense-new-odometer-jump',
    covers: EXPENSE_FORM,
    route: NEW_EXPENSE_FOR_CAR_A,
    act: async ({ page, tt }) => {
      await page.getByLabel(tt('expenses:form.category')).selectOption('maintenance');
      await page.getByLabel(tt('expenses:form.amount')).fill('1500');
      await page.getByLabel(tt('expenses:form.odometerOptional')).fill('140000');
      await page.getByRole('button', { name: tt('expenses:new.submit') }).click();
      await page.getByRole('button', { name: tt('expenses:jump.confirm') }).waitFor();
    },
  },
  {
    name: 'expense-new-save-failed',
    covers: EXPENSE_FORM,
    route: NEW_EXPENSE_FOR_CAR_A,
    prepare: (fake) => {
      fake.respond('POST expenses', dbError('XX000', null, 500));
    },
    act: async ({ page, tt }) => {
      await page.getByLabel(tt('expenses:form.category')).selectOption('wash');
      await page.getByLabel(tt('expenses:form.amount')).fill('350');
      await page.getByRole('button', { name: tt('expenses:new.submit') }).click();
      await page.getByRole('alert').first().waitFor();
    },
  },
  {
    name: 'expense-new-reminder-other-driver',
    covers: EXPENSE_FORM,
    route: NEW_EXPENSE_FOR_CAR_A,
    act: async ({ page, tt }) => {
      await page.getByLabel(tt('expenses:form.category')).selectOption('maintenance');
      await page.getByLabel(tt('expenses:form.otherDriver')).check();
      await page.getByLabel(tt('expenses:form.remind')).check();
    },
  },
  {
    name: 'expense-edit',
    covers: EXPENSE_FORM,
    route: route(ROUTES.EXPENSE_EDIT, { expenseId: FIRST_EXPENSE }),
  },
  {
    name: 'expense-edit-bonuses',
    covers: EXPENSE_FORM,
    route: route(ROUTES.EXPENSE_EDIT, { expenseId: SECOND_EXPENSE }),
  },
  {
    name: 'expense-edit-delete-confirm',
    covers: EXPENSE_FORM,
    route: route(ROUTES.EXPENSE_EDIT, { expenseId: FIRST_EXPENSE }),
    act: async ({ page, tt }) => {
      await page.getByRole('button', { name: tt('expenses:delete.action') }).click();
    },
  },
  {
    // A member on their own fresh entry: only the photo they added has a remove button (#60).
    name: 'expense-edit-photos-member',
    covers: EXPENSE_FORM,
    route: route(ROUTES.EXPENSE_EDIT, { expenseId: FIRST_EXPENSE }),
    prepare: asMember,
    act: async ({ page, tt }) => {
      await page
        .getByRole('button', { name: tt('expenses:photos.remove', { number: 1 }) })
        .waitFor();
    },
  },
  {
    // The 24 hours ran out while the page was open: the database refuses the delete.
    name: 'expense-edit-photo-delete-refused',
    covers: EXPENSE_FORM,
    route: route(ROUTES.EXPENSE_EDIT, { expenseId: FIRST_EXPENSE }),
    prepare: (fake) => {
      asMember(fake);
      // 20261224000000_expense_photos_delete_limit.sql
      fake.respond('DELETE expense_photos', dbError('42501', 'expense_change_closed', 403));
    },
    act: async ({ page, tt }) => {
      await page.getByRole('button', { name: tt('expenses:photos.remove', { number: 1 }) }).click();
      await page.getByRole('button', { name: tt('expenses:photos.deleteConfirm') }).click();
      await page.getByText(tt('expenses:errors.changeClosed')).waitFor();
    },
  },
  {
    name: 'expense-edit-map',
    covers: EXPENSE_FORM,
    route: route(ROUTES.EXPENSE_EDIT, { expenseId: FIRST_EXPENSE }),
    act: async ({ page, tt }) => {
      await page.getByRole('button', { name: tt('expenses:location.change') }).click();
      await mapLoaded({ page, tt });
    },
  },
  {
    name: 'expense-not-found',
    covers: EXPENSE_FORM,
    route: route(ROUTES.EXPENSE_EDIT, { expenseId: IDS.INVITE }),
  },

  // Cars.
  { name: 'cars', covers: CARS, route: ROUTES.CARS },
  {
    name: 'cars-archived-open',
    covers: CARS,
    route: ROUTES.CARS,
    act: async ({ page }) => {
      await page.locator('main details > summary').first().click();
    },
  },
  {
    // Petrol and LPG: LPG has its figures, petrol has no full tank yet.
    name: 'car',
    covers: CARS,
    route: route(ROUTES.CAR, { carId: IDS.CAR_A }),
    prepare: (fake) =>
      addFullTank(fake, {
        fuel_type: 'lpg',
        expense_date: '2026-06-05',
        odometer_km: 130_800,
        quantity: 112,
      }),
  },
  {
    name: 'car-one-fuel',
    covers: CARS,
    route: route(ROUTES.CAR, { carId: IDS.CAR_C }),
    prepare: (fake) => {
      fake.data.vehicles.find((car) => car.id === IDS.CAR_C).is_archived = false;
      addFullTanks(fake, { vehicle_id: IDS.CAR_C, fuel_type: 'diesel' });
    },
  },
  {
    name: 'car-electric',
    covers: CARS,
    route: route(ROUTES.CAR, { carId: IDS.CAR_B }),
    prepare: (fake) => addFullTanks(fake, { vehicle_id: IDS.CAR_B, fuel_type: 'electric' }),
  },
  {
    // A plug-in hybrid: petrol has its figures, electricity has no full charge yet.
    name: 'car-petrol-electric',
    covers: CARS,
    route: route(ROUTES.CAR, { carId: IDS.CAR_B }),
    prepare: (fake) => {
      const car = fake.data.vehicles.find((vehicle) => vehicle.id === IDS.CAR_B);
      car.vehicle_fuel_types.push({ fuel_type: 'petrol', fuel_types: { sort_order: 10 } });
      addFullTanks(fake, { vehicle_id: IDS.CAR_B, fuel_type: 'petrol' });
    },
  },
  { name: 'car-archived', covers: CARS, route: route(ROUTES.CAR, { carId: IDS.CAR_C }) },
  { name: 'car-new', covers: CARS, route: ROUTES.CAR_NEW },
  {
    name: 'car-new-errors',
    covers: CARS,
    route: ROUTES.CAR_NEW,
    act: async ({ page, tt }) => {
      await page.getByRole('button', { name: tt('cars:new.submit') }).click();
      await page.locator('[aria-invalid="true"]').first().waitFor();
    },
  },
  { name: 'car-edit', covers: CARS, route: route(ROUTES.CAR_EDIT, { carId: IDS.CAR_A }) },
  {
    name: 'car-edit-archive-confirm',
    covers: CARS,
    route: route(ROUTES.CAR_EDIT, { carId: IDS.CAR_A }),
    act: async ({ page, tt }) => {
      await page.getByRole('button', { name: tt('cars:archive.action') }).click();
    },
  },

  // Family and invites.
  { name: 'family', covers: FAMILY, route: ROUTES.FAMILY },
  {
    name: 'family-remove-confirm',
    covers: FAMILY,
    route: ROUTES.FAMILY,
    act: async ({ page, tt }) => {
      await page
        .getByRole('button', { name: tt('family:deactivate.action') })
        .first()
        .click();
    },
  },
  {
    name: 'family-hand-over-confirm',
    covers: FAMILY,
    route: ROUTES.FAMILY,
    act: async ({ page, tt }) => {
      await page
        .getByRole('button', { name: tt('family:handOver.action') })
        .first()
        .click();
    },
  },
  { name: 'family-invite', covers: FAMILY, route: ROUTES.FAMILY_INVITE },
  {
    name: 'family-invite-link',
    covers: FAMILY,
    route: ROUTES.FAMILY_INVITE,
    act: async ({ page, tt }) => {
      await page.getByRole('button', { name: tt('family:invite.create') }).click();
      await page.getByLabel(tt('family:invite.link.label')).waitFor();
    },
  },
  {
    name: 'invite-join',
    covers: JOIN,
    route: route(ROUTES.INVITE, { token: 'invite-token-a' }),
    prepare: withoutFamily,
  },
  {
    name: 'invite-join-name-refused',
    covers: JOIN,
    route: route(ROUTES.INVITE, { token: 'invite-token-a' }),
    prepare: withoutFamily,
    act: async ({ page, tt }) => {
      await page.getByLabel(tt('invite:form.displayName')).fill(REFUSED_NAME);
      await page.getByRole('button', { name: tt('invite:form.submit') }).click();
      await page.getByText(tt('common:names.onlySymbols')).waitFor();
    },
  },
  {
    name: 'invite-expired',
    covers: JOIN,
    route: route(ROUTES.INVITE, { token: 'invite-token-a' }),
    prepare: (fake) => {
      withoutFamily(fake);
      fake.respond('POST rpc/get_invite', {
        status: 200,
        body: [{ family_name: 'family-a', status: 'expired' }],
      });
    },
  },
  {
    name: 'invite-already-in-family',
    covers: JOIN,
    route: route(ROUTES.INVITE, { token: 'invite-token-a' }),
  },

  // Settings, install, errors.
  { name: 'settings', covers: SETTINGS, route: ROUTES.SETTINGS },
  { name: 'settings-member', covers: SETTINGS, route: ROUTES.SETTINGS, prepare: asMember },
  {
    name: 'settings-name-edit',
    covers: SETTINGS,
    route: ROUTES.SETTINGS,
    act: (context) => openName(context, 'settings:account.name'),
  },
  {
    name: 'settings-name-refused',
    covers: SETTINGS,
    route: ROUTES.SETTINGS,
    act: async (context) => {
      await saveName(context, 'settings:account.name', REFUSED_NAME);
      const { page, tt } = context;
      await page.getByText(tt('common:names.onlySymbols')).waitFor();
    },
  },
  {
    name: 'settings-name-too-long',
    covers: SETTINGS,
    route: ROUTES.SETTINGS,
    act: async (context) => {
      await saveName(context, 'settings:account.name', 'x'.repeat(DISPLAY_NAME_MAX_LENGTH + 1));
      const { page, tt } = context;
      await page.getByText(tt('common:names.tooLong', { max: DISPLAY_NAME_MAX_LENGTH })).waitFor();
    },
  },
  {
    name: 'settings-name-saved',
    covers: SETTINGS,
    route: ROUTES.SETTINGS,
    act: async (context) => {
      await saveName(context, 'settings:account.name', 'member-c');
      await context.page.getByText(context.tt('settings:name.saved')).waitFor();
    },
  },
  {
    name: 'settings-family-name-failed',
    covers: SETTINGS,
    route: ROUTES.SETTINGS,
    prepare: (fake) => fake.respond('PATCH families', dbError('fake', null, 500)),
    act: async (context) => {
      await saveName(context, 'settings:family.name', 'family-b');
      await context.page.getByRole('alert').waitFor();
    },
  },
  { name: 'install', covers: ['src/features/install/'], route: ROUTES.INSTALL },
  { name: 'not-found', covers: ERRORS, route: '/no-such-page' },
  {
    name: 'error-page',
    covers: ERRORS,
    route: ROUTES.SETTINGS,
    prepare: (fake) => fake.breakAppFile(/SettingsPage/),
    allowPageErrors: true,
  },
];
