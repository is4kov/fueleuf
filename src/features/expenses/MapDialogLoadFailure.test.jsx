import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { tt } from '../../test/i18n.js';
import MapDialog from './MapDialog.jsx';

// The map's code cannot be fetched: offline, or an old app version after a deploy.
vi.mock('../../components/map/MapView.jsx', () => {
  throw new Error('chunk-not-found');
});

beforeEach(() => {
  // jsdom has no modal dialogs: open and close them as a browser would.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});

describe('MapDialog when the map code does not load', () => {
  it('says the map did not load instead of breaking the page', async () => {
    const point = { latitude: 10, longitude: 20 };
    render(<MapDialog mode="pick" point={point} onDone={vi.fn()} onClose={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      tt('expenses:location.errors.mapFailed'),
    );
    expect(screen.getByRole('button', { name: tt('expenses:location.map.done') })).toBeDisabled();
    expect(screen.getByRole('button', { name: tt('expenses:location.map.cancel') })).toBeEnabled();
  });
});
