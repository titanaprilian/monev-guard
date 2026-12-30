import type { AutoAbsenOutcomeEvent } from '@repo/contracts';

const FAILURE_REASON_MESSAGES: Record<string, string> = {
  siapkerja_auth_failed:
    'SiapKerja authentication failed. Reconnect your SiapKerja account in MonevGuard.',
  queue_empty:
    'Your log rotation queue is empty. Add entries in MonevGuard before the next run.',
  location_missing:
    'Clock-in location is missing. Set your location coordinates in Guard settings.',
  monev_not_configured:
    'Monev account is not configured. Finish connecting your SiapKerja account in MonevGuard.',
  siapkerja_not_connected:
    'SiapKerja is not connected. Connect your account in MonevGuard.',
  monev_unavailable:
    'Monev Official remained unavailable after all retry attempts. Please check your attendance manually.',
  submission_failed:
    'Clock-in submission failed. Please check Monev Official and clock in manually if needed.',
};

function formatFailureReason(reason: string | null): string {
  if (!reason) {
    return 'An unexpected error prevented auto-absen from completing.';
  }
  const known = FAILURE_REASON_MESSAGES[reason];
  if (known) {
    return known;
  }
  return `Reason: ${reason}. Please check MonevGuard and Monev Official.`;
}

export function formatAutoAbsenOutcomeMessage(
  event: AutoAbsenOutcomeEvent
): string | null {
  if (event.outcome === 'skipped') {
    return null;
  }

  if (event.outcome === 'succeeded') {
    const lines = ['Auto-Absen succeeded', '', `Date: ${event.date}`];
    if (event.monevAttendanceId) {
      lines.push(`Confirmation ID: ${event.monevAttendanceId}`);
    }
    lines.push(
      'Your attendance and daily log have been submitted to Monev Official.'
    );
    return lines.join('\n');
  }

  return [
    'Auto-Absen failed',
    '',
    `Date: ${event.date}`,
    formatFailureReason(event.reason),
  ].join('\n');
}
