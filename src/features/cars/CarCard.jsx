import { Link, generatePath } from 'react-router';

import { ROUTES } from '../../constants/routes.js';
import styles from './CarsPage.module.css';
import FuelList from './FuelList.jsx';

/**
 * One car in the list: its name, make, model and plate, and its fuels. Opens the car's page.
 * @param {{ vehicle: import('../../lib/vehicles/vehicleApi.js').Vehicle }} props
 * @returns {JSX.Element} the list item
 */
export default function CarCard({ vehicle }) {
  const subtitle = [vehicle.make, vehicle.model, vehicle.plate].filter(Boolean).join(' · ');

  return (
    <li>
      <Link className={styles.card} to={generatePath(ROUTES.CAR, { carId: vehicle.id })}>
        <span className={styles.cardName}>{vehicle.name}</span>
        {subtitle && <span className={styles.muted}>{subtitle}</span>}
        <FuelList fuelTypes={vehicle.fuelTypes} />
      </Link>
    </li>
  );
}
