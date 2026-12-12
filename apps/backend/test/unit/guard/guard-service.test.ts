import { describe, expect, it, vi } from 'vitest';
import type { DbClient, GuardConfigRow } from '@repo/db';
import {
  GuardRequiresSiapkerjaError,
  InvalidGuardInputError,
  type UpdateGuardConfigInput,
} from '@repo/contracts';
import { createGuardService } from '../../../src/modules/guard';

function selectSequence(results: unknown[][]) {
  let call = 0;
  return vi.fn().mockImplementation(() => {
    const rows = results[call++] ?? [];
    return {
      from: vi.fn().mockReturnValue({
        where: vi.fn().mockResolvedValue(rows),
      }),
    };
  });
}

function baseInput(
  overrides: Partial<UpdateGuardConfigInput> = {}
): UpdateGuardConfigInput {
  return {
    autoAbsen: false,
    clockInTime: '17:00',
    offDays: ['saturday', 'sunday'],
    skipNationalHolidays: true,
    ...overrides,
  };
}

const ROW: GuardConfigRow = {
  userId: 'u-1',
  autoAbsen: false,
  clockInTime: '17:30',
  offDays: ['friday'],
  skipNationalHolidays: false,
  location: null,
  latitude: null,
  longitude: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('GuardService (unit)', () => {
  it.each(['', '8:00', '24:00', '12:60', '08:00:00', '0800', '16:59', '23:01'])(
    'rejects invalid clock-in time %s before touching the database',
    async (clockInTime) => {
      const service = createGuardService({} as unknown as DbClient);

      await expect(
        service.updateConfig('u-1', baseInput({ clockInTime }))
      ).rejects.toBeInstanceOf(InvalidGuardInputError);
    }
  );

  it('rejects unknown weekdays and duplicate weekdays', async () => {
    const service = createGuardService({} as unknown as DbClient);

    await expect(
      service.updateConfig(
        'u-1',
        baseInput({ offDays: ['funday' as 'monday'] })
      )
    ).rejects.toBeInstanceOf(InvalidGuardInputError);

    await expect(
      service.updateConfig('u-1', baseInput({ offDays: ['monday', 'monday'] }))
    ).rejects.toBeInstanceOf(InvalidGuardInputError);
  });

  it('rejects out-of-range or non-finite coordinates', async () => {
    const service = createGuardService({} as unknown as DbClient);

    for (const input of [
      baseInput({ latitude: 90.1, longitude: 0 }),
      baseInput({ latitude: -90.1, longitude: 0 }),
      baseInput({ latitude: 0, longitude: 180.1 }),
      baseInput({ latitude: 0, longitude: -180.1 }),
      baseInput({ latitude: Number.NaN, longitude: 0 }),
    ]) {
      await expect(service.updateConfig('u-1', input)).rejects.toBeInstanceOf(
        InvalidGuardInputError
      );
    }
  });

  it('requires latitude and longitude to be provided together', async () => {
    const service = createGuardService({} as unknown as DbClient);

    await expect(
      service.updateConfig('u-1', baseInput({ latitude: -6.2 }))
    ).rejects.toBeInstanceOf(InvalidGuardInputError);

    await expect(
      service.updateConfig('u-1', baseInput({ longitude: 106.8 }))
    ).rejects.toBeInstanceOf(InvalidGuardInputError);
  });

  it('returns documented defaults when no row or SiapKerja account exists', async () => {
    const select = selectSequence([[], []]);
    const service = createGuardService({ select } as unknown as DbClient);

    await expect(service.getConfig('u-1')).resolves.toEqual({
      autoAbsen: false,
      clockInTime: '17:00',
      offDays: ['saturday', 'sunday'],
      skipNationalHolidays: true,
      location: null,
      latitude: null,
      longitude: null,
      siapkerjaConnected: false,
      locationFromProfile: false,
    });
  });

  it('falls back to the synced SiapKerja company address when location is unset', async () => {
    const select = selectSequence([
      [ROW],
      [{ companyAddress: 'Jl. Jenderal Sudirman 1, Jakarta' }],
    ]);
    const service = createGuardService({ select } as unknown as DbClient);

    await expect(service.getConfig('u-1')).resolves.toMatchObject({
      clockInTime: '17:30',
      offDays: ['friday'],
      skipNationalHolidays: false,
      location: 'Jl. Jenderal Sudirman 1, Jakarta',
      siapkerjaConnected: true,
      locationFromProfile: true,
    });
  });

  it('prefers a stored location over the SiapKerja company address', async () => {
    const select = selectSequence([
      [{ ...ROW, location: 'Site B' }],
      [{ companyAddress: 'Jl. Jenderal Sudirman 1, Jakarta' }],
    ]);
    const service = createGuardService({ select } as unknown as DbClient);

    await expect(service.getConfig('u-1')).resolves.toMatchObject({
      location: 'Site B',
      locationFromProfile: false,
    });
  });

  it('rejects auto-absen when the user has no linked SiapKerja account', async () => {
    const select = selectSequence([[]]);
    const insert = vi.fn();
    const service = createGuardService({
      select,
      insert,
    } as unknown as DbClient);

    await expect(
      service.updateConfig('u-1', baseInput({ autoAbsen: true }))
    ).rejects.toBeInstanceOf(GuardRequiresSiapkerjaError);
    expect(insert).not.toHaveBeenCalled();
  });

  it('upserts the parsed configuration and returns the resolved fallback location', async () => {
    const select = selectSequence([
      [{ companyAddress: 'Jl. Jenderal Sudirman 1, Jakarta' }],
    ]);
    const values = vi.fn();
    const returning = vi.fn().mockImplementation(async () => [
      {
        ...ROW,
        autoAbsen: true,
        clockInTime: '17:30',
        offDays: ['monday'],
        location: null,
        latitude: -6.2,
        longitude: 106.8,
      },
    ]);
    const onConflictDoUpdate = vi.fn().mockReturnValue({ returning });
    values.mockReturnValue({ onConflictDoUpdate });
    const insert = vi.fn().mockReturnValue({ values });
    const service = createGuardService({
      select,
      insert,
    } as unknown as DbClient);

    const result = await service.updateConfig(
      'u-1',
      baseInput({
        autoAbsen: true,
        clockInTime: '17:30',
        offDays: ['monday'],
        location: '   ',
        latitude: -6.2,
        longitude: 106.8,
      })
    );

    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u-1',
        autoAbsen: true,
        clockInTime: '17:30',
        offDays: ['monday'],
        location: null,
        latitude: -6.2,
        longitude: 106.8,
      })
    );
    expect(result).toMatchObject({
      autoAbsen: true,
      location: 'Jl. Jenderal Sudirman 1, Jakarta',
      latitude: -6.2,
      longitude: 106.8,
      siapkerjaConnected: true,
      locationFromProfile: true,
    });
  });
});
