import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { NAMESPACES } from '../../constants/i18n.js';
import styles from './CarForm.module.css';

/**
 * The fuels a car takes, as a group of checkboxes (a bi-fuel car ticks two). Spread React Hook
 * Form's `register('fuelTypes')` into it: every checkbox shares the field, so the value is the
 * array of ticked keys.
 * @param {object} props
 * @param {import('../../lib/vehicles/vehicleApi.js').FuelType[]} props.fuelTypes - fuels to offer
 * @param {string} [props.error] - error text (translated)
 * @returns {JSX.Element} the fieldset
 */
export default function FuelTypeFieldset({ fuelTypes, error, ...registration }) {
  const { t } = useTranslation(NAMESPACES.CARS);
  const errorId = `${useId()}-error`;

  return (
    <fieldset
      className={styles.fieldset}
      data-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
    >
      <legend className={styles.legend}>{t('form.fuelTypes')}</legend>
      <p className={styles.hint}>{t('form.fuelTypesHint')}</p>
      <div className={styles.options}>
        {fuelTypes.map(({ key }) => (
          <label key={key} className={styles.option}>
            <input className={styles.checkbox} type="checkbox" value={key} {...registration} />
            <span>{t(`common:fuelTypes.${key}`)}</span>
          </label>
        ))}
      </div>
      {error && (
        <p className={styles.error} id={errorId}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
