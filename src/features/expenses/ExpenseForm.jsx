import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import CheckboxField from '../../components/form/CheckboxField.jsx';
import ChoiceFieldset from '../../components/form/ChoiceFieldset.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import SelectField from '../../components/form/SelectField.jsx';
import TextAreaField from '../../components/form/TextAreaField.jsx';
import TextField from '../../components/form/TextField.jsx';
import {
  DEFAULT_CURRENCY,
  DEFAULT_FUEL_UNIT,
  EXPENSE_CATEGORY_KEYS,
  FUEL_TYPE_KEYS,
} from '../../constants/expenses.js';
import { NAMESPACES } from '../../constants/i18n.js';
import {
  EXPENSE_AMOUNT_MAX_MINOR,
  EXPENSE_DESCRIPTION_MAX_LENGTH,
  FUEL_PRICE_PER_UNIT_MAX_MINOR,
  FUEL_QUANTITY_FRACTION_DIGITS,
  FUEL_QUANTITY_MAX,
  ODOMETER_MAX_KM,
  REMINDER_KM_MAX,
  REMINDER_MONTHS_MAX,
} from '../../constants/limits.js';
import { todayIsoDate } from '../../lib/date/isoDate.js';
import { fuelValueMinor, paidPerUnitMinor } from '../../lib/expenses/fuelPrice.js';
import {
  odometerNeighborsQuery,
  useLatestExpenses,
  useOdometerNeighbors,
} from '../../lib/expenses/useExpenses.js';
import { formatDate } from '../../lib/format/formatDate.js';
import { formatKm } from '../../lib/format/formatKm.js';
import { currencySymbol, formatMoney } from '../../lib/format/formatMoney.js';
import { parseDecimal, parseMoney } from '../../lib/number/decimal.js';
import { newerEntryThan, reminderClearedBy } from '../../lib/reminders/dueReminders.js';
import styles from './ExpenseForm.module.css';
import { expenseSchema, toExpenseFormValues } from './expenseSchema.js';
import { checkOdometer, ODOMETER_ISSUES } from './odometerCheck.js';
import { pickOdometer } from './photoReading.js';
import { driverChoices } from './driverChoices.js';
import LocationField from './LocationField.jsx';

/** Error type of an odometer that does not fit the car's other entries; its message is ready text. */
const ODOMETER_ORDER_ERROR = 'odometerOrder';

/** Locale keys of the odometer issues that block saving. */
const BLOCKING_ODOMETER_KEYS = Object.freeze({
  [ODOMETER_ISSUES.BELOW_PREVIOUS]: 'form.errors.odometerBelowPrevious',
  [ODOMETER_ISSUES.ABOVE_NEXT]: 'form.errors.odometerAboveNext',
});

/**
 * The expense form for adding and editing. The fuel fields show for the fuel category only. Values
 * are checked by `expenseSchema`; on save, the odometer is also checked against the car's entries
 * just before and after the date: out of order blocks (or asks to confirm, when the reading or the
 * one it is compared with is approximate), a jump over 2,000 km asks to confirm.
 * @param {object} props
 * @param {string} props.familyId - the family
 * @param {import('../../lib/vehicles/vehicleApi.js').Vehicle[]} props.vehicles - cars to offer
 * @param {string[]} props.categories - category keys, in order
 * @param {import('../../lib/vehicles/vehicleApi.js').FuelType[]} props.fuelTypes - every fuel, for units
 * @param {Array<{ value: string, label: string }>} props.members - names of the members who may be
 *   the driver: everyone in the family, plus an edited entry's driver who has left it
 * @param {string} props.memberId - the signed-in member: the driver unless "someone else's" is ticked
 * @param {import('./expenseSchema.js').ExpenseFormValues} props.defaultValues - starting values
 * @param {string} [props.expenseId] - the expense being edited, left out of the odometer check
 * @param {string} props.submitLabel - text of the save button (translated)
 * @param {string} props.pendingLabel - text of the save button while saving (translated)
 * @param {boolean} props.isPending - the expense is being saved
 * @param {boolean} [props.isBlocked] - saving waits (e.g. photos are still being prepared)
 * @param {import('react').ReactNode} [props.children] - more fields after the description (photos)
 * @param {import('../../lib/receipts/parseReceiptText.js').ReceiptValues | null} [props.photoValues]
 *   - values read from photos: each fills its field once, unless the user already typed there, and
 *   the field is marked "from photo" until it is changed. Saving is the confirmation.
 * @param {import('../../lib/reminders/reminderApi.js').OpenReminder[]} [props.openReminders] -
 *   reminders that still count: the form says when the new entry would clear one
 * @param {string} [props.error] - why saving failed (translated)
 * @param {(values: import('../../lib/expenses/expenseApi.js').ExpenseValues) => void} props.onSubmit
 *   - called with the checked values
 * @returns {JSX.Element} the form
 */
