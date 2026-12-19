import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LOCATION_ERRORS } from '../../constants/location.js';
import { getCurrentPoint, LocationError } from '../../lib/location/geolocation.js';
import { getA11yViolations } from '../../test/axe.js';
import { tt } from '../../test/i18n.js';
import LocationField from './LocationField.jsx';

vi.mock('../../lib/location/geolocation.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getCurrentPoint: vi.fn(),
  isLocationAllowed: vi.fn().mockResolvedValue(false),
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

/** The field with its value kept in state, the way the form keeps it; `onChange` spies on it. */
function renderField(initial = null) {
  const onChange = vi.fn();
  function Harness() {
    const [value, setValue] = useState(initial);
    return (
      <LocationField
        value={value}
        onChange={(point) => {
          onChange(point);
          setValue(point);
        }}
      />
    );
  }
  return { ...render(<Harness />), onChange };
}

const useMineButton = () => screen.getByRole('button', { name: tt('expenses:location.useMine') });

beforeEach(() => {
  // jsdom has no modal dialogs: open and close them as a browser would.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
  getCurrentPoint.mockReset();
});

describe('LocationField', () => {
  it('starts empty and reads nothing until tapped', async () => {
    const { container } = renderField();

    expect(useMineButton()).toBeInTheDocument();
    expect(screen.queryByText(tt('expenses:location.added'))).not.toBeInTheDocument();
    expect(getCurrentPoint).not.toHaveBeenCalled();
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('sets the phone location, then removes it', async () => {
    const user = userEvent.setup();
    getCurrentPoint.mockResolvedValue(POINT);
    const { onChange } = renderField();

    await user.click(useMineButton());

    expect(onChange).toHaveBeenLastCalledWith(POINT);
    expect(await screen.findByText(tt('expenses:location.added'))).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: tt('expenses:location.remove') }));

    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(useMineButton()).toBeInTheDocument();
  });

  it('shows a saved place as added', async () => {
    const { container } = renderField(POINT);

    expect(screen.getByText(tt('expenses:location.added'))).toBeInTheDocument();
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it.each([LOCATION_ERRORS.DENIED, LOCATION_ERRORS.UNAVAILABLE])(
    'says why the location is missing (%s)',
    async (reason) => {
      const user = userEvent.setup();
      getCurrentPoint.mockRejectedValue(new LocationError(reason));
      const { onChange } = renderField();

      await user.click(useMineButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(
        tt(`expenses:location.errors.${reason}`),
      );
      expect(onChange).not.toHaveBeenCalled();
    },
  );
});

describe('LocationField map', () => {
  const MOVED = { latitude: 11.5, longitude: 21.5 };
  const mapRegion = () => screen.findByRole('region', { name: tt('expenses:location.map.label') });

  it('picks a place on the map', async () => {
    const user = userEvent.setup();
    const { onChange } = renderField();

    await user.click(screen.getByRole('button', { name: tt('expenses:location.pickOnMap') }));
    await mapRegion();
    act(() => mapProps.onMove(MOVED));
    await user.click(screen.getByRole('button', { name: tt('expenses:location.map.done') }));

    expect(onChange).toHaveBeenLastCalledWith(MOVED);
    expect(screen.getByText(tt('expenses:location.added'))).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('changes a saved place, starting the map on it', async () => {
    const user = userEvent.setup();
    const { onChange } = renderField(POINT);

    await user.click(screen.getByRole('button', { name: tt('expenses:location.change') }));
    await mapRegion();
    expect(mapProps.center).toEqual(POINT);

    await user.click(screen.getByRole('button', { name: tt('expenses:location.map.cancel') }));

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText(tt('expenses:location.added'))).toBeInTheDocument();
  });
});
