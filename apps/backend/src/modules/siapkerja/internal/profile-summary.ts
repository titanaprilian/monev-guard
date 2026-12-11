import type {
  MagangHubProfile,
  SiapkerjaProfileSummary,
} from '@repo/contracts';

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  return value as JsonRecord;
}

function pickString(
  record: JsonRecord | null,
  keys: readonly string[]
): string | null {
  if (!record) {
    return null;
  }
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed.length > 0) {
        return trimmed;
      }
    }
    if (typeof value === 'number' && Number.isFinite(value)) {
      return String(value);
    }
  }
  return null;
}

function pickFirst(
  keys: readonly string[],
  ...records: Array<JsonRecord | null>
): string | null {
  for (const record of records) {
    const value = pickString(record, keys);
    if (value !== null) {
      return value;
    }
  }
  return null;
}

function findInternship(raw: JsonRecord): JsonRecord | null {
  const candidates = [
    raw.active_internship,
    raw.activeInternship,
    raw.internship,
    ...(Array.isArray(raw.internships) ? raw.internships.slice(0, 1) : []),
  ];
  for (const candidate of candidates) {
    const record = asRecord(candidate);
    if (record) {
      return record;
    }
  }
  return null;
}

/**
 * Flattens a Monev participant profile into the summary persisted alongside a
 * SiapKerja connection. Upstream payloads vary, so each field reads the common
 * snake_case and camelCase shapes with a normalized-profile fallback.
 */
export function toProfileSummary(
  profile: MagangHubProfile,
  fallbackName: string
): SiapkerjaProfileSummary {
  const raw = asRecord(profile.raw) ?? {};
  const internship = findInternship(raw);
  const mitraRecord =
    asRecord(internship?.mitra) ??
    asRecord(internship?.company) ??
    asRecord(raw.mitra) ??
    asRecord(raw.company);

  return {
    fullname:
      pickFirst(['full_name', 'fullname', 'name', 'nama'], raw) ??
      (profile.name.trim() || fallbackName),
    mitra:
      pickFirst(['name', 'company_name', 'nama'], mitraRecord, internship) ??
      profile.companyName ??
      null,
    position: pickFirst(
      ['position', 'role', 'jabatan', 'posisi'],
      internship,
      raw
    ),
    participantId:
      pickFirst(['participant_id', 'participantId'], internship, raw) ??
      (profile.id.trim() || null),
    startDate: pickFirst(
      ['start_date', 'startDate', 'tanggal_mulai', 'mulai'],
      internship,
      raw
    ),
    endDate: pickFirst(
      ['end_date', 'endDate', 'tanggal_selesai', 'selesai'],
      internship,
      raw
    ),
    companyAddress: pickFirst(
      ['address', 'company_address', 'companyAddress', 'alamat'],
      mitraRecord,
      raw
    ),
  };
}
