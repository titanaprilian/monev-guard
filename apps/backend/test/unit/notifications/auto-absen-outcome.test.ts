import { describe, expect, it } from 'vitest';
import { formatAutoAbsenOutcomeMessage } from '@/modules/notifications';

describe('formatAutoAbsenOutcomeMessage', () => {
  it('formats succeeded alerts with date and confirmation details', () => {
    const withId = formatAutoAbsenOutcomeMessage({
      userId: 'user-1',
      date: '2026-12-30',
      outcome: 'succeeded',
      reason: null,
      monevAttendanceId: 'att-12345',
    });

    expect(withId).toContain('Auto-Absen succeeded');
    expect(withId).toContain('Date: 2026-12-30');
    expect(withId).toContain('Confirmation ID: att-12345');

    const withoutId = formatAutoAbsenOutcomeMessage({
      userId: 'user-1',
      date: '2026-12-30',
      outcome: 'succeeded',
      reason: null,
      monevAttendanceId: null,
    });

    expect(withoutId).toContain('Auto-Absen succeeded');
    expect(withoutId).toContain('Date: 2026-12-30');
    expect(withoutId).not.toContain('Confirmation ID:');
  });

  it.each([
    ['siapkerja_auth_failed', 'SiapKerja authentication failed'],
    ['queue_empty', 'log rotation queue is empty'],
    ['location_missing', 'Clock-in location is missing'],
    ['monev_not_configured', 'Monev account is not configured'],
    ['siapkerja_not_connected', 'SiapKerja is not connected'],
    ['monev_unavailable', 'remained unavailable after all retry attempts'],
    ['submission_failed', 'Clock-in submission failed'],
  ] as const)(
    'explains failure reason %s in failed alerts',
    (reason, expectedText) => {
      const message = formatAutoAbsenOutcomeMessage({
        userId: 'user-1',
        date: '2026-12-30',
        outcome: 'failed',
        reason,
        monevAttendanceId: null,
      });

      expect(message).toContain('Auto-Absen failed');
      expect(message).toContain('Date: 2026-12-30');
      expect(message).toContain(expectedText);
    }
  );

  it('handles unknown and null failure reasons cleanly', () => {
    expect(
      formatAutoAbsenOutcomeMessage({
        userId: 'user-1',
        date: '2026-12-30',
        outcome: 'failed',
        reason: 'unexpected_code',
        monevAttendanceId: null,
      })
    ).toContain('Reason: unexpected_code');

    expect(
      formatAutoAbsenOutcomeMessage({
        userId: 'user-1',
        date: '2026-12-30',
        outcome: 'failed',
        reason: null,
        monevAttendanceId: null,
      })
    ).toContain('unexpected error');
  });

  it.each(['off_day', 'national_holiday', 'already_clocked_in'] as const)(
    'returns null for expected skipped outcome %s',
    (reason) => {
      expect(
        formatAutoAbsenOutcomeMessage({
          userId: 'user-1',
          date: '2026-12-30',
          outcome: 'skipped',
          reason,
          monevAttendanceId: null,
        })
      ).toBeNull();
    }
  );
});
