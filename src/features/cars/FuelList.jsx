import { useTranslation } from 'react-i18next';

import styles from './CarsPage.module.css';

/**
 * The fuels of a car as small labels, one per fuel key, translated (`common:fuelTypes.<key>`).
 * @param {object} props
 * @param {string[]} props.fuelTypes - fuel keys, in display order
 * @param {string} [props.label] - accessible name of the list (translated)
 * @returns {JSX.Element} the list
 */
export default function FuelList({ fuelTypes, label }) {
  const { t } = useTranslation();
  return (
    <ul className={styles.fuels} aria-label={label}>
      {fuelTypes.map((key) => (
        <li key={key} className={styles.fuel}>
          {t(`fuelTypes.${key}`)}
        </li>
      ))}
    </ul>
  );
}
