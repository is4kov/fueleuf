import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import styles from './CarsPage.module.css';

/**
 * Archive a sold car (after a confirmation in place) or restore an archived one. History stays.
 * @param {object} props
 * @param {import('../../lib/vehicles/vehicleApi.js').Vehicle} props.vehicle - the car
 * @param {boolean} props.isBusy - a change is being saved
 * @param {boolean} [props.hasUnsavedChanges=false] - the form above has unsaved changes; archiving
 *   leaves the page, so it waits until they are saved
 * @param {(isArchived: boolean) => void} props.onChange - archive (true) or restore (false)
 * @returns {JSX.Element} the section
 */
export default function ArchiveSection({ vehicle, isBusy, hasUnsavedChanges = false, onChange }) {
  const { t } = useTranslation(NAMESPACES.CARS);
  const [isAsking, setIsAsking] = useState(false);
  const questionRef = useRef(null);
  const saveFirstId = useId();
  const confirming = isAsking && !vehicle.isArchived && !hasUnsavedChanges;

  useEffect(() => {
    if (confirming) questionRef.current?.focus();
  }, [confirming]);

  return (
    <section className={styles.section} aria-labelledby="car-archive">
      <h2 className={styles.sectionTitle} id="car-archive">
        {t('archive.title')}
      </h2>
      {vehicle.isArchived ? (
        <>
          <p>{t('archive.restoreHint')}</p>
          <div className={styles.actions}>
            <Button variant="secondary" disabled={isBusy} onClick={() => onChange(false)}>
              {t('archive.restore')}
            </Button>
          </div>
        </>
      ) : confirming ? (
        <>
          <p ref={questionRef} tabIndex={-1}>
            {t('archive.question', { name: vehicle.name })}
          </p>
          <div className={styles.actions}>
            <Button disabled={isBusy} onClick={() => onChange(true)}>
              {t('archive.confirm')}
            </Button>
            <Button variant="secondary" disabled={isBusy} onClick={() => setIsAsking(false)}>
              {t('common:actions.cancel')}
            </Button>
          </div>
        </>
      ) : (
        <>
          {hasUnsavedChanges && (
            <p className={styles.muted} id={saveFirstId}>
              {t('archive.saveFirst')}
            </p>
          )}
          <div className={styles.actions}>
            <Button
              variant="secondary"
              disabled={isBusy || hasUnsavedChanges}
              aria-describedby={hasUnsavedChanges ? saveFirstId : undefined}
              onClick={() => setIsAsking(true)}
            >
              {t('archive.action')}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
