import { eq } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  InvalidSiapkerjaCredentialsError,
  InvalidSiapkerjaInputError,
  MagangHubApiError,
  MagangHubSsoError,
  MagangHubUnauthorizedError,
  SiapkerjaNotConnectedError,
  SiapkerjaUpstreamError,
  type ConnectSiapkerjaInput,
  type MagangHubClient,
  type MagangHubProfile,
  type MagangHubSession,
  type SiapkerjaConnectionStatus,
  type SiapkerjaService,
} from '@repo/contracts';
import { siapkerjaAccounts, type SiapkerjaAccountRow } from '@repo/db';
import { createPasswordCipher, type PasswordCipher } from './encryption';
import { toProfileSummary } from './profile-summary';
import {
  isAccessTokenReusable,
  resolveAccessTokenExpiresAt,
} from './token-expiry';

export type SiapkerjaUpstreamClient = Pick<
  MagangHubClient,
  'login' | 'getProfile'
>;

export interface SiapkerjaServiceDeps {
  magangHub: SiapkerjaUpstreamClient;
  encryptionSecret: string;
}

export type SiapkerjaMonevAccess =
  | { kind: 'ready'; accessToken: string; participantId: string }
  | { kind: 'unconfigured' };

export interface SiapkerjaMonevAccessProvider {
  withMonevAccess<T>(
    userId: string,
    run: (access: SiapkerjaMonevAccess) => Promise<T>
  ): Promise<T>;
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

function mapAuthenticationError(error: unknown): never {
  if (isCredentialRejection(error)) {
    throw new InvalidSiapkerjaCredentialsError();
  }
  if (error instanceof MagangHubApiError) {
    throw new SiapkerjaUpstreamError(undefined, { cause: error });
  }
  throw error;
}

async function loginWithCredentials(
  client: SiapkerjaUpstreamClient,
  username: string,
  password: string
): Promise<MagangHubSession> {
  try {
    return await client.login({ email: username, password });
  } catch (error) {
    return mapAuthenticationError(error);
  }
}

async function authenticateAndFetchProfile(
  client: SiapkerjaUpstreamClient,
  username: string,
  password: string
): Promise<{ session: MagangHubSession; profile: MagangHubProfile }> {
  const session = await loginWithCredentials(client, username, password);
  try {
    const profile = await client.getProfile(session.accessToken);
    return { session, profile };
  } catch (error) {
    return mapAuthenticationError(error);
  }
}

function toCachedAccessToken(
  session: MagangHubSession,
  cipher: PasswordCipher,
  loginAt: Date
): Pick<SiapkerjaAccountRow, 'encryptedAccessToken' | 'accessTokenExpiresAt'> {
  return {
    encryptedAccessToken: cipher.encrypt(session.accessToken),
    accessTokenExpiresAt: resolveAccessTokenExpiresAt(session, loginAt),
  };
}

function tryDecryptCachedAccessToken(
  account: SiapkerjaAccountRow,
  cipher: PasswordCipher,
  now: Date
): string | null {
  if (
    !account.encryptedAccessToken ||
    !isAccessTokenReusable(account.accessTokenExpiresAt, now)
  ) {
    return null;
  }
  try {
    return cipher.decrypt(account.encryptedAccessToken) || null;
  } catch {
    return null;
  }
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
>(
  db: PgDatabase<THKT, TSchema>,
  deps: SiapkerjaServiceDeps
): SiapkerjaService & SiapkerjaMonevAccessProvider {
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
      const { session, profile } = await authenticateAndFetchProfile(
        deps.magangHub,
        username,
        password
      );
      const summary = toProfileSummary(profile, username);
      const now = new Date();
      const values = {
        siapkerjaUsername: username,
        encryptedPassword: cipher.encrypt(password),
        ...toCachedAccessToken(session, cipher, now),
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

    async verify(userId: string): Promise<SiapkerjaConnectionStatus> {
      const [existing] = await db
        .select()
        .from(siapkerjaAccounts)
        .where(eq(siapkerjaAccounts.userId, userId));

      if (!existing) {
        throw new SiapkerjaNotConnectedError();
      }

      const { session, profile } = await authenticateAndFetchProfile(
        deps.magangHub,
        existing.siapkerjaUsername,
        cipher.decrypt(existing.encryptedPassword)
      );
      const summary = toProfileSummary(profile, existing.siapkerjaUsername);
      const now = new Date();

      const [row] = await db
        .update(siapkerjaAccounts)
        .set({
          ...toCachedAccessToken(session, cipher, now),
          lastVerifiedAt: now,
          ...summary,
          updatedAt: now,
        })
        .where(eq(siapkerjaAccounts.userId, userId))
        .returning();

      if (!row) {
        throw new SiapkerjaNotConnectedError();
      }

      return toConnectionStatus(row);
    },

    async disconnect(userId: string): Promise<SiapkerjaConnectionStatus> {
      await db
        .delete(siapkerjaAccounts)
        .where(eq(siapkerjaAccounts.userId, userId));
      return { connected: false };
    },

    async withMonevAccess<T>(
      userId: string,
      run: (access: SiapkerjaMonevAccess) => Promise<T>
    ): Promise<T> {
      const [account] = await db
        .select()
        .from(siapkerjaAccounts)
        .where(eq(siapkerjaAccounts.userId, userId));

      if (!account) {
        throw new SiapkerjaNotConnectedError();
      }
      if (!account.participantId) {
        return run({ kind: 'unconfigured' });
      }

      const cachedAccessToken = tryDecryptCachedAccessToken(
        account,
        cipher,
        new Date()
      );
      if (cachedAccessToken) {
        return run({
          kind: 'ready',
          accessToken: cachedAccessToken,
          participantId: account.participantId,
        });
      }

      const session = await loginWithCredentials(
        deps.magangHub,
        account.siapkerjaUsername,
        cipher.decrypt(account.encryptedPassword)
      );
      const loginAt = new Date();
      await db
        .update(siapkerjaAccounts)
        .set({
          ...toCachedAccessToken(session, cipher, loginAt),
          updatedAt: loginAt,
        })
        .where(eq(siapkerjaAccounts.userId, userId));

      return run({
        kind: 'ready',
        accessToken: session.accessToken,
        participantId: account.participantId,
      });
    },
  };
}
