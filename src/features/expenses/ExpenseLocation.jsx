import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { mapsAppLink } from '../../lib/location/mapsLink.js';
import { detectPlatform, PLATFORMS } from '../../lib/pwa/platform.js';
import styles from './ExpenseLocation.module.css';
import MapDialog from './MapDialog.jsx';

/**
 * The saved place of an expense, in its details (#56): "Show on map" opens the map in the app,
 * "Open in Maps" hands the place to the phone's own maps app. Nothing is loaded until tapped.
 * @param {object} props
 * @param {import('../../lib/location/geolocation.js').GeoPoint} props.point - the place
 * @returns {JSX.Element} the actions
 */
export default function ExpenseLocation({ point }) {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  const [isShown, setIsShown] = useState(false);
  const platform = detectPlatform(navigator.userAgent, navigator.maxTouchPoints);
  const href = mapsAppLink(point, platform);
  // A website opens in a new tab; the Android maps app opens by itself.
  const target = platform === PLATFORMS.ANDROID ? undefined : '_blank';
  const openInMaps = (
    <a className={styles.link} href={href} target={target} rel="noreferrer">
      {t('location.openInMaps')}
    </a>
  );

  return (
    <div className={styles.actions}>
      <Button variant="secondary" onClick={() => setIsShown(true)}>
        {t('location.show')}
      </Button>
      {openInMaps}
      {isShown && (
        <MapDialog mode="view" point={point} onClose={() => setIsShown(false)}>
          {openInMaps}
        </MapDialog>
      )}
    </div>
  );
}
