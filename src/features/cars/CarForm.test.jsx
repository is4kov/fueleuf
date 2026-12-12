import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ODOMETER_MAX_KM, VEHICLE_YEAR_MIN } from '../../constants/limits.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import CarForm from './CarForm.jsx';
import { tt } from '../../test/i18n.js';

const FUEL_TYPES = [
  { key: 'petrol', unit: 'l' },
  { key: 'diesel', unit: 'l' },
  { key: 'lpg', unit: 'l' },
  { key: 'cng', unit: 'm3' },
  { key: 'electric', unit: 'kwh' },
];

/** Renders the form with a submit spy. */
async function renderForm(props = {}) {
  const onSubmit = vi.fn();
  const result = renderWithProviders({
    ui: (
      <CarForm
        fuelTypes={FUEL_TYPES}
        submitLabel={tt('cars:new.submit')}
        pendingLabel={tt('cars:new.saving')}
        isPending={false}
        onSubmit={onSubmit}
        {...props}
      />
    ),
  });
  await screen.findByLabelText(tt('cars:form.name'));
  return { ...result, onSubmit };
}

describe('CarForm', () => {
  it('submits a bi-fuel petrol + LPG car', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm();

    await user.type(screen.getByLabelText(tt('cars:form.name')), 'car-a');
    await user.click(screen.getByRole('checkbox', { name: tt('common:fuelTypes.petrol') }));
    await user.click(screen.getByRole('checkbox', { name: tt('common:fuelTypes.lpg') }));
    await user.type(screen.getByLabelText(tt('cars:form.year')), '2015');
    await user.type(screen.getByLabelText(tt('cars:form.plate')), 'aa0000aa');
    await user.type(screen.getByLabelText(tt('cars:form.initialOdometer')), '120 000');
    await user.click(screen.getByRole('button', { name: tt('cars:new.submit') }));

    expect(onSubmit).toHaveBeenCalledWith(
      {
        name: 'car-a',
        make: '',
        model: '',
        year: 2015,
        plate: 'AA0000AA',
        initialOdometerKm: 120000,
        fuelTypes: ['petrol', 'lpg'],
      },
      expect.anything(),
    );
  });

  it('asks for a name and a fuel, and marks the fields', async () => {
    const user = userEvent.setup();
    const { onSubmit } = await renderForm();

    await user.click(screen.getByRole('button', { name: tt('cars:new.submit') }));

    expect(await screen.findByText(tt('cars:form.nameRequired'))).toBeInTheDocument();
    expect(screen.getByLabelText(tt('cars:form.name'))).toHaveAttribute('aria-invalid', 'true');
    expect(
      screen.getByRole('group', { name: tt('cars:form.fuelTypes') }),
    ).toHaveAccessibleDescription(
      `${tt('cars:form.fuelTypesHint')} ${tt('cars:form.fuelRequired')}`,
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses a wrong year and odometer', async () => {
    const user = userEvent.setup();
    await renderForm();

    await user.type(screen.getByLabelText(tt('cars:form.year')), '1800');
    await user.type(screen.getByLabelText(tt('cars:form.initialOdometer')), '12,5');
    await user.click(screen.getByRole('button', { name: tt('cars:new.submit') }));

    expect(
      await screen.findByText(
        tt('cars:form.yearInvalid', {
          minYear: VEHICLE_YEAR_MIN,
          maxYear: new Date().getFullYear() + 1,
        }),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(tt('cars:form.odometerInvalid', { maxKm: ODOMETER_MAX_KM })),
    ).toBeInTheDocument();
  });

  it('starts from an existing car', async () => {
    await renderForm({
      defaultValues: {
        name: 'car-a',
        make: '',
        model: '',
        year: '',
        plate: '',
        initialOdometerKm: '500',
        fuelTypes: ['diesel'],
      },
    });

    expect(screen.getByLabelText(tt('cars:form.name'))).toHaveValue('car-a');
    expect(screen.getByRole('checkbox', { name: tt('common:fuelTypes.diesel') })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: tt('common:fuelTypes.petrol') })).not.toBeChecked();
  });

  it('shows the server error and the saving state', async () => {
    await renderForm({ isPending: true, error: tt('common:errors.saveFailed') });

    expect(screen.getByRole('alert')).toHaveTextContent(tt('common:errors.saveFailed'));
    expect(screen.getByRole('button', { name: tt('cars:new.saving') })).toBeDisabled();
  });

  it('has no accessibility violations', async () => {
    const user = userEvent.setup();
    const { container } = await renderForm();
    await user.click(screen.getByRole('button', { name: tt('cars:new.submit') }));
    await screen.findByText(tt('cars:form.nameRequired'));

    expect(await getA11yViolations(container)).toEqual([]);
  });
});
