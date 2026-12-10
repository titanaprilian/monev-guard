import { describe, expect, expectTypeOf, it } from 'vitest';
import * as fc from 'fast-check';
import * as contracts from '../../src';
import {
  AccountLockedError,
  EmailAlreadyRegisteredError,
  InvalidCredentialsError,
  InvalidRegistrationInputError,
  UnauthorizedError,
  UserNotFoundError,
  type AuthResult,
  type AuthenticationService,
  type RefreshTokenInput,
  type RegisterInput,
  type User,
  type VerifyCredentialsInput,
} from '../../src';

describe('auth contract errors', () => {
  it('creates EmailAlreadyRegisteredError with message', () => {
    const error = new EmailAlreadyRegisteredError('test@example.com');
    expect(error.message).toBe('email already registered: test@example.com');
    expect(error.name).toBe('EmailAlreadyRegisteredError');
  });

  it('creates InvalidCredentialsError with message', () => {
    const error = new InvalidCredentialsError();
    expect(error.message).toBe('invalid email or password');
    expect(error.name).toBe('InvalidCredentialsError');
  });

  it('creates InvalidRegistrationInputError, AccountLockedError, UnauthorizedError, and UserNotFoundError', () => {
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

    const notFoundDefault = new UserNotFoundError();
    expect(notFoundDefault.name).toBe('UserNotFoundError');
    expect(notFoundDefault.message).toBe('user not found');

    const notFoundCustom = new UserNotFoundError('missing user');
    expect(notFoundCustom.message).toBe('missing user');
  });
});

describe('auth contract property-based tests', () => {
  it('preserves arbitrary emails in EmailAlreadyRegisteredError', () => {
    fc.assert(
      fc.property(fc.emailAddress(), (email) => {
        const error = new EmailAlreadyRegisteredError(email);
        expect(error).toBeInstanceOf(Error);
        expect(error.name).toBe('EmailAlreadyRegisteredError');
        expect(error.message).toBe(`email already registered: ${email}`);
      })
    );
  });

  it('preserves arbitrary messages across message-parameterized contract errors', () => {
    fc.assert(
      fc.property(fc.string(), (message) => {
        const invalidReg = new InvalidRegistrationInputError(message);
        const unauth = new UnauthorizedError(message);
        const notFound = new UserNotFoundError(message);

        expect(invalidReg.message).toBe(message);
        expect(unauth.message).toBe(message);
        expect(notFound.message).toBe(message);
      })
    );
  });

  it('accepts arbitrary boundary strings in RegisterInput, VerifyCredentialsInput, and RefreshTokenInput', () => {
    fc.assert(
      fc.property(
        fc.string(),
        fc.emailAddress(),
        fc.string({ minLength: 0, maxLength: 128 }),
        fc.string(),
        (name, email, password, refreshToken) => {
          const registerInput: RegisterInput = { name, email, password };
          const loginInput: VerifyCredentialsInput = { email, password };
          const refreshInput: RefreshTokenInput = { refreshToken };

          expect(registerInput.name).toBe(name);
          expect(registerInput.email).toBe(email);
          expect(registerInput.password).toBe(password);
          expect(loginInput.email).toBe(email);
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

  it('defines strongly typed AuthenticationService methods', () => {
    expectTypeOf<Parameters<AuthenticationService['register']>>().toEqualTypeOf<
      [RegisterInput]
    >();
    expectTypeOf<ReturnType<AuthenticationService['register']>>().toEqualTypeOf<
      Promise<AuthResult>
    >();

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
