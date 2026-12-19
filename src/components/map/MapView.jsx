import { useEffect, useRef } from 'react';

import { MAP_COPYRIGHT_URL, MAP_MAX_ZOOM, MAP_TILE_URL } from '../../constants/location.js';
import { toPoint } from '../../lib/location/geolocation.js';
import styles from './MapView.module.css';

/** Escapes text for the credit, which Leaflet shows as HTML. */
const escapeHtml = (text) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/**
 * Loads the map library and its styles. They are only fetched when a map opens, so the app's
 * start is not slowed down.
 * @returns {Promise<typeof import('leaflet')>}
 */
async function loadLeaflet() {
  const [leaflet] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]);
  return leaflet.default ?? leaflet;
}

/**
 * An interactive map of OpenStreetMap tiles drawn with Leaflet (#56). This is the only file that
 * talks to the map library, so the provider can change here alone. Pan and zoom work by finger,
 * mouse and keyboard (arrows, + and -). All its texts come from the caller, translated.
 * @param {object} props
 * @param {import('../../lib/location/geolocation.js').GeoPoint} props.center - shown first
 * @param {number} props.zoom - zoom shown first
 * @param {import('../../lib/location/geolocation.js').GeoPoint} [props.marker] - a point to mark
 * @param {(center: import('../../lib/location/geolocation.js').GeoPoint) => void} [props.onMove] -
 *   called with the rounded centre after every move by the user (drag, zoom, keys), not after a
 *   resize such as a phone rotation
 * @param {() => void} [props.onError] - the library or the first map pictures failed to load
 * @param {object} props.labels - translated texts
 * @param {string} props.labels.map - name of the map, for screen readers
 * @param {string} props.labels.credit - the map credit after "©"
 * @param {string} props.labels.zoomIn
 * @param {string} props.labels.zoomOut
 * @returns {JSX.Element} the map
 */
export default function MapView({ center, zoom, marker, onMove, onError, labels }) {
  const containerRef = useRef(null);
  // The latest callbacks, so the map is not rebuilt when the parent re-renders.
  const onMoveRef = useRef(onMove);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onMoveRef.current = onMove;
    onErrorRef.current = onError;
  });

  useEffect(() => {
    let map = null;
    let isClosed = false;
    loadLeaflet()
      .then((L) => {
        if (isClosed || !containerRef.current) return;
        map = L.map(containerRef.current, {
          center: [center.latitude, center.longitude],
          zoom,
          maxZoom: MAP_MAX_ZOOM,
          zoomControl: false,
          attributionControl: false,
        });
        L.control.zoom({ zoomInTitle: labels.zoomIn, zoomOutTitle: labels.zoomOut }).addTo(map);
        L.control.attribution({ prefix: false }).addTo(map);

        let hasTile = false;
        L.tileLayer(MAP_TILE_URL, {
          maxZoom: MAP_MAX_ZOOM,
          attribution: `© <a href="${MAP_COPYRIGHT_URL}" target="_blank" rel="noreferrer">${escapeHtml(labels.credit)}</a>`,
        })
          .on('tileload', () => {
            hasTile = true;
          })
          // One failed picture among many is noise; none loading at all means no map.
          .on('tileerror', () => {
            if (!hasTile) onErrorRef.current?.();
          })
          .addTo(map);

        if (marker) L.circleMarker([marker.latitude, marker.longitude], { radius: 10 }).addTo(map);
        // A resize ends a move too but never starts one: nothing counts until the user has moved
        // the map. After that every end counts (a resize then shifts the centre by half a pixel at
        // most, and a rotation in the middle of a drag must not hide the drag's real end).
        let hasMoved = false;
        map.on('movestart', () => {
          hasMoved = true;
        });
        map.on('moveend', () => {
          if (!hasMoved) return;
          const { lat, lng } = map.getCenter();
          onMoveRef.current?.(toPoint(lat, lng));
        });
      })
      .catch(() => {
        if (!isClosed) onErrorRef.current?.();
      });
    return () => {
      isClosed = true;
      map?.remove();
    };
    // The map is built once; a new start point needs a new map (a new `key`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={containerRef} className={styles.map} role="region" aria-label={labels.map} />;
}
