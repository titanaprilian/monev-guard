import {
  MAGANGHUB_ENDPOINTS,
  type MagangHubAttendance,
  type MagangHubAttendancesQuery,
  type MagangHubDailyLog,
  type MagangHubDailyLogsQuery,
  type MagangHubHoliday,
  type MagangHubListQuery,
  type MagangHubPaginatedResult,
  type MagangHubProfile,
  type MagangHubSystemTime,
} from '@repo/contracts';
import { requestMonev, type ResolvedMagangHubConfig } from './http-transport';
import {
  extractPaginatedItems,
  normalizeAttendance,
  normalizeDailyLog,
  normalizeHoliday,
  normalizeProfile,
  normalizeSystemTime,
} from './normalizers';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const DEFAULT_HOLIDAYS_LIMIT = 100;
const MAX_HOLIDAY_PAGES = 20;
const DEFAULT_DAILY_LOG_SCAN_LIMIT = 50;
const MAX_DAILY_LOG_SCAN_PAGES = 100;

export async function fetchProfile(
  config: ResolvedMagangHubConfig,
  accessToken: string
): Promise<MagangHubProfile> {
  const payload = await requestMonev<unknown>(
    config,
    MAGANGHUB_ENDPOINTS.getProfile,
    { accessToken }
  );
  return normalizeProfile(payload, config.webOrigin);
}

export async function fetchDailyLogs(
  config: ResolvedMagangHubConfig,
  accessToken: string,
  params: MagangHubDailyLogsQuery = {}
): Promise<MagangHubPaginatedResult<MagangHubDailyLog>> {
  const page = params.page ?? DEFAULT_PAGE;
  const limit = params.limit ?? DEFAULT_LIMIT;
  const payload = await requestMonev<unknown>(
    config,
    MAGANGHUB_ENDPOINTS.listDailyLogs,
    {
      accessToken,
      query: {
        page: params.page,
        limit: params.limit,
        participant_id: params.participantId,
        date: params.date,
      },
    }
  );
  const { rawItems, meta } = extractPaginatedItems(payload, page, limit);
  return {
    items: rawItems.map(normalizeDailyLog),
    meta,
  };
}

export async function findDailyLogByDate(
  config: ResolvedMagangHubConfig,
  accessToken: string,
  date: string
): Promise<MagangHubDailyLog | null> {
  const seenIds = new Set<string>();

  for (let page = 1; page <= MAX_DAILY_LOG_SCAN_PAGES; page += 1) {
    const result = await fetchDailyLogs(config, accessToken, {
      page,
      limit: DEFAULT_DAILY_LOG_SCAN_LIMIT,
    });
    if (result.items.length === 0) {
      return null;
    }

    const match = result.items.find((row) => row.date === date);
    if (match) {
      return match;
    }

    const newIdsCount = collectNewIds(result.items, seenIds);
    if (newIdsCount === 0) {
      return null;
    }

    if (hasReachedPaginationEnd(page, seenIds.size, result.meta)) {
      return null;
    }
  }

  return null;
}

export async function fetchAttendances(
  config: ResolvedMagangHubConfig,
  accessToken: string,
  params: MagangHubAttendancesQuery = {}
): Promise<MagangHubPaginatedResult<MagangHubAttendance>> {
  const page = params.page ?? DEFAULT_PAGE;
  const limit = params.limit ?? DEFAULT_LIMIT;
  const payload = await requestMonev<unknown>(
    config,
    MAGANGHUB_ENDPOINTS.listAttendances,
    {
      accessToken,
      query: {
        page: params.page,
        limit: params.limit,
        participant_id: params.participantId,
        start_date: params.startDate,
        end_date: params.endDate,
      },
    }
  );
  const { rawItems, meta } = extractPaginatedItems(payload, page, limit);
  return {
    items: rawItems.map(normalizeAttendance),
    meta,
  };
}

export async function fetchSystemTime(
  config: ResolvedMagangHubConfig,
  accessToken: string
): Promise<MagangHubSystemTime> {
  const payload = await requestMonev<unknown>(
    config,
    MAGANGHUB_ENDPOINTS.getSystemTime,
    { accessToken }
  );
  return normalizeSystemTime(payload);
}

export async function fetchHolidaysPage(
  config: ResolvedMagangHubConfig,
  accessToken: string,
  params: MagangHubListQuery = {}
): Promise<MagangHubPaginatedResult<MagangHubHoliday>> {
  const page = params.page ?? DEFAULT_PAGE;
  const limit = params.limit ?? DEFAULT_HOLIDAYS_LIMIT;
  const payload = await requestMonev<unknown>(
    config,
    MAGANGHUB_ENDPOINTS.listHolidays,
    {
      accessToken,
      query: {
        page: params.page,
        limit,
      },
    }
  );
  const { rawItems, meta } = extractPaginatedItems(payload, page, limit);
  return {
    items: rawItems.map(normalizeHoliday),
    meta,
  };
}

export async function listAllHolidays(
  config: ResolvedMagangHubConfig,
  accessToken: string
): Promise<MagangHubHoliday[]> {
  const holidays: MagangHubHoliday[] = [];

  for (let page = 1; page <= MAX_HOLIDAY_PAGES; page += 1) {
    const result = await fetchHolidaysPage(config, accessToken, {
      page,
      limit: DEFAULT_HOLIDAYS_LIMIT,
    });
    if (result.items.length === 0) {
      break;
    }
    holidays.push(...result.items);

    if (hasReachedPaginationEnd(page, holidays.length, result.meta)) {
      break;
    }
  }

  return holidays;
}

function collectNewIds(
  items: readonly { id: string }[],
  seenIds: Set<string>
): number {
  let added = 0;
  for (const item of items) {
    if (!seenIds.has(item.id)) {
      seenIds.add(item.id);
      added += 1;
    }
  }
  return added;
}

function hasReachedPaginationEnd(
  page: number,
  collectedCount: number,
  meta: { total: number; totalPages: number }
): boolean {
  if (meta.total > 0 && collectedCount >= meta.total) {
    return true;
  }
  if (meta.totalPages > 0 && page >= meta.totalPages) {
    return true;
  }
  return false;
}
