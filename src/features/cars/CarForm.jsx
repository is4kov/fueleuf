import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import ChoiceFieldset from '../../components/form/ChoiceFieldset.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import TextField from '../../components/form/TextField.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import {
  ODOMETER_MAX_KM,
  VEHICLE_PLATE_MAX_LENGTH,
  VEHICLE_TEXT_MAX_LENGTH,
  VEHICLE_YEAR_MIN,
} from '../../constants/limits.js';
import { carSchema, EMPTY_CAR_VALUES } from './carSchema.js';
import styles from './CarForm.module.css';

/**
 * The car form for adding and editing: name, make, model, year, plate, starting odometer, fuels
 * and drivers. Only the name, one fuel and one driver are required; values are checked by
 * `carSchema`.
 * @param {object} props
 * @param {import('../../lib/vehicles/vehicleApi.js').FuelType[]} props.fuelTypes - fuels to offer
 * @param {Array<{ value: string, label: string }>} [props.drivers] - active members to offer as the
 *   car's drivers; without it the form has no drivers section (an archived car)
 * @param {typeof EMPTY_CAR_VALUES} [props.defaultValues] - starting values (an existing car)
 * @param {string} props.submitLabel - text of the save button (translated)
 * @param {string} props.pendingLabel - text of the save button while saving (translated)
 * @param {boolean} props.isPending - the car is being saved
 * @param {string} [props.error] - why saving failed (translated)
 * @param {(values: import('../../lib/vehicles/vehicleApi.js').VehicleValues) => void} props.onSubmit
 *   - called with the checked values; `driverMemberIds` only when the admin changed the ticks, so
 *   a member who joined while the form was open is not unticked by an unrelated edit
 * @param {(isDirty: boolean) => void} [props.onDirtyChange] - told whether the values differ from
 *   `defaultValues`, e.g. to hold back actions that would leave the page
 * @returns {JSX.Element} the form
 */
export default function CarForm({
  fuelTypes,
  drivers,
  defaultValues = EMPTY_CAR_VALUES,
  submitLabel,
  pendingLabel,
  isPending,
  error,
  onSubmit,
  onDirtyChange,
}) {
  const { t } = useTranslation(NAMESPACES.CARS);
  const {
    register,
    handleSubmit,
    formState: { errors, isDirty, dirtyFields },
  } = useForm({ resolver: zodResolver(carSchema), defaultValues });

  /** Leaves the drivers out unless their ticks changed: the database then keeps (or, for a new
   * car, fills in) the current drivers instead of a list that may be out of date. */
  const submit = (values, event) => {
    const driversDirty = dirtyFields.driverMemberIds;
    const changed = Array.isArray(driversDirty)
      ? driversDirty.some(Boolean)
      : Boolean(driversDirty);
    if (changed) onSubmit(values, event);
    else {
      const { driverMemberIds: _unchanged, ...rest } = values;
      onSubmit(rest, event);
    }
  };

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  /** Translated message of a field's error, with the limits it may mention. */
  const fieldError = (name, max = VEHICLE_TEXT_MAX_LENGTH) =>
    errors[name] &&
    t(errors[name].message, {
      max,
      minYear: VEHICLE_YEAR_MIN,
      maxYear: new Date().getFullYear() + 1,
      maxKm: ODOMETER_MAX_KM,
    });

  return (
    <form className={styles.form} noValidate onSubmit={handleSubmit(submit)}>
      <TextField
        label={t('form.name')}
        hint={t('form.nameHint')}
        autoComplete="off"
        maxLength={VEHICLE_TEXT_MAX_LENGTH}
        error={fieldError('name')}
        {...register('name')}
      />
      <ChoiceFieldset
        legend={t('form.fuelTypes')}
        hint={t('form.fuelTypesHint')}
        options={fuelTypes.map(({ key }) => ({ value: key, label: t(`common:fuelTypes.${key}`) }))}
        error={fieldError('fuelTypes')}
        {...register('fuelTypes')}
      />
      {drivers && (
        <ChoiceFieldset
          legend={t('form.drivers')}
          hint={t('form.driversHint')}
          options={drivers}
          error={fieldError('driverMemberIds')}
          {...register('driverMemberIds')}
        />
      )}
      <TextField
        label={t('form.make')}
        autoComplete="off"
        maxLength={VEHICLE_TEXT_MAX_LENGTH}
        error={fieldError('make')}
        {...register('make')}
      />
      <TextField
        label={t('form.model')}
        autoComplete="off"
        maxLength={VEHICLE_TEXT_MAX_LENGTH}
        error={fieldError('model')}
        {...register('model')}
      />
      <TextField
        label={t('form.year')}
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        error={fieldError('year')}
        {...register('year')}
      />
      <TextField
        label={t('form.plate')}
        autoComplete="off"
        autoCapitalize="characters"
        maxLength={VEHICLE_PLATE_MAX_LENGTH}
        error={fieldError('plate', VEHICLE_PLATE_MAX_LENGTH)}
        {...register('plate')}
      />
      <TextField
        label={t('form.initialOdometer')}
        hint={t('form.initialOdometerHint')}
        inputMode="numeric"
        autoComplete="off"
        error={fieldError('initialOdometerKm')}
        {...register('initialOdometerKm')}
      />
      <FormAlert>{error}</FormAlert>
      <Button type="submit" disabled={isPending}>
        {isPending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}
