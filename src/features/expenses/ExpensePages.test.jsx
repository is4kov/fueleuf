import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/routes.jsx';
import { EXPENSE_PHOTOS_MAX } from '../../constants/limits.js';
import { STORAGE_KEYS } from '../../constants/storage.js';
import {
  createExpense,
  deleteExpense,
  fetchExpense,
  fetchExpenseCategories,
  fetchLatestExpenses,
  fetchOdometerNeighbors,
  updateExpense,
} from '../../lib/expenses/expenseApi.js';
import { fetchFamilyMembers, fetchMembership } from '../../lib/family/familyApi.js';
import { notifyNewExpense } from '../../lib/notifications/pushApi.js';
import {
  addExpensePhoto,
  deleteExpensePhoto,
  discardExpensePhotos,
  fetchExpensePhotos,
} from '../../lib/photos/expensePhotoApi.js';
import { shrinkPhoto } from '../../lib/photos/shrinkPhoto.js';
import { readPhoto } from '../../lib/receipts/readPhoto.js';
import { fetchFuelTypes, fetchVehicles } from '../../lib/vehicles/vehicleApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import { SIGN } from '../../test/money.js';
import { tt } from '../../test/i18n.js';
import { DEFAULT_CURRENCY } from '../../constants/expenses.js';
import { DEFAULT_LANGUAGE } from '../../constants/i18n.js';
import { toExpenseFormValues } from './expenseSchema.js';

vi.mock('../../lib/family/familyApi.js', () => ({
  fetchMembership: vi.fn(),
  fetchFamilyMembers: vi.fn(),
}));
vi.mock('../../lib/reminders/reminderApi.js', () => ({
  dismissReminder: vi.fn(),
  fetchOpenReminders: vi.fn(async () => []),
  fetchReminderSettings: vi.fn(async () => ({ leadDays: 7, leadKm: 500 })),
}));
vi.mock('../../lib/vehicles/vehicleApi.js', () => ({
  fetchFuelTypes: vi.fn(),
  fetchVehicles: vi.fn(),
}));
vi.mock('../../lib/expenses/expenseApi.js', () => ({
  createExpense: vi.fn(),
  deleteExpense: vi.fn(),
  fetchExpense: vi.fn(),
  fetchExpenseCategories: vi.fn(),
  fetchLatestExpenses: vi.fn(),
  fetchFuelFills: vi.fn(async () => []),
  fetchOdometerNeighbors: vi.fn(),
  updateExpense: vi.fn(),
}));

vi.mock('../../lib/notifications/pushApi.js', async (importOriginal) => ({
  ...(await importOriginal()),
  notifyNewExpense: vi.fn(async () => {}),
}));
vi.mock('../../lib/photos/expensePhotoApi.js', () => ({
  addExpensePhoto: vi.fn(),
  deleteExpensePhoto: vi.fn(),
  discardExpensePhotos: vi.fn(),
  fetchExpensePhotos: vi.fn(),
}));
vi.mock('../../lib/photos/shrinkPhoto.js', async (importOriginal) => ({
  ...(await importOriginal()),
  shrinkPhoto: vi.fn(),
}));

vi.mock('../../lib/receipts/readPhoto.js', () => ({ readPhoto: vi.fn() }));
vi.mock('../../lib/receipts/textReader.js', () => ({
  isTextReaderDownloaded: () => true,
  releaseTextReader: vi.fn(),
}));

/** What a photo with nothing to read gives. */
const NOTHING_READ = Object.freeze({
  expenseDate: null,
  amountMinor: null,
  quantity: null,
  pricePerUnitMinor: null,
  fuelType: null,
  odometerCandidates: [],
});
/** Made-up values read from a fuel receipt photo. */
const RECEIPT_READ = Object.freeze({
  ...NOTHING_READ,
  expenseDate: '2026-12-01',
  amountMinor: 220_597,
  quantity: 26.61,
  pricePerUnitMinor: 8290,
  fuelType: 'lpg',
});
/** The form text of values read from a photo. */
const asTyped = (values) => toExpenseFormValues(values, DEFAULT_LANGUAGE);

