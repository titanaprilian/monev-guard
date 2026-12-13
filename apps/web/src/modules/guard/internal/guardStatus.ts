import type { Weekday } from '@repo/contracts';

export type GuardStatusKind = 'armed' | 'incomplete' | 'paused';

export interface GuardStatusInput {
  autoAbsen: boolean;
  siapkerjaConnected: boolean;
  hasLocation: boolean;
  hasCoordinates: boolean;
}

export function getGuardStatus(input: GuardStatusInput): GuardStatusKind {
  if (!input.autoAbsen) {
    return 'paused';
  }
  if (
    !input.siapkerjaConnected ||
    !input.hasLocation ||
    !input.hasCoordinates
  ) {
    return 'incomplete';
  }
  return 'armed';
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_INDEX_TO_WEEKDAY: readonly Weekday[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

function parseClockInTime(clockInTime: string): [number, number] | null {
  const match = /^(\d{2}):(\d{2})$/.exec(clockInTime.trim());
  if (!match) {
    return null;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return [hours, minutes];
}

export function computeNextScheduledRun(
  clockInTime: string,
  offDays: readonly Weekday[],
  now: Date = new Date()
): string | null {
  const parsed = parseClockInTime(clockInTime);
  if (!parsed) {
    return null;
  }
  const [targetHour, targetMinute] = parsed;
  const wibNow = new Date(now.getTime() + WIB_OFFSET_MS);
  const wibMinutesNow = wibNow.getUTCHours() * 60 + wibNow.getUTCMinutes();
  const targetMinutes = targetHour * 60 + targetMinute;

  for (let offset = 0; offset <= 7; offset += 1) {
    if (offset === 0 && wibMinutesNow >= targetMinutes) {
      continue;
    }
    const candidateWib = new Date(
      Date.UTC(
        wibNow.getUTCFullYear(),
        wibNow.getUTCMonth(),
        wibNow.getUTCDate()
      ) +
        offset * DAY_MS
    );
    const weekday = DAY_INDEX_TO_WEEKDAY[candidateWib.getUTCDay()];
    if (!weekday || offDays.includes(weekday)) {
      continue;
    }
    const dateLabel = new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    }).format(candidateWib);
    return `${dateLabel} at ${clockInTime} WIB`;
  }

  return 'No working days scheduled';
}
