import { describe, expect, it } from 'vitest';
import { getJakartaLocalDateTime } from '../../../src/modules/auto-absen-scheduler';

describe('Jakarta scheduler time', () => {
  it('converts the UTC instant to the configured Jakarta date and time', () => {
    expect(
      getJakartaLocalDateTime(new Date('2026-12-13T09:59:00.000Z'))
    ).toEqual({ date: '2026-12-13', time: '16:59' });
    expect(
      getJakartaLocalDateTime(new Date('2026-12-13T10:00:00.000Z'))
    ).toEqual({ date: '2026-12-13', time: '17:00' });
  });

  it('uses the next Jakarta date after UTC midnight crosses the local day', () => {
    expect(
      getJakartaLocalDateTime(new Date('2026-12-13T17:00:00.000Z'))
    ).toEqual({ date: '2026-12-14', time: '00:00' });
  });
});
