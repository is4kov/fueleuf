import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import {
  LOCATION_START_OPTIONS,
  MAP_COUNTRY_VIEW,
  MAP_PLACE_ZOOM,
} from '../../constants/location.js';
import { getCurrentPoint, isLocationAllowed } from '../../lib/location/geolocation.js';
import styles from './MapDialog.module.css';

/** Stands in for the map when its code could not be loaded (offline, or an old app after a deploy). */
function MapNotLoaded({ onError }) {
  useEffect(() => onError?.(), [onError]);
  return null;
}

/** The map is in its own chunk, loaded when a map opens; a failed load reports "map failed". */
const MapView = lazy(() =>
  import('../../components/map/MapView.jsx').catch(() => ({ default: MapNotLoaded })),
);

/** True when two points are the same place. */
const isSamePoint = (a, b) => a.latitude === b.latitude && a.longitude === b.longitude;

/**
 * Where the picker starts: the saved place, else the phone's location when the user already
 * allowed it (no prompt; a quick, rough fix), else the whole country. Only the first two are a
 * place: the country's middle is not one, so "Done" waits until the map is moved.
 * @param {import('../../lib/location/geolocation.js').GeoPoint | null} point - the saved place
 * @returns {Promise<{ center: import('../../lib/location/geolocation.js').GeoPoint, zoom: number,
 *   isPlace: boolean }>}
 */
async function startView(point) {
  if (point) return { center: point, zoom: MAP_PLACE_ZOOM, isPlace: true };
  if (await isLocationAllowed()) {
    try {
      const center = await getCurrentPoint(LOCATION_START_OPTIONS);
      return { center, zoom: MAP_PLACE_ZOOM, isPlace: true };
    } catch {
      // Not found now: start from the country.
    }
  }
  const { zoom, ...center } = MAP_COUNTRY_VIEW;
  return { center, zoom, isPlace: false };
}

/**
 * A full-screen map in a modal dialog (#56). To pick (`mode="pick"`), the user moves the map
 * until the fixed pin in the middle is on the place and taps "Done"; this works the same by
 * finger and keyboard. To view (`mode="view"`), it shows a saved place, with `children` (e.g. a
 * link to the phone's maps app) next to "Close". Escape closes it; the focus then goes back.
 * @param {object} props
 * @param {'pick' | 'view'} props.mode
 * @param {import('../../lib/location/geolocation.js').GeoPoint | null} props.point - the place;
 *   required to view
 * @param {(point: import('../../lib/location/geolocation.js').GeoPoint) => void} [props.onDone] -
 *   called with the picked place
 * @param {() => void} props.onClose - called when the dialog closes without a pick
 * @param {import('react').ReactNode} [props.children] - more actions in view mode
 * @returns {JSX.Element} the dialog
 */
export default function MapDialog({ mode, point, onDone, onClose, children }) {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  const titleId = useId();
  const hintId = useId();
  const dialogRef = useRef(null);
  const isPicking = mode === 'pick';
  const [view, setView] = useState(isPicking ? null : { center: point, zoom: MAP_PLACE_ZOOM });
  const [picked, setPicked] = useState(point);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal?.();
    return () => dialog?.close?.();
  }, []);

  useEffect(() => {
    if (!isPicking) return undefined;
    let isOpen = true;
    startView(point).then((start) => {
      if (!isOpen) return;
      setView(start);
      setPicked(start.isPlace ? start.center : null);
    });
    return () => {
      isOpen = false;
    };
    // Runs once, when the picker opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Takes the place under the pin after a move. On the country start, the map also reports its
   * unchanged centre after a resize (phone rotation): that is not a pick.
   */
  const pick = (center) => {
    if (!view.isPlace && isSamePoint(center, view.center)) return;
    setPicked(center);
  };
  const onMapError = useCallback(() => setHasFailed(true), []);

  const loading = <p className={styles.status}>{t('location.map.loading')}</p>;
  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={isPicking ? hintId : undefined}
      onClose={onClose}
    >
      <div className={styles.header}>
        <h2 className={styles.title} id={titleId}>
          {t(isPicking ? 'location.map.pickTitle' : 'location.map.viewTitle')}
        </h2>
        {isPicking && (
          <p className={styles.hint} id={hintId}>
            {t('location.map.hint')}
          </p>
        )}
      </div>
      <div className={styles.body}>
        {hasFailed ? (
          <p className={styles.error} role="alert">
            {t('location.errors.mapFailed')}
          </p>
        ) : view ? (
          <Suspense fallback={loading}>
            <MapView
              center={view.center}
              zoom={view.zoom}
              marker={isPicking ? undefined : point}
              onMove={isPicking ? pick : undefined}
              onError={onMapError}
              labels={{
                map: t('location.map.label'),
                credit: t('location.map.credit'),
                zoomIn: t('location.map.zoomIn'),
                zoomOut: t('location.map.zoomOut'),
              }}
            />
            {/* The fixed pin: the map moves under it. Decorative; the hint says what it does. */}
            {isPicking && <span className={styles.pin} aria-hidden="true" />}
          </Suspense>
        ) : (
          loading
        )}
      </div>
      <div className={styles.actions}>
        {isPicking ? (
          <>
            <Button disabled={!picked || hasFailed} onClick={() => onDone(picked)}>
              {t('location.map.done')}
            </Button>
            <Button variant="secondary" onClick={onClose}>
              {t('location.map.cancel')}
            </Button>
          </>
        ) : (
          <>
            {children}
            <Button variant="secondary" onClick={onClose}>
              {t('location.map.close')}
            </Button>
          </>
        )}
      </div>
    </dialog>
  );
}
