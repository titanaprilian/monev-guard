import { eq } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  InvalidSiapkerjaCredentialsError,
  InvalidSiapkerjaInputError,
  MagangHubApiError,
  MagangHubSsoError,
  MagangHubUnauthorizedError,
  SiapkerjaUpstreamError,
  type ConnectSiapkerjaInput,
  type MagangHubClient,
  type SiapkerjaConnectionStatus,
  type SiapkerjaService,
} from '@repo/contracts';
import { siapkerjaAccounts, type SiapkerjaAccountRow } from '@repo/db';
import { createPasswordCipher } from './encryption';
import { toProfileSummary } from './profile-summary';

export type SiapkerjaUpstreamClient = Pick<
  MagangHubClient,
  'login' | 'getProfile'
>;

export interface SiapkerjaServiceDeps {
  magangHub: SiapkerjaUpstreamClient;
  encryptionSecret: string;
}

function parseInput(input: ConnectSiapkerjaInput): {
  username: string;
  password: string;
} {
  const username =
    typeof input.username === 'string' ? input.username.trim() : '';
  const password = typeof input.password === 'string' ? input.password : '';

  if (!username) {
    throw new InvalidSiapkerjaInputError('SiapKerja username is required');
  }
  if (!password) {
    throw new InvalidSiapkerjaInputError('SiapKerja password is required');
  }

  return { username, password };
}

function isCredentialRejection(error: unknown): boolean {
  if (error instanceof MagangHubUnauthorizedError) {
    return true;
  }
  if (error instanceof MagangHubSsoError && error.step === 'credentials') {
    return (
      error.statusCode === undefined ||
      error.statusCode === 400 ||
      error.statusCode === 401 ||
      error.statusCode === 422
    );
  }
  return false;
}

function toConnectionStatus(
  row: SiapkerjaAccountRow
): SiapkerjaConnectionStatus {
  return {
    connected: true,
    siapkerjaUsername: row.siapkerjaUsername,
    lastVerifiedAt: row.lastVerifiedAt,
    profile: {
      fullname: row.fullname,
      mitra: row.mitra,
      position: row.position,
      participantId: row.participantId,
      startDate: row.startDate,
      endDate: row.endDate,
      companyAddress: row.companyAddress,
    },
  };
}

export function createSiapkerjaServiceInternal<
  THKT extends PgQueryResultHKT,
  TSchema extends Record<string, unknown> = Record<string, unknown>,
>(db: PgDatabase<THKT, TSchema>, deps: SiapkerjaServiceDeps): SiapkerjaService {
  const cipher = createPasswordCipher(deps.encryptionSecret);

  return {
    async getConnectionStatus(
      userId: string
    ): Promise<SiapkerjaConnectionStatus> {
      const [row] = await db
        .select()
        .from(siapkerjaAccounts)
        .where(eq(siapkerjaAccounts.userId, userId));

      return row ? toConnectionStatus(row) : { connected: false };
    },

    async connect(
      userId: string,
      input: ConnectSiapkerjaInput
    ): Promise<SiapkerjaConnectionStatus> {
      const { username, password } = parseInput(input);

      let profile;
      try {
        const session = await deps.magangHub.login({
          email: username,
          password,
        });
        profile = await deps.magangHub.getProfile(session.accessToken);
      } catch (error) {
        if (isCredentialRejection(error)) {
          throw new InvalidSiapkerjaCredentialsError();
        }
        if (error instanceof MagangHubApiError) {
          throw new SiapkerjaUpstreamError(undefined, { cause: error });
        }
        throw error;
      }

      const summary = toProfileSummary(profile, username);
      const now = new Date();
      const values = {
        siapkerjaUsername: username,
        encryptedPassword: cipher.encrypt(password),
        lastVerifiedAt: now,
        ...summary,
        updatedAt: now,
      };

      const [row] = await db
        .insert(siapkerjaAccounts)
        .values({ userId, ...values, createdAt: now })
        .onConflictDoUpdate({
          target: siapkerjaAccounts.userId,
          set: values,
        })
        .returning();

      if (!row) {
        throw new Error('failed to persist SiapKerja connection');
      }

      return toConnectionStatus(row);
    },
  };
}
