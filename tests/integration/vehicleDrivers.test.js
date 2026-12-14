import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, createSignedInUser, must, PG, removeFamilies } from './fixtures.js';
import { createAdminClient } from './supabaseClient.js';

/** Arguments of create_vehicle() / update_vehicle() with made-up values. */
const carArgs = (overrides = {}) => ({
  p_name: 'car-d',
  p_make: null,
  p_model: null,
  p_year: null,
  p_plate: null,
  p_initial_odometer_km: 0,
  p_fuel_types: ['petrol'],
  ...overrides,
});

describe('vehicle_drivers', () => {
  const service = createAdminClient();
  let a;
  let b;

  beforeAll(async () => {
    a = await createFamily('drv-a');
    b = await createFamily('drv-b');
  });

  afterAll(() => removeFamilies([a, b]));

  /** Member ids that drive a car, sorted (read with the service role). */
  const driversOf = async (vehicleId) => {
    const rows = must(
      await service.from('vehicle_drivers').select('member_id').eq('vehicle_id', vehicleId),
    );
    return rows.map((row) => row.member_id).sort();
  };

  const sorted = (...ids) => [...ids].sort();

  /** A new car of family a, created by its admin. */
  const newCar = async (overrides = {}) =>
    must(
      await a.as.admin.rpc('create_vehicle', carArgs({ p_family_id: a.family.id, ...overrides })),
    );

  describe('who drives a new car', () => {
    it('gives the fixture car every active member, not the removed one', async () => {
      expect(await driversOf(a.vehicle.id)).toEqual(sorted(a.members.admin, a.members.member));
    });

    it('takes the ticked drivers from create_vehicle()', async () => {
      const id = await newCar({ p_driver_member_ids: [a.members.member] });
      expect(await driversOf(id)).toEqual([a.members.member]);
    });

    it('refuses no driver, a removed member or another family, and saves no car', async () => {
      const none = await a.as.admin.rpc(
        'create_vehicle',
        carArgs({ p_family_id: a.family.id, p_name: 'car-none', p_driver_member_ids: [] }),
      );
      const removed = await a.as.admin.rpc(
        'create_vehicle',
        carArgs({
          p_family_id: a.family.id,
          p_name: 'car-removed',
          p_driver_member_ids: [a.members.inactive],
        }),
      );
      const other = await a.as.admin.rpc(
        'create_vehicle',
        carArgs({
          p_family_id: a.family.id,
          p_name: 'car-other',
          p_driver_member_ids: [b.members.member],
        }),
      );
      const saved = must(
        await service
          .from('vehicles')
          .select('id')
          .in('name', ['car-none', 'car-removed', 'car-other']),
      );

      expect(none.error).toMatchObject({
        code: PG.INVALID_PARAMETER_VALUE,
        hint: 'vehicle_without_driver',
      });
      expect(removed.error).toMatchObject({
        code: PG.INVALID_PARAMETER_VALUE,
        hint: 'unknown_driver',
      });
      expect(other.error).toMatchObject({
        code: PG.INVALID_PARAMETER_VALUE,
        hint: 'unknown_driver',
      });
      expect(saved).toEqual([]);
    });
  });

  describe('update_vehicle()', () => {
    it('replaces the drivers with the list, and keeps them when the list is null', async () => {
      const id = await newCar();

      must(
        await a.as.admin.rpc(
          'update_vehicle',
          carArgs({ p_vehicle_id: id, p_driver_member_ids: [a.members.admin] }),
        ),
      );
      expect(await driversOf(id)).toEqual([a.members.admin]);

      must(await a.as.admin.rpc('update_vehicle', carArgs({ p_vehicle_id: id, p_name: 'car-e' })));
      expect(await driversOf(id)).toEqual([a.members.admin]);
    });

    it('refuses an empty list and changes nothing', async () => {
      const id = await newCar();
      const { error } = await a.as.admin.rpc(
        'update_vehicle',
        carArgs({ p_vehicle_id: id, p_name: 'car-x', p_driver_member_ids: [] }),
      );
      const car = must(await service.from('vehicles').select('name').eq('id', id).single());

      expect(error).toMatchObject({
        code: PG.INVALID_PARAMETER_VALUE,
        hint: 'vehicle_without_driver',
      });
      expect(car.name).toBe('car-d');
      expect(await driversOf(id)).toEqual(sorted(a.members.admin, a.members.member));
    });

    it('refuses a member who is not the admin', async () => {
      const id = await newCar();
      const { error } = await a.as.member.rpc(
        'update_vehicle',
        carArgs({ p_vehicle_id: id, p_driver_member_ids: [a.members.member] }),
      );
      expect(error).toMatchObject({ code: PG.INSUFFICIENT_PRIVILEGE });
      expect(await driversOf(id)).toEqual(sorted(a.members.admin, a.members.member));
    });
  });

  describe('access rules', () => {
    it('lets a member read the links of their own family only', async () => {
      const own = await a.as.member
        .from('vehicle_drivers')
        .select('member_id')
        .eq('vehicle_id', a.vehicle.id);
      const other = await a.as.member
        .from('vehicle_drivers')
        .select('member_id')
        .eq('vehicle_id', b.vehicle.id);
      const removed = await a.as.inactive
        .from('vehicle_drivers')
        .select('member_id')
        .eq('vehicle_id', a.vehicle.id);

      expect(own.data).toHaveLength(2);
      expect(other.data).toEqual([]);
      expect(removed.data).toEqual([]);
    });

    it('does not let a member add or remove links', async () => {
      const id = await newCar({ p_driver_member_ids: [a.members.admin] });
      const add = await a.as.member
        .from('vehicle_drivers')
        .insert({ vehicle_id: id, family_id: a.family.id, member_id: a.members.member });
      const remove = await a.as.member
        .from('vehicle_drivers')
        .delete()
        .eq('vehicle_id', id)
        .select();

      expect(add.error).toMatchObject({ code: PG.INSUFFICIENT_PRIVILEGE });
      expect(remove.data).toEqual([]);
      expect(await driversOf(id)).toEqual([a.members.admin]);
    });

    it('lets the admin add an active member but not a removed one or another family', async () => {
      const id = await newCar({ p_driver_member_ids: [a.members.admin] });
      const ok = await a.as.admin
        .from('vehicle_drivers')
        .insert({ vehicle_id: id, family_id: a.family.id, member_id: a.members.member });
      const removed = await a.as.admin
        .from('vehicle_drivers')
        .insert({ vehicle_id: id, family_id: a.family.id, member_id: a.members.inactive });
      const other = await a.as.admin
        .from('vehicle_drivers')
        .insert({ vehicle_id: id, family_id: a.family.id, member_id: b.members.member });

      expect(ok.error).toBeNull();
      expect(removed.error).toMatchObject({ code: PG.INSUFFICIENT_PRIVILEGE });
      expect(other.error).not.toBeNull();
      expect(await driversOf(id)).toEqual(sorted(a.members.admin, a.members.member));
    });

    it('refuses to untick the last driver of an active car', async () => {
      const id = await newCar({ p_driver_member_ids: [a.members.admin] });
      const { error } = await a.as.admin.from('vehicle_drivers').delete().eq('vehicle_id', id);

      expect(error).toMatchObject({
        code: PG.INVALID_PARAMETER_VALUE,
        hint: 'vehicle_without_driver',
      });
      expect(await driversOf(id)).toEqual([a.members.admin]);
    });
  });

  describe('archived cars', () => {
    it('does not let the admin link a driver to an archived car', async () => {
      const id = await newCar({ p_driver_member_ids: [a.members.admin] });
      must(await a.as.admin.from('vehicles').update({ is_archived: true }).eq('id', id).select());

      const { error } = await a.as.admin
        .from('vehicle_drivers')
        .insert({ vehicle_id: id, family_id: a.family.id, member_id: a.members.member });

      expect(error).toMatchObject({ code: PG.INSUFFICIENT_PRIVILEGE });
      expect(await driversOf(id)).toEqual([a.members.admin]);
    });

    it('lets the last driver of an archived car go, and refills it when the car comes back', async () => {
      const id = await newCar({ p_driver_member_ids: [a.members.member] });
      must(await a.as.admin.from('vehicles').update({ is_archived: true }).eq('id', id).select());

      must(await a.as.admin.from('vehicle_drivers').delete().eq('vehicle_id', id).select());
      expect(await driversOf(id)).toEqual([]);

      must(await a.as.admin.from('vehicles').update({ is_archived: false }).eq('id', id).select());
      expect(await driversOf(id)).toEqual(sorted(a.members.admin, a.members.member));
    });

    it('keeps the drivers of a car that comes back with drivers', async () => {
      const id = await newCar({ p_driver_member_ids: [a.members.member] });
      must(await a.as.admin.from('vehicles').update({ is_archived: true }).eq('id', id).select());
      must(await a.as.admin.from('vehicles').update({ is_archived: false }).eq('id', id).select());
      expect(await driversOf(id)).toEqual([a.members.member]);
    });
  });

  describe('members joining and leaving', () => {
    let c;

    beforeAll(async () => {
      c = await createFamily('drv-c');
    });

    afterAll(() => removeFamilies([c]));

    it('removes the links of a removed member and keeps their expenses; a car left without a driver gets every active member', async () => {
      const onlyMember = must(
        await c.as.admin.rpc(
          'create_vehicle',
          carArgs({ p_family_id: c.family.id, p_driver_member_ids: [c.members.member] }),
        ),
      );

      must(
        await c.as.admin
          .from('family_members')
          .update({ is_active: false })
          .eq('id', c.members.member)
          .select(),
      );

      expect(await driversOf(c.vehicle.id)).toEqual([c.members.admin]);
      expect(await driversOf(onlyMember)).toEqual([c.members.admin]);
      const expense = must(
        await service
          .from('expenses')
          .select('driver_member_id, deleted_at')
          .eq('id', c.expense.id)
          .single(),
      );
      expect(expense).toEqual({ driver_member_id: c.members.member, deleted_at: null });
    });

    it('makes a member who comes back a driver of every active car, not archived ones', async () => {
      const archived = must(
        await c.as.admin.rpc(
          'create_vehicle',
          carArgs({ p_family_id: c.family.id, p_name: 'car-old' }),
        ),
      );
      must(
        await c.as.admin.from('vehicles').update({ is_archived: true }).eq('id', archived).select(),
      );

      must(
        await service
          .from('family_members')
          .update({ is_active: true })
          .eq('id', c.members.inactive)
          .select(),
      );

      const links = must(
        await service
          .from('vehicle_drivers')
          .select('vehicle_id')
          .eq('member_id', c.members.inactive),
      );
      const active = must(
        await service
          .from('vehicles')
          .select('id')
          .eq('family_id', c.family.id)
          .eq('is_archived', false),
      );
      expect(links.map((row) => row.vehicle_id).sort()).toEqual(active.map((row) => row.id).sort());
      expect(links.map((row) => row.vehicle_id)).not.toContain(archived);
    });

    it('makes a member who joins through an invite a driver of every active car', async () => {
      const [invite] = must(await c.as.admin.rpc('create_invite', { p_family_id: c.family.id }));
      const joiner = await createSignedInUser(service, 'drv-joiner');
      try {
        const joined = await joiner.client.rpc('accept_invite', {
          p_token: invite.token,
          p_display_name: 'member-j',
        });
        expect(joined.error).toBeNull();

        const member = must(
          await service.from('family_members').select('id').eq('user_id', joiner.userId).single(),
        );
        const links = must(
          await joiner.client
            .from('vehicle_drivers')
            .select('vehicle_id')
            .eq('member_id', member.id),
        );
        expect(links.map((row) => row.vehicle_id)).toContain(c.vehicle.id);
      } finally {
        must(await service.from('family_members').delete().eq('user_id', joiner.userId));
        must(await service.auth.admin.deleteUser(joiner.userId));
      }
    });
  });
});
