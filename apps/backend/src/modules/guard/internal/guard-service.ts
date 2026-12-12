import { eq } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  AUTO_CLOCK_IN_WINDOW,
  DEFAULT_CLOCK_IN_TIME,
  DEFAULT_OFF_DAYS,
  GuardRequiresSiapkerjaError,
  InvalidGuardInputError,
  WEEKDAYS,
  type GuardConfig,
  type GuardService,
  type UpdateGuardConfigInput,
  type Weekday,
} from '@repo/contracts';
import { guardConfigs, siapkerjaAccounts, type GuardConfigRow } from '@repo/db';

const CLOCK_IN_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

type ParsedGuardConfig = {
  autoAbsen: boolean;
  clockInTime: string;
  offDays: Weekday[];
  skipNationalHolidays: boolean;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
};

type SiapkerjaProfile = { companyAddress: string | null };

function parseBoolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') {
    throw new InvalidGuardInputError(`${field} must be true or false`);
  }
  return value;
}

function parseClockInTime(value: unknown): string {
  const clockInTime = typeof value === 'string' ? value.trim() : '';
  if (!CLOCK_IN_TIME_PATTERN.test(clockInTime)) {
    throw new InvalidGuardInputError(
      'clock-in time must be HH:MM in 24-hour format'
    );
  }
  if (
    clockInTime < AUTO_CLOCK_IN_WINDOW.from ||
    clockInTime > AUTO_CLOCK_IN_WINDOW.to
  ) {
    throw new InvalidGuardInputError(
      `clock-in time must be between ${AUTO_CLOCK_IN_WINDOW.from} and ${AUTO_CLOCK_IN_WINDOW.to}`
    );
  }
  return clockInTime;
}

function parseOffDays(value: unknown): Weekday[] {
  if (!Array.isArray(value)) {
    throw new InvalidGuardInputError('off-days must be an array of weekdays');
  }

  const offDays: Weekday[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string' || !WEEKDAYS.includes(raw as Weekday)) {
      throw new InvalidGuardInputError(
        `off-days must use weekday names: ${WEEKDAYS.join(', ')}`
      );
    }
    const day = raw as Weekday;
    if (offDays.includes(day)) {
      throw new InvalidGuardInputError(`off-days repeats ${day}`);
    }
    offDays.push(day);
  }
  return offDays;
}

function parseCoordinate(
  value: unknown,
  field: 'latitude' | 'longitude',
  limit: number
): number | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new InvalidGuardInputError(`${field} must be a finite number`);
  }
  if (value < -limit || value > limit) {
    throw new InvalidGuardInputError(
      `${field} must be between -${limit} and ${limit}`
    );
  }
  return value;
}

function parseLocation(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new InvalidGuardInputError('location must be text');
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseUpdateInput(input: UpdateGuardConfigInput): ParsedGuardConfig {
  const latitude = parseCoordinate(input.latitude, 'latitude', 90);
  const longitude = parseCoordinate(input.longitude, 'longitude', 180);
  if ((latitude === null) !== (longitude === null)) {
    throw new InvalidGuardInputError(
      'latitude and longitude must be provided together'
    );
  }

  return {
    autoAbsen: parseBoolean(input.autoAbsen, 'auto-absen'),
    clockInTime: parseClockInTime(input.clockInTime),
    offDays: parseOffDays(input.offDays),
    skipNationalHolidays: parseBoolean(
      input.skipNationalHolidays,
      'skip national holidays'
    ),
    location: parseLocation(input.location),
    latitude,
    longitude,
  };
}

function toGuardConfig(
  row: GuardConfigRow | undefined,
  account: SiapkerjaProfile | undefined
): GuardConfig {
  const storedLocation = row ? row.location : null;
  const profileLocation = account ? account.companyAddress : null;
  const base = row
    ? {
        autoAbsen: row.autoAbsen,
        clockInTime: row.clockInTime,
        skipNationalHolidays: row.skipNationalHolidays,
        latitude: row.latitude,
        longitude: row.longitude,
      }
    : {
        autoAbsen: false,
        clockInTime: DEFAULT_CLOCK_IN_TIME,
        skipNationalHolidays: true,
        latitude: null,
        longitude: null,
      };

  return {
    ...base,
    offDays: (row ? [...row.offDays] : [...DEFAULT_OFF_DAYS]) as Weekday[],
    location: storedLocation ?? profileLocation,
    siapkerjaConnected: account !== undefined,
    locationFromProfile: storedLocation === null && profileLocation !== null,
  };
}

export function createGuardServiceInternal<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(db: PgDatabase<THKT, TSchema>): GuardService {
  return {
    async getConfig(userId: string): Promise<GuardConfig> {
      const [row] = await db
        .select()
        .from(guardConfigs)
        .where(eq(guardConfigs.userId, userId));

      const [account] = await db
        .select({ companyAddress: siapkerjaAccounts.companyAddress })
        .from(siapkerjaAccounts)
        .where(eq(siapkerjaAccounts.userId, userId));

      return toGuardConfig(row, account);
    },

    async updateConfig(
      userId: string,
      input: UpdateGuardConfigInput
    ): Promise<GuardConfig> {
      const parsed = parseUpdateInput(input);

      const [account] = await db
        .select({ companyAddress: siapkerjaAccounts.companyAddress })
        .from(siapkerjaAccounts)
        .where(eq(siapkerjaAccounts.userId, userId));

      if (parsed.autoAbsen && !account) {
        throw new GuardRequiresSiapkerjaError();
      }

      const now = new Date();
      const [row] = await db
        .insert(guardConfigs)
        .values({
          userId,
          ...parsed,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: guardConfigs.userId,
          set: {
            ...parsed,
            updatedAt: now,
          },
        })
        .returning();

      if (!row) {
        throw new Error('failed to persist guard configuration');
      }

      return toGuardConfig(row, account);
    },
  };
}
