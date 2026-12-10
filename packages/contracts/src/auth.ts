export type UserRole = 'admin' | 'user';

export type User = {
  id: string;
  email: string;
  name?: string;
  role: UserRole;
  createdAt: Date;
};

export function hasRole(
  user: Pick<User, 'role'> | null | undefined,
  role: UserRole
): boolean {
  return user?.role === role;
}

export function isAdmin(user: Pick<User, 'role'> | null | undefined): boolean {
  return hasRole(user, 'admin');
}

export function isRegularUser(
  user: Pick<User, 'role'> | null | undefined
): boolean {
  return hasRole(user, 'user');
}

export type VerifyCredentialsInput = {
  email: string;
  password: string;
};

export type CreateUserInput = {
  name: string;
  email: string;
  password: string;
  role?: UserRole;
};

export type ChangeUserPasswordInput = {
  userId: string;
  password: string;
};

export type UpdateUserInput = {
  userId: string;
  actorUserId: string;
  name: string;
  email: string;
  role: UserRole;
};

export type DeleteUserInput = {
  userId: string;
  actorUserId: string;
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

export class ForbiddenError extends Error {
  constructor(message: string = 'forbidden') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export class UserNotFoundError extends Error {
  constructor(message: string = 'user not found') {
    super(message);
    this.name = 'UserNotFoundError';
  }
}

export class InvalidUserInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidUserInputError';
  }
}

export class EmailAlreadyExistsError extends Error {
  constructor(message: string = 'email already exists') {
    super(message);
    this.name = 'EmailAlreadyExistsError';
  }
}

export class SelfDemotionNotAllowedError extends Error {
  constructor(message: string = 'cannot demote your own admin account') {
    super(message);
    this.name = 'SelfDemotionNotAllowedError';
  }
}

export class LastAdminDemotionError extends Error {
  constructor(
    message: string = 'cannot demote the last remaining administrator'
  ) {
    super(message);
    this.name = 'LastAdminDemotionError';
  }
}

export class SelfDeletionNotAllowedError extends Error {
  constructor(message: string = 'cannot delete your own admin account') {
    super(message);
    this.name = 'SelfDeletionNotAllowedError';
  }
}

export class LastAdminDeletionError extends Error {
  constructor(
    message: string = 'cannot delete the last remaining administrator'
  ) {
    super(message);
    this.name = 'LastAdminDeletionError';
  }
}

export interface AuthenticationService {
  verifyCredentials(input: VerifyCredentialsInput): Promise<AuthResult>;
  getUserProfile(userId: string): Promise<User>;
  logout(token: string): Promise<void>;
  logoutAll(userId: string): Promise<void>;
  refresh(token: string | RefreshTokenInput): Promise<AuthResult>;
}

export interface UsersService {
  listUsers(): Promise<User[]>;
  createUser(input: CreateUserInput): Promise<User>;
  updateUser(input: UpdateUserInput): Promise<User>;
  changeUserPassword(input: ChangeUserPasswordInput): Promise<void>;
  deleteUser(input: DeleteUserInput): Promise<void>;
}
