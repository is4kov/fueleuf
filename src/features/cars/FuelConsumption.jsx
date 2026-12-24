import { useTranslation } from 'react-i18next';

import { DEFAULT_FUEL_UNIT, FUEL_TYPE_KEYS } from '../../constants/expenses.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { calculateConsumption } from '../../lib/expenses/fuelConsumption.js';
import { useFuelFills } from '../../lib/expenses/useExpenses.js';
import { formatConsumption } from '../../lib/format/formatConsumption.js';
import { useFuelTypes } from '../../lib/vehicles/useFuelTypes.js';
import styles from './CarsPage.module.css';

/**
 * How much a car uses per 100 km: the average over its whole history and the last tank (or
 * charge), for each of its fuels on its own. With two or more fuels every figure is approximate:
 * each fuel is divided by all the km driven, because nobody knows which km used which fuel.
 * @param {object} props
 * @param {string} props.familyId - the family
 * @param {import('../../lib/vehicles/vehicleApi.js').Vehicle} props.vehicle - the car
 * @returns {JSX.Element} the section
 */
export default function FuelConsumption({ familyId, vehicle }) {
  const { t, i18n } = useTranslation(NAMESPACES.CARS);
  const fills = useFuelFills(familyId, vehicle.id);
  const fuelTypes = useFuelTypes();

  const loadError = fills.error ?? fuelTypes.error;
  if (loadError) throw loadError;

  const isPending = fills.isPending || fuelTypes.isPending;
  const hasSeveralFuels = vehicle.fuelTypes.length > 1;
  const fuels = isPending
    ? []
    : vehicle.fuelTypes.map((key) => ({
        key,
        isElectric: key === FUEL_TYPE_KEYS.ELECTRIC,
        unit: fuelTypes.data.find((fuel) => fuel.key === key)?.unit ?? DEFAULT_FUEL_UNIT,
        consumption: calculateConsumption(fills.data.filter((fill) => fill.fuelType === key)),
      }));
  const hasFigures = fuels.some((fuel) => fuel.consumption);

  /** One figure with its unit, and "≈" in front when it is approximate. */
  const figure = ({ per100Km, isApprox }, unit) => {
    const value = t('consumption.value', {
      amount: formatConsumption(per100Km, i18n.resolvedLanguage),
      unit: t(`common:fuelUnits.${unit}`),
    });
    return isApprox || hasSeveralFuels ? t('common:approx', { value }) : value;
  };

  return (
    <section className={styles.section} aria-labelledby="car-consumption">
      <h2 className={styles.sectionTitle} id="car-consumption">
        {t(
          vehicle.fuelTypes.includes(FUEL_TYPE_KEYS.ELECTRIC)
            ? 'consumption.titleEnergy'
            : 'consumption.title',
        )}
      </h2>
      {isPending && <p className={styles.muted}>{t('common:loading')}</p>}
      {fuels.map(({ key, unit, isElectric, consumption }) => (
        <div key={key} className={styles.consumption}>
          {hasSeveralFuels && (
            <h3 className={styles.consumptionFuel}>{t(`common:fuelTypes.${key}`)}</h3>
          )}
          {consumption ? (
            <dl className={styles.details}>
              <div className={styles.detailsRow}>
                <dt>{t('consumption.average')}</dt>
                <dd>{figure(consumption.average, unit)}</dd>
              </div>
              <div className={styles.detailsRow}>
                <dt>{t(isElectric ? 'consumption.lastCharge' : 'consumption.lastTank')}</dt>
                <dd>{figure(consumption.lastTank, unit)}</dd>
              </div>
            </dl>
          ) : (
            <p className={styles.muted}>
              {t(isElectric ? 'consumption.notEnoughCharge' : 'consumption.notEnough')}
            </p>
          )}
        </div>
      ))}
      {hasFigures && hasSeveralFuels && (
        <p className={styles.muted}>{t('consumption.severalFuels')}</p>
      )}
    </section>
  );
}
