import { RuleTester } from 'eslint';
import { afterAll, describe, it } from 'vitest';
import { noCrossModuleInternalImportsRule } from '../../src/deep-modules.js';

(RuleTester as unknown as { afterAll: typeof afterAll }).afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const ruleTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
  },
});

ruleTester.run(
  'no-cross-module-internal-imports',
  noCrossModuleInternalImportsRule,
  {
    valid: [
      // Public barrel imports across modules (relative, src/, @/)
      {
        code: "import { authService } from '../auth';",
        filename: '/repo/apps/backend/src/modules/users/http.ts',
      },
      {
        code: "import { authService } from 'src/modules/auth/index';",
        filename: '/repo/apps/backend/src/modules/users/http.ts',
      },
      {
        code: "import { LoginForm } from '@/modules/auth';",
        filename: '/repo/apps/web/src/routes/login.tsx',
      },
      // Same-module internal imports (relative, src/, @/)
      {
        code: "import { verifyJwt } from './internal/jwt';",
        filename: '/repo/apps/backend/src/modules/auth/http.ts',
      },
      {
        code: "import { verifyJwt } from 'src/modules/auth/internal/jwt';",
        filename: '/repo/apps/backend/src/modules/auth/http.ts',
      },
      {
        code: "import { useAuthStore } from '@/modules/auth/internal/store';",
        filename: '/repo/apps/web/src/modules/auth/index.ts',
      },
      // Same-feature unit tests may import their own module's internal files
      {
        code: "import { useAuthStore } from '@/modules/auth/internal/store';",
        filename: '/repo/apps/web/test/unit/auth/store.test.ts',
      },
      {
        code: "import { verifyJwt } from 'src/modules/auth/internal/jwt';",
        filename: '/repo/apps/backend/test/unit/auth/jwt.test.ts',
      },
      {
        code: "import { verifyJwt } from '../../../src/modules/auth/internal/jwt';",
        filename: '/repo/apps/backend/test/unit/auth/jwt.test.ts',
      },
    ],
    invalid: [
      // Cross-module internal import via relative path
      {
        code: "import { verifyJwt } from '../auth/internal/jwt';",
        filename: '/repo/apps/backend/src/modules/users/http.ts',
        errors: [
          {
            message:
              'Importing from the internal folder of module "auth" is not allowed from module "users".',
          },
        ],
      },
      // Cross-module internal import via src/ path
      {
        code: "import { verifyJwt } from 'src/modules/auth/internal/jwt';",
        filename: '/repo/apps/backend/src/modules/users/http.ts',
        errors: [
          {
            message:
              'Importing from the internal folder of module "auth" is not allowed from module "users".',
          },
        ],
      },
      // Cross-module internal import via @/ path alias
      {
        code: "import { useAuthStore } from '@/modules/auth/internal/store';",
        filename:
          '/repo/apps/web/src/modules/dashboard/internal/DashboardView.tsx',
        errors: [
          {
            message:
              'Importing from the internal folder of module "auth" is not allowed from module "dashboard".',
          },
        ],
      },
      // Outside-module import via @/ path alias (e.g., route or composition root)
      {
        code: "import { useAuthStore } from '@/modules/auth/internal/store';",
        filename: '/repo/apps/web/src/routes/login.tsx',
        errors: [
          {
            message:
              'Importing from the internal folder of module "auth" is not allowed from outside the module.',
          },
        ],
      },
      // Outside-module import via relative path
      {
        code: "import { verifyJwt } from './modules/auth/internal/jwt';",
        filename: '/repo/apps/backend/src/app.ts',
        errors: [
          {
            message:
              'Importing from the internal folder of module "auth" is not allowed from outside the module.',
          },
        ],
      },
      // Outside-module import via src/ path
      {
        code: "import { verifyJwt } from 'src/modules/auth/internal/jwt';",
        filename: '/repo/apps/backend/src/app.ts',
        errors: [
          {
            message:
              'Importing from the internal folder of module "auth" is not allowed from outside the module.',
          },
        ],
      },
      // Cross-module unit test import via @/ path alias
      {
        code: "import { useAuthStore } from '@/modules/auth/internal/store';",
        filename: '/repo/apps/web/test/unit/dashboard/DashboardView.test.tsx',
        errors: [
          {
            message:
              'Importing from the internal folder of module "auth" is not allowed from module "dashboard".',
          },
        ],
      },
      // Integration test importing internal via @/ path alias
      {
        code: "import { verifyJwt } from '@/modules/auth/internal/jwt';",
        filename: '/repo/apps/backend/test/integration/auth/login.test.ts',
        errors: [
          {
            message:
              'Importing from the internal folder of module "auth" is not allowed from outside the module.',
          },
        ],
      },
      // Named re-export from internal via @/
      {
        code: "export { verifyJwt } from '@/modules/auth/internal/jwt';",
        filename: '/repo/apps/backend/src/modules/users/index.ts',
        errors: [
          {
            message:
              'Importing from the internal folder of module "auth" is not allowed from module "users".',
          },
        ],
      },
      // Star re-export from internal via @/
      {
        code: "export * from '@/modules/auth/internal/jwt';",
        filename: '/repo/apps/backend/src/modules/users/index.ts',
        errors: [
          {
            message:
              'Importing from the internal folder of module "auth" is not allowed from module "users".',
          },
        ],
      },
      // Dynamic import from internal via @/
      {
        code: "const mod = import('@/modules/auth/internal/jwt');",
        filename: '/repo/apps/backend/src/modules/users/http.ts',
        errors: [
          {
            message:
              'Importing from the internal folder of module "auth" is not allowed from module "users".',
          },
        ],
      },
    ],
  }
);