/** Made-up picked files and the shrunk photo the stubbed `shrinkPhoto` gives for each. */
const pickedFiles = (count) =>
  Array.from(
    { length: count },
    (_, index) => new File([`photo-${index}`], `photo-${index}.jpg`, { type: 'image/jpeg' }),
  );
const SHRUNK = { blob: new Blob(['jpeg'], { type: 'image/jpeg' }), width: 20, height: 10 };
const STORED_PHOTO = {
  id: 'photo-1',
  storagePath: 'family-1/expense-1/photo-1.jpg',
  createdBy: 'user-1',
  width: 20,
  height: 10,
  url: 'https://example.com/photo-1.jpg',
};

/** Field labels, read from the locale files when a test runs (they are loaded in the test setup). */
const amountLabel = () => tt('expenses:form.amount', { currency: SIGN });
const litersLabel = () => tt('expenses:form.quantity', { unit: tt('common:fuelUnits.l') });

const FAMILY = { id: 'family-1', name: 'family-a' };
const SESSION = { user: { id: 'user-1', email: 'driver@example.com' } };
const GREY = {
  id: 'car-1',
  name: 'car-a',
  make: null,
  model: null,
  year: null,
  plate: null,
  initialOdometerKm: 0,
  isArchived: false,
  fuelTypes: ['petrol', 'lpg'],
  driverMemberIds: ['member-1', 'member-2'],
};
const BLUE = { ...GREY, id: 'car-2', name: 'car-e', fuelTypes: ['diesel'] };
const OLD = { ...GREY, id: 'car-3', name: 'car-d', isArchived: true, fuelTypes: ['petrol'] };
const REPAIR = {
  id: 'expense-1',
  vehicleId: 'car-1',
  categoryKey: 'repair',
  expenseDate: '2026-12-05',
  amountMinor: 350_000,
  currency: DEFAULT_CURRENCY,
  odometerKm: 120_500,
  fuelType: null,
  quantity: null,
  pricePerUnitMinor: null,
  isFullTank: null,
  description: 'note-a',
  driverMemberId: 'member-2',
  driverName: 'member-b',
  isDriverActive: true,
  // Added by the signed-in member an hour ago, so they may still change it (#39).
  createdBy: 'user-1',
  createdAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
};

/**
 * Renders the real routes at `path` for a member (or the admin).
 * @param {string | { pathname: string, state?: object }} path
 * @param {{ role?: 'admin' | 'member' }} [options]
 */
async function renderAt(path, { role = 'member' } = {}) {
  fetchMembership.mockResolvedValue({
    id: 'member-1',
    displayName: 'member-a',
    role,
    family: FAMILY,
  });
  const result = renderWithProviders({ routes, path, session: SESSION });
  // The first test pays for loading the lazy page module, which can take over a second on CI.
  await screen.findByRole('heading', { level: 1 }, { timeout: 5000 });
  return result;
}

beforeEach(() => {
  fetchFamilyMembers.mockResolvedValue([
    { id: 'member-1', userId: 'user-1', displayName: 'member-a', role: 'admin' },
    { id: 'member-2', userId: 'user-2', displayName: 'member-b', role: 'member' },
  ]);
  fetchVehicles.mockResolvedValue([GREY, BLUE, OLD]);
  fetchFuelTypes.mockResolvedValue([
    { key: 'petrol', unit: 'l' },
    { key: 'diesel', unit: 'l' },
    { key: 'lpg', unit: 'l' },
  ]);
  fetchExpenseCategories.mockResolvedValue(['fuel', 'repair', 'other']);
  fetchLatestExpenses.mockResolvedValue([]);
  fetchOdometerNeighbors.mockResolvedValue({ previous: null, next: null });
  fetchExpense.mockResolvedValue(REPAIR);
  createExpense.mockResolvedValue('expense-9');
  updateExpense.mockResolvedValue(undefined);
  deleteExpense.mockResolvedValue(undefined);
  fetchExpensePhotos.mockResolvedValue([]);
  addExpensePhoto.mockResolvedValue(undefined);
  deleteExpensePhoto.mockResolvedValue(undefined);
  discardExpensePhotos.mockResolvedValue(undefined);
  shrinkPhoto.mockResolvedValue(SHRUNK);
  readPhoto.mockResolvedValue(NOTHING_READ);
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:photo');
  vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);
});

