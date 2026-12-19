import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { getCurrentPoint, LocationError } from '../../lib/location/geolocation.js';
import styles from './LocationField.module.css';

/**
 * The optional place of an expense (#56). Empty, it offers "Use my location", which asks the
 * phone where it is (the browser asks the user's permission the first time). Set, it says so and
 * offers to remove it. Nothing is read until the user taps.
 * @param {object} props
 * @param {import('../../lib/location/geolocation.js').GeoPoint | null} props.value - the place
 * @param {(point: import('../../lib/location/geolocation.js').GeoPoint | null) => void} props.onChange
 *   - called with the new place, or null when removed
 * @returns {JSX.Element} the field
 */
export default function LocationField({ value, onChange }) {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  const [isFinding, setIsFinding] = useState(false);
  /** Why the last location request failed: one of `LOCATION_ERRORS`, or null. */
  const [failure, setFailure] = useState(null);

  const findMine = async () => {
    setFailure(null);
    setIsFinding(true);
    try {
      onChange(await getCurrentPoint());
    } catch (error) {
      if (!(error instanceof LocationError)) throw error;
      setFailure(error.reason);
    } finally {
      setIsFinding(false);
    }
  };

  const remove = () => {
    setFailure(null);
    onChange(null);
  };

  return (
    <fieldset className={styles.field}>
      <legend className={styles.legend}>{t('location.legend')}</legend>
      {/* Always present, so screen readers announce the place once it is set. */}
      <p className={styles.status} role="status">
        {isFinding ? t('location.finding') : value ? t('location.added') : ''}
      </p>
      <div className={styles.actions}>
        {value ? (
          <Button variant="secondary" onClick={remove}>
            {t('location.remove')}
          </Button>
        ) : (
          <Button variant="secondary" disabled={isFinding} onClick={findMine}>
            {t('location.useMine')}
          </Button>
        )}
      </div>
      {failure && (
        <p className={styles.error} role="alert">
          {t(`location.errors.${failure}`)}
        </p>
      )}
    </fieldset>
  );
}