export default function ExpenseForm({
  familyId,
  vehicles,
  categories,
  fuelTypes,
  members,
  memberId,
  defaultValues,
  expenseId,
  isBlocked = false,
  children,
  photoValues = null,
  openReminders = [],
  submitLabel,
  pendingLabel,
  isPending,
  error,
  onSubmit,
}) {
  const { t, i18n } = useTranslation(NAMESPACES.EXPENSES);
  const language = i18n.resolvedLanguage;
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    setError,
    setFocus,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm({ resolver: zodResolver(expenseSchema), defaultValues });
  const [
    vehicleId,
    categoryKey,
    expenseDate,
    fuelType,
    amount,
    isFree,
    paidWithBonuses,
    bonus,
    quantity,
    quantityIsApprox,
    odometerKm,
    odometerIsApprox,
    pricePerUnit,
    remind,
    location,
  ] = useWatch({
    control,
    name: [
      'vehicleId',
      'categoryKey',
      'expenseDate',
      'fuelType',
      'amount',
      'isFree',
      'paidWithBonuses',
      'bonus',
      'quantity',
      'quantityIsApprox',
      'odometerKm',
      'odometerIsApprox',
      'pricePerUnit',
      'remind',
      'location',
    ],
  });
  /**
   * An odometer question the user is asked to confirm (a big jump, or a rough reading out of
   * order), with the inputs it was found for.
   */
  const [question, setQuestion] = useState(null);
  const [checkFailed, setCheckFailed] = useState(false);
  /** "Someone else's expense" is ticked: the driver is picked from the car's other drivers. */
  const [isOtherDriver, setIsOtherDriver] = useState(
    Boolean(defaultValues.driverMemberId) && defaultValues.driverMemberId !== memberId,
  );
  const questionRef = useRef(null);

  const isFuel = categoryKey === EXPENSE_CATEGORY_KEYS.FUEL;
  const withBonuses = isFuel && paidWithBonuses && !isFree;
  const clearedReminder = reminderClearedBy(openReminders, { vehicleId, categoryKey, expenseDate });
  // Only the newest entry of a car and category counts: a reminder on an older one never shows.
  const latest = useLatestExpenses(isFuel ? undefined : familyId, vehicleId);
  const newerEntry =
    remind && !isFuel
      ? newerEntryThan(latest.data ?? [], { categoryKey, expenseDate, expenseId })
      : undefined;
  const vehicle = vehicles.find((car) => car.id === vehicleId);
  const carFuels = vehicle?.fuelTypes ?? [];
  const startKm = vehicle?.initialOdometerKm ?? 0;
  const carFuelsKey = carFuels.join(',');
  // An edited entry keeps its driver while its car stays, even one who no longer drives it.
  const keptDriverId =
    expenseId && vehicleId === defaultValues.vehicleId ? defaultValues.driverMemberId : null;
  const driverChoice = driverChoices({
    members,
    memberId,
    carDriverIds: vehicle ? vehicle.driverMemberIds : null,
    keptDriverId,
  });
  // The tick box shows only when someone else can be picked; with nobody else, it does not count.
  const canPickOther = driverChoice.canBeSelf && driverChoice.others.length > 0;
  const isPickingOther = canPickOther && isOtherDriver;
  const showDriverSelect = !driverChoice.canBeSelf || isPickingOther;
  const otherDriversKey = driverChoice.others.map((option) => option.value).join(',');
  const shownFuel = fuelType || carFuels[0];
  const isElectric = shownFuel === FUEL_TYPE_KEYS.ELECTRIC;
  const unitKey = fuelTypes.find((fuel) => fuel.key === shownFuel)?.unit ?? DEFAULT_FUEL_UNIT;
  const unit = t(`common:fuelUnits.${unitKey}`);
  // The fuel's price counts the bonuses too, so a fill-up paid with bonuses is not "cheaper".
  const paidMinor = paidPerUnitMinor(
    isFree
      ? null
      : fuelValueMinor(
          parseMoney(amount, DEFAULT_CURRENCY),
          withBonuses ? parseMoney(bonus, DEFAULT_CURRENCY) : null,
        ),
    parseDecimal(quantity, FUEL_QUANTITY_FRACTION_DIGITS),
  );
  const neighbors = useOdometerNeighbors(familyId, vehicleId, expenseDate, expenseId);
  const previous = neighbors.data?.previous;
  const isQuestionCurrent =
    question?.odometerKm === odometerKm &&
    question.odometerIsApprox === odometerIsApprox &&
    question.vehicleId === vehicleId &&
    question.expenseDate === expenseDate;

  // A car with one fuel gets it picked; a fuel the newly picked car does not take is cleared.
  useEffect(() => {
    const fuels = carFuelsKey ? carFuelsKey.split(',') : [];
    if (fuels.length === 1) setValue('fuelType', fuels[0]);
    else if (!fuels.includes(fuelType)) setValue('fuelType', '');
    // Runs when the car changes, not on every fuel pick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carFuelsKey, setValue]);

  // The driver follows the car and the tick box: the person adding it, or one of the car's other
  // drivers. A pick the newly chosen car does not allow is cleared; back on an edited entry's own
  // car, its driver comes back.
  useEffect(() => {
    const current = getValues('driverMemberId');
    const allowed = otherDriversKey.split(',');
    if (!showDriverSelect) {
      if (current !== memberId) setValue('driverMemberId', memberId);
    } else if (!allowed.includes(current)) {
      setValue('driverMemberId', allowed.includes(keptDriverId) ? keptDriverId : '');
    }
    // Runs when the car, its drivers or the tick box change, not on every pick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otherDriversKey, showDriverSelect, keptDriverId, memberId, setValue]);

  // Ticking the free tick box clears what was paid, so unticking starts from an empty amount and no bonuses.
  useEffect(() => {
    if (!isFree) return;
    setValue('amount', '');
    setValue('paidWithBonuses', false);
    setValue('bonus', '');
    setValue('pricePerUnit', '');
  }, [isFree, setValue]);

  useEffect(() => {
    if (isQuestionCurrent) questionRef.current?.focus();
  }, [isQuestionCurrent]);

  /** Values a photo put into the form, by field: the field shows a "from photo" mark while it holds it. */
  const [fromPhoto, setFromPhoto] = useState({});
  /** Fields a photo already filled: later photos never change them. */
  const filledFromPhoto = useRef(new Set());
  /** Puts a value read from a photo into a field the user has not typed in. */
  const fillFromPhoto = (name, value) => {
    if (value === undefined || value === null || value === '') return;
    if (filledFromPhoto.current.has(name) || dirtyFields[name]) return;
    filledFromPhoto.current.add(name);
    setValue(name, value);
    setFromPhoto((current) => ({ ...current, [name]: value }));
  };

  useEffect(() => {
    if (!photoValues) return;
    const form = toExpenseFormValues(
      {
        expenseDate: photoValues.expenseDate,
        amountMinor: photoValues.amountMinor,
        quantity: photoValues.quantity,
        pricePerUnitMinor: photoValues.pricePerUnitMinor,
      },
      language,
    );
    // Quantity × price matched an amount: the photo is a fuel receipt.
    if (photoValues.quantity !== null) fillFromPhoto('categoryKey', EXPENSE_CATEGORY_KEYS.FUEL);
    fillFromPhoto('expenseDate', form.expenseDate);
    if (!isFree) {
      fillFromPhoto('amount', form.amount);
      fillFromPhoto('pricePerUnit', form.pricePerUnit);
    }
    fillFromPhoto('quantity', form.quantity);
    // Runs when new photo values arrive; the fill rules read the form as it is then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoValues]);

  // The fuel only when the car takes it (a car picked later still gets it).
  useEffect(() => {
    const fuel = photoValues?.fuelType;
    if (fuel && carFuelsKey.split(',').includes(fuel)) fillFromPhoto('fuelType', fuel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoValues, carFuelsKey]);

  // The odometer only when exactly one number fits the car's history at the expense date, so it
  // waits for the date read from the photo and for the car's entries around that date.
  const photoDate = photoValues?.expenseDate;
  const isDateSettled = !photoDate || expenseDate === photoDate || Boolean(dirtyFields.expenseDate);
  const isHistoryReady = neighbors.isSuccess && !neighbors.isFetching;
  const nextKm = neighbors.data?.next?.odometerKm ?? null;
  useEffect(() => {
    const candidates = photoValues?.odometerCandidates ?? [];
    if (candidates.length === 0 || !isDateSettled || !isHistoryReady) return;
    const km = pickOdometer(candidates, previous?.odometerKm ?? null, startKm, nextKm);
    if (km !== null) fillFromPhoto('odometerKm', String(km));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoValues, isDateSettled, isHistoryReady, previous, nextKm, startKm]);

  /** Current values of the fields a photo can fill, to tell whether the photo's value is still there. */
  const current = {
    categoryKey,
    expenseDate,
    amount,
    quantity,
    pricePerUnit,
    fuelType,
    odometerKm,
  };
  /** The "from photo" mark of a field, while it still holds the photo's value. */
  const photoHint = (name) =>
    fromPhoto[name] !== undefined && current[name] === fromPhoto[name]
      ? t('photos.reading.check')
      : undefined;

  /**
   * Symbol for the money field labels (their `{{currency}}`). The form saves no currency, so every
   * entry it writes is in the default one (the database accepts only that one for now).
   */
  const currencySign = currencySymbol(DEFAULT_CURRENCY, language);

  /** Message parameters of each field's errors (limits shown in the user's language). */
  const errorParams = {
    amount: { max: formatMoney(EXPENSE_AMOUNT_MAX_MINOR, DEFAULT_CURRENCY, language) },
    bonus: { max: formatMoney(EXPENSE_AMOUNT_MAX_MINOR, DEFAULT_CURRENCY, language) },
    quantity: { max: new Intl.NumberFormat(language).format(FUEL_QUANTITY_MAX) },
    pricePerUnit: { max: formatMoney(FUEL_PRICE_PER_UNIT_MAX_MINOR, DEFAULT_CURRENCY, language) },
    odometerKm: { maxKm: formatKm(ODOMETER_MAX_KM, language) },
    description: { max: EXPENSE_DESCRIPTION_MAX_LENGTH },
    remindAfterMonths: { max: REMINDER_MONTHS_MAX },
    remindAfterKm: { maxKm: formatKm(REMINDER_KM_MAX, language) },
  };

  /** Translated message of a field's error. */
  const fieldError = (name) => {
    const fieldErrorValue = errors[name];
    if (!fieldErrorValue) return undefined;
    if (fieldErrorValue.type === ODOMETER_ORDER_ERROR) return fieldErrorValue.message;
    return t(fieldErrorValue.message, errorParams[name]);
  };

  /**
   * Message key of a blocking odometer issue. An entry without a date is the car's starting
   * odometer, which has its own wording.
   */
  const blockingKey = ({ issue, entry }) =>
    entry.expenseDate === null ? 'form.errors.odometerBelowStart' : BLOCKING_ODOMETER_KEYS[issue];

  /** Describes another entry of the car for a message: its reading and date. */
  const entryParams = (entry) => ({
    km: entry.isApprox
      ? t('common:approx', { value: formatKm(entry.odometerKm, language) })
      : formatKm(entry.odometerKm, language),
    date: entry.expenseDate && formatDate(entry.expenseDate, language),
  });

  /** The text of an odometer question: a big jump, or a rough reading out of order. */
  const questionText = ({ issue, entry, distanceKm }) => {
    const fromStart = entry.expenseDate === null;
    if (issue === ODOMETER_ISSUES.BIG_JUMP)
      return fromStart
        ? t('jump.questionFromStart', { distance: formatKm(distanceKm, language) })
        : t('jump.question', {
            distance: formatKm(distanceKm, language),
            date: formatDate(entry.expenseDate, language),
          });
    if (fromStart) return t('jump.approxBelowStart', entryParams(entry));
    return t(
      issue === ODOMETER_ISSUES.BELOW_PREVIOUS ? 'jump.approxBelow' : 'jump.approxAbove',
      entryParams(entry),
    );
  };

  /** Checks the odometer against the car's other entries, then saves (or asks to confirm). */
  const checkAndSave = async (values) => {
    setCheckFailed(false);
    if (values.odometerKm !== null) {
      let around;
      try {
        around = await queryClient.fetchQuery({
          ...odometerNeighborsQuery(familyId, values.vehicleId, values.expenseDate, expenseId),
          staleTime: 0,
        });
      } catch {
        setCheckFailed(true);
        return;
      }
      const found = checkOdometer(values.odometerKm, around, startKm, values.odometerIsApprox);
      if (found && BLOCKING_ODOMETER_KEYS[found.issue] && !found.canConfirm) {
        setError(
          'odometerKm',
          {
            type: ODOMETER_ORDER_ERROR,
            message: t(blockingKey(found), entryParams(found.entry)),
          },
          { shouldFocus: true },
        );
        return;
      }
      if (found && !isQuestionCurrent) {
        setQuestion({ odometerKm, odometerIsApprox, vehicleId, expenseDate, found });
        return;
      }
    }
    setQuestion(null);
    onSubmit(values);
  };

  const submit = handleSubmit(checkAndSave);

  return (
    <form className={styles.form} noValidate onSubmit={submit}>
      <SelectField
        label={t('form.car')}
        placeholder={t('form.choose')}
        options={vehicles.map((vehicle) => ({ value: vehicle.id, label: vehicle.name }))}
        error={fieldError('vehicleId')}
        {...register('vehicleId')}
      />
      <SelectField
        label={t('form.category')}
        placeholder={t('form.choose')}
        options={categories.map((key) => ({
          value: key,
          label: t(`common:expenseCategories.${key}`),
        }))}
        hint={photoHint('categoryKey')}
        error={fieldError('categoryKey')}
        {...register('categoryKey')}
      />
      <TextField
        label={t('form.date')}
        type="date"
        max={todayIsoDate()}
        hint={photoHint('expenseDate')}
        error={fieldError('expenseDate')}
        {...register('expenseDate')}
      />
      {/* A free entry has no money: the amount (and bonuses) are hidden and saved as 0. */}
      {!isFree && (
        <TextField
          label={t(withBonuses ? 'form.amountWithBonuses' : 'form.amount', {
            currency: currencySign,
          })}
          hint={
            photoHint('amount') ?? t(withBonuses ? 'form.amountWithBonusesHint' : 'form.amountHint')
          }
          inputMode="decimal"
          autoComplete="off"
          error={fieldError('amount')}
          {...register('amount')}
        />
      )}
      <CheckboxField label={t('form.free')} hint={t('form.freeHint')} {...register('isFree')} />
      {isFuel && !isFree && (
        <CheckboxField label={t('form.paidWithBonuses')} {...register('paidWithBonuses')} />
      )}
      {withBonuses && (
        <TextField
          label={t('form.bonus', { currency: currencySign })}
          hint={t('form.bonusHint')}
          inputMode="decimal"
          autoComplete="off"
          error={fieldError('bonus')}
          {...register('bonus')}
        />
      )}

      {isFuel && (
        <>
          {carFuels.length > 0 ? (
            <ChoiceFieldset
              legend={t('form.fuelType')}
              type="radio"
              options={carFuels.map((key) => ({ value: key, label: t(`common:fuelTypes.${key}`) }))}
              hint={photoHint('fuelType')}
              error={fieldError('fuelType')}
              {...register('fuelType')}
            />
          ) : (
            <p className={styles.info}>{t('form.fuelPickCarFirst')}</p>
          )}
          <div className={styles.group}>
            <TextField
              label={t('form.quantity', { unit })}
              hint={photoHint('quantity')}
              inputMode="decimal"
              autoComplete="off"
              error={fieldError('quantity')}
              {...register('quantity')}
            />
            <CheckboxField
              label={t('form.approx')}
              aria-label={t('form.quantityApprox')}
              {...register('quantityIsApprox')}
            />
            {/* Always present while fuel is shown, so screen readers announce the price as it changes. */}
            <p className={styles.info} role="status">
              {paidMinor !== null &&
                t(quantityIsApprox ? 'form.paidPerUnitApprox' : 'form.paidPerUnit', {
                  price: formatMoney(paidMinor, DEFAULT_CURRENCY, language),
                  unit,
                })}
            </p>
          </div>
          {!isFree && (
            <TextField
              label={t('form.pricePerUnit', { unit, currency: currencySign })}
              hint={photoHint('pricePerUnit') ?? t('form.pricePerUnitHint')}
              inputMode="decimal"
              autoComplete="off"
              error={fieldError('pricePerUnit')}
              {...register('pricePerUnit')}
            />
          )}
          <CheckboxField
            label={t(isElectric ? 'form.fullCharge' : 'form.fullTank')}
            hint={t(isElectric ? 'form.fullChargeHint' : 'form.fullTankHint')}
            {...register('isFullTank')}
          />
        </>
      )}

      <TextField
        label={t(isFuel ? 'form.odometer' : 'form.odometerOptional')}
        hint={
          photoHint('odometerKm') ??
          (previous
            ? t('form.odometerPrevious', entryParams(previous))
            : startKm > 0
              ? t('form.odometerStart', { km: formatKm(startKm, language) })
              : undefined)
        }
        inputMode="numeric"
        autoComplete="off"
        error={fieldError('odometerKm')}
        {...register('odometerKm')}
      />
      {/* Only a reading that is there can be rough: the mark would be dropped on save otherwise. */}
      {odometerKm.trim() !== '' && (
        <CheckboxField
          label={t('form.approx')}
          aria-label={t('form.odometerApprox')}
          {...register('odometerIsApprox')}
        />
      )}
      {canPickOther && (
        <CheckboxField
          label={t('form.otherDriver')}
          checked={isOtherDriver}
          onChange={(event) => setIsOtherDriver(event.target.checked)}
        />
      )}
      {showDriverSelect && (
        <SelectField
          label={t('form.driver')}
          hint={driverChoice.canBeSelf ? undefined : t('form.driverNotYourCar')}
          placeholder={t('form.choose')}
          options={driverChoice.others}
          error={fieldError('driverMemberId')}
          {...register('driverMemberId')}
        />
      )}
      <TextAreaField
        label={t('form.description')}
        hint={t('form.descriptionHint')}
        maxLength={EXPENSE_DESCRIPTION_MAX_LENGTH}
        error={fieldError('description')}
        {...register('description')}
      />
      <LocationField
        value={location}
        onChange={(point) => setValue('location', point, { shouldDirty: true })}
      />
      {/* Always present, so screen readers announce the note when the car or category changes. */}
      <p className={styles.note} role="status">
        {clearedReminder &&
          t('form.clearsReminder', {
            category: t(`common:expenseCategories.${categoryKey}`),
            date: formatDate(clearedReminder.expenseDate, language),
          })}
      </p>
      {/* The next fill-up would clear a fuel reminder at once, so fuel has none. */}
      {!isFuel && (
        <CheckboxField
          label={t('form.remind')}
          hint={t('form.remindHint')}
          {...register('remind')}
        />
      )}
      {!isFuel && remind && (
        <>
          <TextField
            label={t('form.remindAfterMonths')}
            inputMode="numeric"
            autoComplete="off"
            error={fieldError('remindAfterMonths')}
            {...register('remindAfterMonths')}
          />
          <TextField
            label={t('form.remindAfterKm')}
            hint={t('form.remindAfterKmHint')}
            inputMode="numeric"
            autoComplete="off"
            error={fieldError('remindAfterKm')}
            {...register('remindAfterKm')}
          />
        </>
      )}
      {/* Always present, so screen readers announce the note when it appears. */}
      <p className={styles.note} role="status">
        {newerEntry &&
          t('form.reminderHidden', {
            category: t(`common:expenseCategories.${categoryKey}`),
            date: formatDate(newerEntry.expenseDate, language),
          })}
      </p>
      {children}

      {isQuestionCurrent && (
        <div className={styles.confirm}>
          <p ref={questionRef} tabIndex={-1}>
            {questionText(question.found)}
          </p>
          <div className={styles.actions}>
            <Button
              disabled={isPending || isSubmitting || isBlocked}
              onClick={handleSubmit(onSubmit)}
            >
              {t('jump.confirm')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setQuestion(null);
                setFocus('odometerKm');
              }}
            >
              {t('jump.fix')}
            </Button>
          </div>
        </div>
      )}

      <FormAlert>{error ?? (checkFailed ? t('common:errors.saveFailed') : undefined)}</FormAlert>
      {!isQuestionCurrent && (
        <Button type="submit" disabled={isPending || isSubmitting || isBlocked}>
          {isPending ? pendingLabel : submitLabel}
        </Button>
      )}
    </form>
  );
}