describe('NewExpensePage', () => {
  it('is the Add tab; saves for the car in the link and goes back with a notice', async () => {
    const user = userEvent.setup();
    const { router, container } = await renderAt({
      pathname: '/expenses/new',
      search: '?car=car-2',
      state: { returnTo: '/cars/car-2' },
    });

    expect(screen.getByRole('link', { name: tt('common:nav.add') })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const car = await screen.findByLabelText(tt('expenses:form.car'));
    expect(car).toHaveValue('car-2');
    expect(screen.getAllByRole('option').map((option) => option.textContent)).not.toContain(
      'car-d',
    );
    // The person adding it is the driver until "someone else's expense" is ticked (#57).
    expect(
      screen.getByRole('checkbox', { name: tt('expenses:form.otherDriver') }),
    ).not.toBeChecked();
    expect(screen.queryByLabelText(tt('expenses:form.driver'))).not.toBeInTheDocument();
    expect(await getA11yViolations(container)).toEqual([]);

    await user.selectOptions(screen.getByLabelText(tt('expenses:form.category')), 'fuel');
    await user.type(screen.getByLabelText(amountLabel()), '1999,90');
    await user.type(screen.getByLabelText(litersLabel()), '38');
    await user.type(screen.getByLabelText(tt('expenses:form.odometer')), '50 000');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars/car-2'));
    expect(createExpense).toHaveBeenCalledWith(
      'family-1',
      expect.objectContaining({
        vehicleId: 'car-2',
        categoryKey: 'fuel',
        fuelType: 'diesel',
        amountMinor: 199_990,
        quantity: 38,
        odometerKm: 50_000,
        driverMemberId: 'member-1',
      }),
    );
    expect(await screen.findByText(tt('expenses:notices.saved'))).toHaveAttribute('role', 'status');
    expect(localStorage.getItem(STORAGE_KEYS.LAST_CAR)).toBe('car-2');
    // The car's other drivers are told about the new entry (#55).
    expect(notifyNewExpense).toHaveBeenCalledWith('expense-9');
  });

  it('pre-fills a draft passed in the navigation state', async () => {
    await renderAt({
      pathname: '/expenses/new',
      state: {
        draft: { vehicleId: 'car-1', categoryKey: 'fuel', amountMinor: 125_050, quantity: 25.5 },
      },
    });

    expect(await screen.findByLabelText(amountLabel())).toHaveValue('1250,50');
    expect(screen.getByLabelText(tt('expenses:form.car'))).toHaveValue('car-1');
    expect(screen.getByLabelText(litersLabel())).toHaveValue('25,5');
  });

  it('explains a car archived while the form was open', async () => {
    createExpense.mockRejectedValue({ code: '22023', hint: 'vehicle_archived' });
    const user = userEvent.setup();
    await renderAt({ pathname: '/expenses/new', search: '?car=car-1' });

    await user.selectOptions(await screen.findByLabelText(tt('expenses:form.category')), 'other');
    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(tt('expenses:errors.carArchived'));
    expect(notifyNewExpense).not.toHaveBeenCalled();
  });

  it('uploads the picked photos after saving the expense', async () => {
    const user = userEvent.setup();
    const { router, container } = await renderAt({
      pathname: '/expenses/new',
      search: '?car=car-1',
      state: { returnTo: '/cars/car-1' },
    });

    await user.selectOptions(await screen.findByLabelText(tt('expenses:form.category')), 'other');
    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.upload(screen.getByLabelText(tt('expenses:photos.add')), pickedFiles(2));

    expect(
      await screen.findByRole('img', { name: tt('expenses:photos.photo', { number: 2 }) }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(tt('expenses:photos.count', { count: 2, max: EXPENSE_PHOTOS_MAX })),
    ).toBeInTheDocument();
    expect(await getA11yViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars/car-1'));
    expect(addExpensePhoto).toHaveBeenCalledTimes(2);
    expect(addExpensePhoto).toHaveBeenCalledWith(
      'family-1',
      'expense-9',
      expect.any(String),
      SHRUNK,
    );
  });

  it('fills empty fields from a receipt photo and marks each one for checking', async () => {
    readPhoto.mockResolvedValue(RECEIPT_READ);
    const user = userEvent.setup();
    const { container } = await renderAt({ pathname: '/expenses/new', search: '?car=car-1' });

    await user.upload(await screen.findByLabelText(tt('expenses:photos.add')), pickedFiles(1));

    const typed = asTyped(RECEIPT_READ);
    // The amount field is there from the start: wait for the photo's value, not for the field.
    await waitFor(() => expect(screen.getByLabelText(amountLabel())).toHaveValue(typed.amount));
    expect(screen.getByLabelText(tt('expenses:form.category'))).toHaveValue('fuel');
    expect(screen.getByLabelText(tt('expenses:form.date'))).toHaveValue(RECEIPT_READ.expenseDate);
    await waitFor(() => expect(screen.getByLabelText(litersLabel())).toHaveValue(typed.quantity));
    expect(screen.getByRole('radio', { name: tt('common:fuelTypes.lpg') })).toBeChecked();
    // Category, date, amount, fuel, quantity and price are all marked.
    expect(screen.getAllByText(tt('expenses:photos.reading.check'))).toHaveLength(6);
    const fields = ['expenseDate', 'amount', 'quantity', 'pricePerUnit', 'fuelType'].map((name) =>
      tt(`expenses:photos.reading.fields.${name}`),
    );
    expect(
      screen.getByText(
        tt('expenses:photos.reading.photoNote', {
          number: 1,
          note: tt('expenses:photos.reading.found', {
            fields: new Intl.ListFormat(DEFAULT_LANGUAGE, { type: 'conjunction' }).format(fields),
          }),
        }),
      ),
    ).toBeInTheDocument();
    expect(await getA11yViolations(container)).toEqual([]);

    // Changing a filled value takes its mark away.
    await user.clear(screen.getByLabelText(amountLabel()));
    await user.type(screen.getByLabelText(amountLabel()), '100');
    expect(screen.getAllByText(tt('expenses:photos.reading.check'))).toHaveLength(5);
  });

  it('never overwrites what the user typed', async () => {
    readPhoto.mockResolvedValue(RECEIPT_READ);
    const user = userEvent.setup();
    await renderAt({ pathname: '/expenses/new', search: '?car=car-1' });

    await user.selectOptions(await screen.findByLabelText(tt('expenses:form.category')), 'other');
    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.upload(screen.getByLabelText(tt('expenses:photos.add')), pickedFiles(1));

    await waitFor(() =>
      expect(screen.getByLabelText(tt('expenses:form.date'))).toHaveValue(RECEIPT_READ.expenseDate),
    );
    expect(screen.getByLabelText(amountLabel())).toHaveValue('100');
    expect(screen.getByLabelText(tt('expenses:form.category'))).toHaveValue('other');
  });

  it('fills the odometer from a dashboard photo when one number fits the car history', async () => {
    fetchOdometerNeighbors.mockResolvedValue({
      previous: { odometerKm: 136_000, expenseDate: '2026-11-20', isApprox: false },
      next: null,
    });
    readPhoto.mockResolvedValue({ ...NOTHING_READ, odometerCandidates: [12_345, 136_953] });
    const user = userEvent.setup();
    await renderAt({ pathname: '/expenses/new', search: '?car=car-1' });

    await user.upload(await screen.findByLabelText(tt('expenses:photos.add')), pickedFiles(1));

    await waitFor(() =>
      expect(screen.getByLabelText(tt('expenses:form.odometerOptional'))).toHaveValue('136953'),
    );
    expect(screen.getByText(tt('expenses:photos.reading.check'))).toBeInTheDocument();
  });

  it('says when a photo has nothing to read or could not be read', async () => {
    readPhoto.mockResolvedValueOnce(NOTHING_READ).mockRejectedValueOnce(new Error('reader'));
    const user = userEvent.setup();
    await renderAt({ pathname: '/expenses/new', search: '?car=car-1' });

    await user.upload(await screen.findByLabelText(tt('expenses:photos.add')), pickedFiles(2));

    const note = (number, key) =>
      tt('expenses:photos.reading.photoNote', {
        number,
        note: tt(`expenses:photos.reading.${key}`),
      });
    expect(await screen.findByText(note(1, 'nothing'))).toBeInTheDocument();
    expect(await screen.findByText(note(2, 'failed'))).toBeInTheDocument();
    expect(screen.getByLabelText(amountLabel())).toHaveValue('');
  });

  it('removes a picked photo before saving', async () => {
    const user = userEvent.setup();
    await renderAt({ pathname: '/expenses/new', search: '?car=car-1' });

    await user.upload(await screen.findByLabelText(tt('expenses:photos.add')), pickedFiles(1));
    await user.click(
      await screen.findByRole('button', { name: tt('expenses:photos.remove', { number: 1 }) }),
    );

    expect(
      screen.queryByRole('img', { name: tt('expenses:photos.photo', { number: 1 }) }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(tt('expenses:photos.count', { count: 0, max: EXPENSE_PHOTOS_MAX })),
    ).toBeInTheDocument();
  });

  it('explains a file that is not a picture and keeps the others', async () => {
    shrinkPhoto.mockRejectedValueOnce(Object.assign(new Error('decode'), { reason: 'notImage' }));
    const user = userEvent.setup();
    await renderAt({ pathname: '/expenses/new', search: '?car=car-1' });

    await user.upload(await screen.findByLabelText(tt('expenses:photos.add')), pickedFiles(2));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      tt('expenses:photos.errors.notImage'),
    );
    expect(
      await screen.findByRole('img', { name: tt('expenses:photos.photo', { number: 1 }) }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(tt('expenses:photos.count', { count: 1, max: EXPENSE_PHOTOS_MAX })),
    ).toBeInTheDocument();
  });

  it('keeps the expense when a photo fails to upload and offers a retry', async () => {
    addExpensePhoto.mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    const { router } = await renderAt({
      pathname: '/expenses/new',
      search: '?car=car-1',
      state: { returnTo: '/cars/car-1' },
    });

    await user.selectOptions(await screen.findByLabelText(tt('expenses:form.category')), 'other');
    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.upload(screen.getByLabelText(tt('expenses:photos.add')), pickedFiles(2));
    await screen.findByRole('img', { name: tt('expenses:photos.photo', { number: 2 }) });
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    expect(await screen.findByText(tt('expenses:photos.uploadFailed', { count: 1 }))).toHaveFocus();
    expect(createExpense).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText(amountLabel())).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: tt('expenses:photos.retry') }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars/car-1'));
    expect(addExpensePhoto).toHaveBeenCalledTimes(3);
    // The retry reuses the failed photo's id, so it finishes that try instead of adding a photo.
    expect(addExpensePhoto.mock.calls[2][2]).toBe(addExpensePhoto.mock.calls[0][2]);
    expect(createExpense).toHaveBeenCalledTimes(1);
  });

  it('gives up on failed photos: removes what got through, then leaves', async () => {
    addExpensePhoto.mockRejectedValueOnce(new Error('offline'));
    const user = userEvent.setup();
    const { router } = await renderAt({
      pathname: '/expenses/new',
      search: '?car=car-1',
      state: { returnTo: '/cars/car-1' },
    });

    await user.selectOptions(await screen.findByLabelText(tt('expenses:form.category')), 'other');
    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.upload(screen.getByLabelText(tt('expenses:photos.add')), pickedFiles(1));
    await screen.findByRole('img', { name: tt('expenses:photos.photo', { number: 1 }) });
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));
    await user.click(await screen.findByRole('button', { name: tt('expenses:photos.skip') }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars/car-1'));
    expect(discardExpensePhotos).toHaveBeenCalledWith([addExpensePhoto.mock.calls[0][2]]);
  });

  it('says so when the database refuses photos over the limit, without a retry', async () => {
    addExpensePhoto.mockRejectedValueOnce({ code: '22023', hint: 'expense_photo_limit' });
    const user = userEvent.setup();
    await renderAt({ pathname: '/expenses/new', search: '?car=car-1' });

    await user.selectOptions(await screen.findByLabelText(tt('expenses:form.category')), 'other');
    await user.type(screen.getByLabelText(amountLabel()), '100');
    await user.upload(screen.getByLabelText(tt('expenses:photos.add')), pickedFiles(1));
    await screen.findByRole('img', { name: tt('expenses:photos.photo', { number: 1 }) });
    await user.click(screen.getByRole('button', { name: tt('expenses:new.submit') }));

    expect(
      await screen.findByText(tt('expenses:photos.errors.limit', { max: EXPENSE_PHOTOS_MAX })),
    ).toHaveFocus();
    expect(
      screen.queryByRole('button', { name: tt('expenses:photos.retry') }),
    ).not.toBeInTheDocument();
  });

  it('asks the admin to add a car first when there is no active car', async () => {
    fetchVehicles.mockResolvedValue([OLD]);
    await renderAt('/expenses/new', { role: 'admin' });

    expect(await screen.findByText(tt('expenses:new.noCarsAdmin'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: tt('expenses:new.addCar') })).toHaveAttribute(
      'href',
      '/cars/new',
    );
    expect(screen.queryByLabelText(tt('expenses:form.car'))).not.toBeInTheDocument();
  });
});

describe('EditExpensePage', () => {
  it('shows a note instead of the form to a member who may no longer change the entry', async () => {
    fetchExpense.mockResolvedValue({ ...REPAIR, createdAt: '2026-01-01T08:00:00Z' });
    const { container } = await renderAt({
      pathname: '/expenses/expense-1/edit',
      state: { returnTo: '/expenses' },
    });

    expect(await screen.findByText(tt('expenses:errors.changeClosed'))).toBeInTheDocument();
    expect(screen.queryByLabelText(amountLabel())).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: tt('expenses:delete.action') }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: tt('expenses:edit.back') })).toBeInTheDocument();
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it("shows the note for another member's entry, even a new one", async () => {
    fetchExpense.mockResolvedValue({ ...REPAIR, createdBy: 'user-2' });
    await renderAt('/expenses/expense-1/edit');
    expect(await screen.findByText(tt('expenses:errors.changeClosed'))).toBeInTheDocument();
  });

  it('lets the admin edit an old entry someone else added', async () => {
    fetchExpense.mockResolvedValue({
      ...REPAIR,
      createdBy: 'user-2',
      createdAt: '2026-01-01T08:00:00Z',
    });
    await renderAt('/expenses/expense-1/edit', { role: 'admin' });

    expect(await screen.findByLabelText(amountLabel())).toHaveValue('3500');
    expect(screen.queryByText(tt('expenses:errors.changeClosed'))).not.toBeInTheDocument();
  });

  it('explains a save the database refuses because the time ran out', async () => {
    updateExpense.mockRejectedValue({ code: '42501', hint: 'expense_change_closed' });
    const user = userEvent.setup();
    await renderAt('/expenses/expense-1/edit');

    await screen.findByLabelText(amountLabel());
    await user.click(screen.getByRole('button', { name: tt('expenses:edit.submit') }));

    expect(await screen.findByText(tt('expenses:errors.changeClosed'))).toBeInTheDocument();
  });

  it('saves changes and goes back to the car with a notice', async () => {
    const user = userEvent.setup();
    const { router, container } = await renderAt('/expenses/expense-1/edit');

    const amount = await screen.findByLabelText(amountLabel());
    expect(amount).toHaveValue('3500');
    expect(screen.getByLabelText(tt('expenses:form.driver'))).toHaveValue('member-2');
    expect(await getA11yViolations(container)).toEqual([]);
    await user.clear(amount);
    await user.type(amount, '3600');
    await user.click(screen.getByRole('button', { name: tt('expenses:edit.submit') }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars/car-1'));
    expect(notifyNewExpense).not.toHaveBeenCalled();
    expect(updateExpense).toHaveBeenCalledWith(
      'expense-1',
      expect.objectContaining({ amountMinor: 360_000, description: 'note-a' }),
    );
    expect(fetchOdometerNeighbors).toHaveBeenCalledWith('car-1', '2026-12-05', 'expense-1');
    expect(await screen.findByText(tt('expenses:notices.saved'))).toHaveAttribute('role', 'status');
  });

  it('deletes after a confirmation', async () => {
    const user = userEvent.setup();
    const { router } = await renderAt('/expenses/expense-1/edit');

    await user.click(await screen.findByRole('button', { name: tt('expenses:delete.action') }));
    expect(screen.getByText(tt('expenses:delete.question'))).toHaveFocus();
    await user.click(screen.getByRole('button', { name: tt('expenses:delete.confirm') }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/cars/car-1'));
    expect(deleteExpense).toHaveBeenCalledWith('expense-1');
    expect(await screen.findByText(tt('expenses:notices.deleted'))).toHaveAttribute(
      'role',
      'status',
    );
  });

  it('shows the stored photos and deletes one for good after a question', async () => {
    fetchExpensePhotos.mockResolvedValue([STORED_PHOTO]);
    const user = userEvent.setup();
    const { container } = await renderAt('/expenses/expense-1/edit');

    expect(
      await screen.findByRole('img', { name: tt('expenses:photos.photo', { number: 1 }) }),
    ).toHaveAttribute('src', STORED_PHOTO.url);
    expect(await getA11yViolations(container)).toEqual([]);
    await user.click(
      screen.getByRole('button', { name: tt('expenses:photos.remove', { number: 1 }) }),
    );
    expect(screen.getByText(tt('expenses:photos.deleteQuestion'))).toHaveFocus();
    await user.click(screen.getByRole('button', { name: tt('expenses:photos.deleteConfirm') }));

    await waitFor(() =>
      expect(deleteExpensePhoto).toHaveBeenCalledWith(STORED_PHOTO, expect.anything()),
    );
    expect(fetchExpensePhotos).toHaveBeenCalledWith('expense-1');
  });

  it('waits to add photos until the stored ones are counted', async () => {
    fetchExpensePhotos.mockReturnValue(new Promise(() => {}));
    await renderAt('/expenses/expense-1/edit');

    expect(await screen.findByLabelText(tt('expenses:photos.add'))).toBeDisabled();
  });

  it('offers a member to delete only the photos they added', async () => {
    fetchExpensePhotos.mockResolvedValue([
      { ...STORED_PHOTO, createdBy: 'user-2' },
      { ...STORED_PHOTO, id: 'photo-2' },
    ]);
    const { container } = await renderAt('/expenses/expense-1/edit');

    expect(
      await screen.findByRole('button', { name: tt('expenses:photos.remove', { number: 2 }) }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: tt('expenses:photos.open', { number: 1 }) }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: tt('expenses:photos.remove', { number: 1 }) }),
    ).not.toBeInTheDocument();
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('offers the admin to delete any photo', async () => {
    fetchExpensePhotos.mockResolvedValue([{ ...STORED_PHOTO, createdBy: 'user-2' }]);
    await renderAt('/expenses/expense-1/edit', { role: 'admin' });

    expect(
      await screen.findByRole('button', { name: tt('expenses:photos.remove', { number: 1 }) }),
    ).toBeInTheDocument();
  });

  it.each([
    [
      'the database refuses it',
      { code: '42501', hint: 'expense_change_closed' },
      'errors.changeClosed',
    ],
    ['the request fails', new Error('offline'), 'photos.errors.deleteFailed'],
  ])('says why a photo was not deleted when %s', async (_, error, key) => {
    fetchExpensePhotos.mockResolvedValue([STORED_PHOTO]);
    deleteExpensePhoto.mockRejectedValue(error);
    const user = userEvent.setup();
    await renderAt('/expenses/expense-1/edit');

    await user.click(
      await screen.findByRole('button', { name: tt('expenses:photos.remove', { number: 1 }) }),
    );
    await user.click(screen.getByRole('button', { name: tt('expenses:photos.deleteConfirm') }));

    expect(await screen.findByText(tt(`expenses:${key}`))).toBeInTheDocument();
  });

  it('counts stored photos toward the limit', async () => {
    fetchExpensePhotos.mockResolvedValue(
      Array.from({ length: EXPENSE_PHOTOS_MAX }, (_, index) => ({
        ...STORED_PHOTO,
        id: `photo-${index}`,
      })),
    );
    await renderAt('/expenses/expense-1/edit');

    expect(
      await screen.findByText(
        tt('expenses:photos.count', { count: EXPENSE_PHOTOS_MAX, max: EXPENSE_PHOTOS_MAX }),
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(tt('expenses:photos.add'))).toBeDisabled();
  });

  it('keeps only the photos that fit and says why', async () => {
    fetchExpensePhotos.mockResolvedValue(
      Array.from({ length: EXPENSE_PHOTOS_MAX - 1 }, (_, index) => ({
        ...STORED_PHOTO,
        id: `photo-${index}`,
      })),
    );
    const user = userEvent.setup();
    await renderAt('/expenses/expense-1/edit');

    await screen.findByText(
      tt('expenses:photos.count', { count: EXPENSE_PHOTOS_MAX - 1, max: EXPENSE_PHOTOS_MAX }),
    );
    await user.upload(screen.getByLabelText(tt('expenses:photos.add')), pickedFiles(3));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      tt('expenses:photos.errors.limit', { max: EXPENSE_PHOTOS_MAX }),
    );
    expect(
      await screen.findByText(
        tt('expenses:photos.count', { count: EXPENSE_PHOTOS_MAX, max: EXPENSE_PHOTOS_MAX }),
      ),
    ).toBeInTheDocument();
    expect(shrinkPhoto).toHaveBeenCalledTimes(1);
  });

  it('keeps a former driver and an archived car of an old entry', async () => {
    fetchExpense.mockResolvedValue({
      ...REPAIR,
      vehicleId: 'car-3',
      driverMemberId: 'member-0',
      driverName: 'member-f',
    });
    await renderAt('/expenses/expense-1/edit');

    expect(await screen.findByLabelText(tt('expenses:form.car'))).toHaveValue('car-3');
    expect(screen.getByText(tt('expenses:edit.archivedCar'))).toBeInTheDocument();
    expect(screen.getByLabelText(tt('expenses:form.driver'))).toHaveValue('member-0');
    expect(
      screen.getByRole('option', { name: tt('expenses:form.formerMember', { name: 'member-f' }) }),
    ).toBeInTheDocument();
  });

  it('explains a missing or deleted expense', async () => {
    fetchExpense.mockResolvedValue(null);
    await renderAt('/expenses/gone/edit');

    expect(await screen.findByText(tt('expenses:notFound'))).toBeInTheDocument();
  });
});
