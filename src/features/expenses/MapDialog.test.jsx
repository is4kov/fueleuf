import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  LOCATION_START_OPTIONS,
  MAP_COUNTRY_VIEW,
  MAP_PLACE_ZOOM,
} from '../../constants/location.js';
import { getCurrentPoint, isLocationAllowed } from '../../lib/location/geolocation.js';
import { getA11yViolations } from '../../test/axe.js';
import { tt } from '../../test/i18n.js';
import MapDialog from './MapDialog.jsx';

vi.mock('../../lib/location/geolocation.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getCurrentPoint: vi.fn(),
  isLocationAllowed: vi.fn(),
}));

/** Props the map got last: the fake map stands in for Leaflet, which jsdom cannot draw. */
let mapProps;
vi.mock('../../components/map/MapView.jsx', () => ({
  default: (props) => {
    mapProps = props;
    return <div role="region" aria-label={props.labels.map} />;
  },
}));

const POINT = { latitude: 10.12345, longitude: 20.54321 };
const MOVED = { latitude: 11.5, longitude: 21.5 };
const { zoom: COUNTRY_ZOOM, ...COUNTRY } = MAP_COUNTRY_VIEW;

const map = () => screen.findByRole('region', { name: tt('expenses:location.map.label') });
const button = (key) => screen.getByRole('button', { name: tt(`expenses:location.map.${key}`) });

beforeEach(() => {
  // jsdom has no modal dialogs: open and close them as a browser would.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  mapProps = undefined;
  isLocationAllowed.mockResolvedValue(false);
  getCurrentPoint.mockReset();
});

describe('MapDialog picking', () => {
  it('starts on the saved place and gives the place under the pin', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    const { container } = render(
      <MapDialog mode="pick" point={POINT} onDone={onDone} onClose={vi.fn()} />,
    );

    await map();
    expect(mapProps).toMatchObject({ center: POINT, zoom: MAP_PLACE_ZOOM });
    expect(mapProps.marker).toBeUndefined();
    expect(screen.getByText(tt('expenses:location.map.hint'))).toBeInTheDocument();
    expect(await getA11yViolations(container)).toEqual([]);

    act(() => mapProps.onMove(MOVED));
    await user.click(button('done'));

    expect(onDone).toHaveBeenCalledWith(MOVED);
  });

  it('starts on the phone location only when it is already allowed', async () => {
    isLocationAllowed.mockResolvedValue(true);
    getCurrentPoint.mockResolvedValue(POINT);
    render(<MapDialog mode="pick" point={null} onDone={vi.fn()} onClose={vi.fn()} />);

    await map();
    expect(mapProps).toMatchObject({ center: POINT, zoom: MAP_PLACE_ZOOM });
    // A quick, rough fix: it is only where the map starts.
    expect(getCurrentPoint).toHaveBeenCalledWith(LOCATION_START_OPTIONS);
    expect(button('done')).toBeEnabled();
  });

  it('starts on the whole country without a place, asking nothing, and waits for a move', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(<MapDialog mode="pick" point={null} onDone={onDone} onClose={vi.fn()} />);

    await map();
    expect(mapProps).toMatchObject({ center: COUNTRY, zoom: COUNTRY_ZOOM });
    expect(getCurrentPoint).not.toHaveBeenCalled();
    // The middle of the country is not a place the user chose.
    expect(button('done')).toBeDisabled();

    // A resize reports the same centre again: still nothing picked.
    act(() => mapProps.onMove(COUNTRY));
    expect(button('done')).toBeDisabled();

    act(() => mapProps.onMove(MOVED));
    await user.click(button('done'));
    expect(onDone).toHaveBeenCalledWith(MOVED);
  });

  it('closes on Cancel without a pick', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    const onClose = vi.fn();
    render(<MapDialog mode="pick" point={POINT} onDone={onDone} onClose={onClose} />);

    await map();
    await user.click(button('cancel'));

    expect(onClose).toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('says when the map did not load, and cannot be done', async () => {
    render(<MapDialog mode="pick" point={POINT} onDone={vi.fn()} onClose={vi.fn()} />);

    await map();
    act(() => mapProps.onError());

    expect(await screen.findByRole('alert')).toHaveTextContent(
      tt('expenses:location.errors.mapFailed'),
    );
    expect(button('done')).toBeDisabled();
  });
});

describe('MapDialog viewing', () => {
  it('marks the saved place, with the extra actions and Close', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <MapDialog mode="view" point={POINT} onClose={onClose}>
        <a href="#extra">extra-action</a>
      </MapDialog>,
    );

    await map();
    expect(mapProps).toMatchObject({ center: POINT, marker: POINT, zoom: MAP_PLACE_ZOOM });
    expect(mapProps.onMove).toBeUndefined();
    expect(screen.getByRole('link')).toBeInTheDocument();
    expect(screen.queryByText(tt('expenses:location.map.hint'))).not.toBeInTheDocument();

    await user.click(button('close'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});
