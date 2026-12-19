import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MAP_MAX_ZOOM, MAP_TILE_URL } from '../../constants/location.js';
import MapView from './MapView.jsx';

/** A fake of the parts of Leaflet the map uses, recording what it was asked to do. */
const fake = vi.hoisted(() => {
  const handlers = {};
  const tileHandlers = {};
  const control = () => ({ addTo: vi.fn() });
  const map = {
    on: vi.fn((event, handler) => {
      handlers[event] = handler;
    }),
    getCenter: vi.fn(() => ({ lat: 1.1234567, lng: 2.7654321 })),
    remove: vi.fn(),
  };
  const tiles = {
    on: vi.fn((event, handler) => {
      tileHandlers[event] = handler;
      return tiles;
    }),
    addTo: vi.fn(),
  };
  const leaflet = {
    map: vi.fn(() => map),
    tileLayer: vi.fn(() => tiles),
    circleMarker: vi.fn(() => ({ addTo: vi.fn() })),
    control: { zoom: vi.fn(control), attribution: vi.fn(control) },
  };
  return { leaflet, map, handlers, tileHandlers };
});

vi.mock('leaflet', () => ({ default: fake.leaflet }));
vi.mock('leaflet/dist/leaflet.css', () => ({}));

const LABELS = { map: 'map-a', credit: 'credit-<a>', zoomIn: 'zoom-in-a', zoomOut: 'zoom-out-a' };
const POINT = { latitude: 10, longitude: 20 };

beforeEach(() => {
  vi.clearAllMocks();
});

describe('MapView', () => {
  it('draws OpenStreetMap tiles with the credit and the given button titles', async () => {
    render(<MapView center={POINT} zoom={5} labels={LABELS} />);

    expect(screen.getByRole('region', { name: LABELS.map })).toBeInTheDocument();
    await waitFor(() => expect(fake.leaflet.map).toHaveBeenCalled());
    expect(fake.leaflet.map.mock.calls[0][1]).toMatchObject({
      center: [10, 20],
      zoom: 5,
      maxZoom: MAP_MAX_ZOOM,
      zoomControl: false,
    });
    expect(fake.leaflet.control.zoom).toHaveBeenCalledWith({
      zoomInTitle: LABELS.zoomIn,
      zoomOutTitle: LABELS.zoomOut,
    });
    const [url, options] = fake.leaflet.tileLayer.mock.calls[0];
    expect(url).toBe(MAP_TILE_URL);
    // The credit is shown as HTML, so its text is escaped.
    expect(options.attribution).toContain('credit-&#60;a&#62;');
    expect(fake.leaflet.circleMarker).not.toHaveBeenCalled();
  });

  it('marks a point and reports the rounded centre after a move', async () => {
    const onMove = vi.fn();
    render(<MapView center={POINT} zoom={5} marker={POINT} onMove={onMove} labels={LABELS} />);

    await waitFor(() => expect(fake.handlers.moveend).toBeDefined());
    expect(fake.leaflet.circleMarker.mock.calls[0][0]).toEqual([10, 20]);

    // A resize (phone rotation) ends a move it never started: not a move by the user.
    fake.handlers.moveend();
    expect(onMove).not.toHaveBeenCalled();

    fake.handlers.movestart();
    fake.handlers.moveend();
    expect(onMove).toHaveBeenCalledWith({ latitude: 1.12346, longitude: 2.76543 });

    // Once moved, every end counts, so a resize in the middle of a drag cannot hide its real end.
    fake.handlers.moveend();
    expect(onMove).toHaveBeenCalledTimes(2);
  });

  it('reports a failure only when no map picture loaded', async () => {
    const onError = vi.fn();
    render(<MapView center={POINT} zoom={5} onError={onError} labels={LABELS} />);
    await waitFor(() => expect(fake.tileHandlers.tileerror).toBeDefined());

    fake.tileHandlers.tileload();
    fake.tileHandlers.tileerror();
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports a failure when the first pictures fail, and removes the map when closed', async () => {
    const onError = vi.fn();
    const { unmount } = render(
      <MapView center={POINT} zoom={5} onError={onError} labels={LABELS} />,
    );
    await waitFor(() => expect(fake.tileHandlers.tileerror).toBeDefined());

    fake.tileHandlers.tileerror();
    expect(onError).toHaveBeenCalled();

    unmount();
    expect(fake.map.remove).toHaveBeenCalled();
  });
});
