import { describe, expect, expectTypeOf, it } from 'vitest';
import * as fc from 'fast-check';
import * as contracts from '../../src';
import {
  AccountLockedError,
  ForbiddenError,
  InvalidCredentialsError,
  InvalidRegistrationInputError,
  LastAdminDeletionError,
  SelfDeletionNotAllowedError,
  UnauthorizedError,
  UserNotFoundError,
  hasRole,
  isAdmin,
  isRegularUser,
  type AuthResult,
  type AuthenticationService,
  type RefreshTokenInput,
  type User,
  type UserRole,
  type VerifyCredentialsInput,
} from '../../src';

describe('auth contract errors', () => {
  it('creates InvalidCredentialsError with message', () => {
    const error = new InvalidCredentialsError();
    expect(error.message).toBe('invalid email or password');
    expect(error.name).toBe('InvalidCredentialsError');
  });

  it('creates InvalidRegistrationInputError, AccountLockedError, UnauthorizedError, ForbiddenError, and UserNotFoundError', () => {
    const invalidInput = new InvalidRegistrationInputError('bad password');
    expect(invalidInput).toBeInstanceOf(Error);
    expect(invalidInput.name).toBe('InvalidRegistrationInputError');
    expect(invalidInput.message).toBe('bad password');

    const locked = new AccountLockedError();
    expect(locked).toBeInstanceOf(Error);
    expect(locked.name).toBe('AccountLockedError');
    expect(locked.message).toBe('account is locked');

    const unauthDefault = new UnauthorizedError();
    expect(unauthDefault.name).toBe('UnauthorizedError');
    expect(unauthDefault.message).toBe('unauthorized');

    const unauthCustom = new UnauthorizedError('token expired');
    expect(unauthCustom.message).toBe('token expired');

    const forbiddenDefault = new ForbiddenError();
    expect(forbiddenDefault).toBeInstanceOf(Error);
    expect(forbiddenDefault.name).toBe('ForbiddenError');
    expect(forbiddenDefault.message).toBe('forbidden');

    const forbiddenCustom = new ForbiddenError('admin required');
    expect(forbiddenCustom.message).toBe('admin required');

    const notFoundDefault = new UserNotFoundError();
    expect(notFoundDefault.name).toBe('UserNotFoundError');
    expect(notFoundDefault.message).toBe('user not found');

    const notFoundCustom = new UserNotFoundError('missing user');
    expect(notFoundCustom.message).toBe('missing user');

    const selfDeleteDefault = new SelfDeletionNotAllowedError();
    expect(selfDeleteDefault).toBeInstanceOf(Error);
    expect(selfDeleteDefault.name).toBe('SelfDeletionNotAllowedError');
    expect(selfDeleteDefault.message).toBe(
      'cannot delete your own admin account'
    );

    const lastAdminDeleteDefault = new LastAdminDeletionError();
    expect(lastAdminDeleteDefault).toBeInstanceOf(Error);
    expect(lastAdminDeleteDefault.name).toBe('LastAdminDeletionError');
    expect(lastAdminDeleteDefault.message).toBe(
      'cannot delete the last remaining administrator'
    );
  });
});

describe('auth contract role helpers', () => {
  const adminUser: User = {
    id: 'u-admin',
    email: 'admin@example.com',
    name: 'Admin',
    role: 'admin',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  const regularUser: User = {
    id: 'u-user',
    email: 'user@example.com',
    name: 'User',
    role: 'user',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  it('checks roles accurately for admin, user, and nullish inputs', () => {
    expect(hasRole(adminUser, 'admin')).toBe(true);
    expect(hasRole(adminUser, 'user')).toBe(false);
    expect(hasRole(regularUser, 'user')).toBe(true);
    expect(hasRole(regularUser, 'admin')).toBe(false);
    expect(hasRole(null, 'admin')).toBe(false);
    expect(hasRole(undefined, 'user')).toBe(false);

    expect(isAdmin(adminUser)).toBe(true);
    expect(isAdmin(regularUser)).toBe(false);
    expect(isAdmin(null)).toBe(false);
    expect(isAdmin(undefined)).toBe(false);

    expect(isRegularUser(regularUser)).toBe(true);
    expect(isRegularUser(adminUser)).toBe(false);
    expect(isRegularUser(null)).toBe(false);
    expect(isRegularUser(undefined)).toBe(false);
  });
});

describe('auth contract property-based tests', () => {
  it('preserves arbitrary messages across message-parameterized contract errors', () => {
    fc.assert(
      fc.property(fc.string(), (message) => {
        const invalidReg = new InvalidRegistrationInputError(message);
        const unauth = new UnauthorizedError(message);
        const forbidden = new ForbiddenError(message);
        const notFound = new UserNotFoundError(message);

        expect(invalidReg.message).toBe(message);
        expect(unauth.message).toBe(message);
        expect(forbidden.message).toBe(message);
        expect(notFound.message).toBe(message);
      })
    );
  });

  it('accepts arbitrary boundary strings in VerifyCredentialsInput and RefreshTokenInput', () => {
    fc.assert(
      fc.property(
        fc.emailAddress(),
        fc.string({ minLength: 0, maxLength: 128 }),
        fc.string(),
        (email, password, refreshToken) => {
          const loginInput: VerifyCredentialsInput = { email, password };
          const refreshInput: RefreshTokenInput = { refreshToken };

          expect(loginInput.email).toBe(email);
          expect(loginInput.password).toBe(password);
          expect(refreshInput.refreshToken).toBe(refreshToken);
        }
      )
    );
  });
});

describe('contracts surface', () => {
  it('does not export placeholder Dummy values', () => {
    expect('DUMMY_VALUE' in contracts).toBe(false);
  });

  it('defines strongly typed UserRole and AuthenticationService methods', () => {
    expectTypeOf<UserRole>().toEqualTypeOf<'admin' | 'user'>();
    expectTypeOf<User['role']>().toEqualTypeOf<UserRole>();

    expectTypeOf<
      Parameters<AuthenticationService['verifyCredentials']>
    >().toEqualTypeOf<[VerifyCredentialsInput]>();
    expectTypeOf<
      ReturnType<AuthenticationService['verifyCredentials']>
    >().toEqualTypeOf<Promise<AuthResult>>();

    expectTypeOf<
      Parameters<AuthenticationService['getUserProfile']>
    >().toEqualTypeOf<[string]>();
    expectTypeOf<
      ReturnType<AuthenticationService['getUserProfile']>
    >().toEqualTypeOf<Promise<User>>();

    expectTypeOf<Parameters<AuthenticationService['logout']>>().toEqualTypeOf<
      [string]
    >();
    expectTypeOf<ReturnType<AuthenticationService['logout']>>().toEqualTypeOf<
      Promise<void>
    >();

    expectTypeOf<
      Parameters<AuthenticationService['logoutAll']>
    >().toEqualTypeOf<[string]>();
    expectTypeOf<
      ReturnType<AuthenticationService['logoutAll']>
    >().toEqualTypeOf<Promise<void>>();

    expectTypeOf<Parameters<AuthenticationService['refresh']>>().toEqualTypeOf<
      [string | RefreshTokenInput]
    >();
    expectTypeOf<ReturnType<AuthenticationService['refresh']>>().toEqualTypeOf<
      Promise<AuthResult>
    >();
  });
});
