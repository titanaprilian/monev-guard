export type User = {
  id: string;
  email: string;
  name?: string;
  createdAt: Date;
};

export type RegisterInput = {
  name: string;
  email: string;
  password: string;
};

export type VerifyCredentialsInput = {
  email: string;
  password: string;
};

export type RefreshTokenInput = {
  refreshToken: string;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
};

export type AuthResult = {
  user: User;
  tokens: AuthTokens;
  accessToken: string;
  refreshToken: string;
};

export class EmailAlreadyRegisteredError extends Error {
  constructor(email: string) {
    super(`email already registered: ${email}`);
    this.name = 'EmailAlreadyRegisteredError';
  }
}

export class InvalidRegistrationInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidRegistrationInputError';
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super('invalid email or password');
    this.name = 'InvalidCredentialsError';
  }
}

export class AccountLockedError extends Error {
  constructor() {
    super('account is locked');
    this.name = 'AccountLockedError';
  }
}

export class UnauthorizedError extends Error {
  constructor(message: string = 'unauthorized') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export class UserNotFoundError extends Error {
  constructor(message: string = 'user not found') {
    super(message);
    this.name = 'UserNotFoundError';
  }
}

export interface AuthenticationService {
  register(input: RegisterInput): Promise<AuthResult>;
  verifyCredentials(input: VerifyCredentialsInput): Promise<AuthResult>;
  getUserProfile(userId: string): Promise<User>;
  logout(token: string): Promise<void>;
  logoutAll(userId: string): Promise<void>;
  refresh(token: string | RefreshTokenInput): Promise<AuthResult>;
}
