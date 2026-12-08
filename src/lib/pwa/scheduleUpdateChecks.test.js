import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { UPDATE_CHECK_INTERVAL_MS } from '../../constants/pwa.js';
import { scheduleUpdateChecks } from './scheduleUpdateChecks.js';

/**
 * Pretends the page became visible or hidden and fires `visibilitychange`.
 * @param {'visible' | 'hidden'} state - the new visibility state
 */
const setVisibility = (state) => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('scheduleUpdateChecks', () => {
  let registration;

  beforeEach(() => {
    vi.useFakeTimers();
    registration = { update: vi.fn().mockResolvedValue(undefined) };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('checks for an update on every interval', () => {
    scheduleUpdateChecks('/sw.js', registration);
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS * 2);
    expect(registration.update).toHaveBeenCalledTimes(2);
  });

  it('checks for an update when the app comes back to the foreground', () => {
    scheduleUpdateChecks('/sw.js', registration);
    setVisibility('hidden');
    expect(registration.update).not.toHaveBeenCalled();
    setVisibility('visible');
    expect(registration.update).toHaveBeenCalledOnce();
  });

  it('skips the check while offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    scheduleUpdateChecks('/sw.js', registration);
    setVisibility('visible');
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS);
    expect(registration.update).not.toHaveBeenCalled();
  });

  it('does nothing without a registration', () => {
    expect(() => scheduleUpdateChecks('/sw.js', undefined)).not.toThrow();
  });
});
