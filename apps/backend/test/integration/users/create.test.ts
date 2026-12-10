import { beforeAll, describe, expect, it } from 'vitest';
import { buildApp, request, type App } from '../../utils/app';
import { authHeaders, registerUser } from '../../utils/auth';

describe('POST /users integration', () => {
  let app: App;

  beforeAll(async () => {
    app = await buildApp();
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app, {
      method: 'POST',
      path: '/users',
      body: {
        name: 'New User',
        email: 'new@example.com',
        password: 'password123',
      },
    });

    expect(res.status).toBe(401);
  });

  it('returns 403 for authenticated regular user', async () => {
    const { accessToken } = await registerUser(app, { role: 'user' });

    const res = await request(app, {
      method: 'POST',
      path: '/users',
      headers: authHeaders(accessToken),
      body: {
        name: 'New User',
        email: 'new@example.com',
        password: 'password123',
      },
    });

    expect(res.status).toBe(403);
    const body = res.body as { error: { code: string } };
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('creates a user with default role and lets them sign in immediately', async () => {
    const admin = await registerUser(app, {
      email: 'admin-creator@example.com',
      role: 'admin',
    });

    const createRes = await request(app, {
      method: 'POST',
      path: '/users',
      headers: authHeaders(admin.accessToken),
      body: {
        name: '  Created Member  ',
        email: '  Member.New@Example.COM ',
        password: 'secure-password-123',
      },
    });

    expect(createRes.status).toBe(200);
    const createdBody = createRes.body as {
      data: {
        id: string;
        name: string;
        email: string;
        role: string;
        createdAt: string;
        passwordHash?: string;
      };
    };

    expect(createdBody.data).toMatchObject({
      name: 'Created Member',
      email: 'member.new@example.com',
      role: 'user',
    });
    expect(createdBody.data.id).toBeTruthy();
    expect(createdBody.data.createdAt).toBeTruthy();
    expect(createdBody.data.passwordHash).toBeUndefined();

    const loginRes = await request(app, {
      method: 'POST',
      path: '/auth/login',
      body: {
        email: 'member.new@example.com',
        password: 'secure-password-123',
      },
    });

    expect(loginRes.status).toBe(200);
    const loginBody = loginRes.body as {
      data: { user: { role: string; email: string } };
    };
    expect(loginBody.data.user.email).toBe('member.new@example.com');
    expect(loginBody.data.user.role).toBe('user');
  });

  it('creates an admin user who can immediately sign in with admin role', async () => {
    const admin = await registerUser(app, {
      email: 'root-admin@example.com',
      role: 'admin',
    });

    const createRes = await request(app, {
      method: 'POST',
      path: '/users',
      headers: authHeaders(admin.accessToken),
      body: {
        name: 'Second Admin',
        email: 'second-admin@example.com',
        password: 'admin-password-123',
        role: 'admin',
      },
    });

    expect(createRes.status).toBe(200);
    const createdBody = createRes.body as { data: { role: string } };
    expect(createdBody.data.role).toBe('admin');

    const loginRes = await request(app, {
      method: 'POST',
      path: '/auth/login',
      body: {
        email: 'second-admin@example.com',
        password: 'admin-password-123',
      },
    });

    expect(loginRes.status).toBe(200);
    const loginBody = loginRes.body as { data: { user: { role: string } } };
    expect(loginBody.data.user.role).toBe('admin');
  });

  it('returns 400 on validation errors and 409 on case-insensitive duplicate email', async () => {
    const admin = await registerUser(app, {
      email: 'validator-admin@example.com',
      role: 'admin',
    });

    const invalidCases = [
      { name: '', email: 'a@example.com', password: 'password123' },
      { name: 'Valid', email: 'not-an-email', password: 'password123' },
      { name: 'Valid', email: 'a@example.com', password: 'short' },
      {
        name: 'Valid',
        email: 'a@example.com',
        password: 'password123',
        role: 'owner',
      },
    ];

    for (const payload of invalidCases) {
      const res = await request(app, {
        method: 'POST',
        path: '/users',
        headers: authHeaders(admin.accessToken),
        body: payload,
      });
      expect(res.status).toBe(400);
      const body = res.body as { error: { code: string } };
      expect(body.error.code).toBe('INVALID_USER_INPUT');
    }

    const firstRes = await request(app, {
      method: 'POST',
      path: '/users',
      headers: authHeaders(admin.accessToken),
      body: {
        name: 'Duplicate Target',
        email: 'DupUser@Example.com',
        password: 'password123',
      },
    });
    expect(firstRes.status).toBe(200);

    const dupRes = await request(app, {
      method: 'POST',
      path: '/users',
      headers: authHeaders(admin.accessToken),
      body: {
        name: 'Duplicate Attempt',
        email: 'dupuser@example.com',
        password: 'password123',
      },
    });
    expect(dupRes.status).toBe(409);
    const dupBody = dupRes.body as { error: { code: string } };
    expect(dupBody.error.code).toBe('EMAIL_ALREADY_EXISTS');
  });
});
