# Monorepo Starter

A TypeScript monorepo starter built with [Bun](https://bun.sh), [Elysia](https://elysiajs.com), Vite, React, TanStack Router, and Drizzle ORM, structured around a Deep Modules architecture.

## Repository structure

- `apps/backend`: Elysia HTTP API server (`@repo/backend`) with Eden RPC type exports.
- `apps/web`: Vite, React, and TanStack Router frontend (`@repo/web`).
- `packages/contracts`: Shared TypeScript domain interfaces, input/output types, and error classes (`@repo/contracts`).
- `packages/db`: Drizzle ORM schema, PostgreSQL client, migrations, and seed script (`@repo/db`).
- `packages/config-vitest`: Shared Vitest configurations for Node and React/jsdom (`@repo/config-vitest`).
- `docs/adr`: Architecture Decision Records for key technical choices.
- `AGENTS.md`: Root Agent Context Protocol and Deep Modules rules.
- `ARCHITECTURE.md`: Monorepo codemap, module boundaries, Eden RPC type flow, auth lifecycle, and database workflow.
- `CONTEXT.md`: Starter domain terminology for authentication and system settings.

## Getting started

### Prerequisites

Install these tools before running the workspace:

- [Bun](https://bun.sh) (`>=1.3.14 <2`) for package management, scripts, and running the backend runtime.
- [Node.js](https://nodejs.org) for running Vitest unit and integration suites.
- [PostgreSQL](https://www.postgresql.org) running locally or in a container on port `5432`.

### Installation

Install all workspace dependencies from the repository root:

```bash
bun install
```

### Environment configuration

Copy `.env.example` to configure local environment variables:

- Root reference: [`.env.example`](./.env.example) defines `DATABASE_URL`, `JWT_SECRET`, `ENCRYPTION_SECRET`, and `VITE_API_URL`.
- Backend runtime (`apps/backend/.env`): loaded automatically by `bun run --env-file=.env` during `dev`. Set `DATABASE_URL`, `JWT_SECRET`, and `ENCRYPTION_SECRET`.
- Backend integration tests (`apps/backend/.env.test`): committed with `NODE_ENV=test`, `DATABASE_URL=postgres://postgres:root_password@localhost:5432/test_db`, plus test `JWT_SECRET` and `ENCRYPTION_SECRET` values.
- Database CLI (`packages/db/.env`): used by Drizzle Kit commands (`db:generate`, `db:push`, `db:migrate`, `db:seed`) when `DATABASE_URL` is not exported in your shell.

### Database migrations and seeding

Ensure PostgreSQL is running, then apply migrations and seed starter data:

```bash
bun run db:migrate
bun run db:seed
```

Available database commands from the root:

- `bun run db:generate`: Generate a new SQL migration from schema changes in `packages/db/src/schema/`.
- `bun run db:migrate`: Apply pending SQL migrations in `packages/db/drizzle/`.
- `bun run db:push`: Push schema changes directly without generating migration files (local prototyping only).
- `bun run db:seed`: Seed deterministic starter users (`test@example.com` and `user@example.com`, password `password123`) and system settings.

### Building and running the backend image

Build the backend image for `linux/amd64` from the repository root:

```bash
docker build --platform linux/amd64 -t monev-guard-backend .
```

Run the image with a PostgreSQL URL that the container can reach. The container applies pending migrations before it starts the HTTP server. Set `JWT_SECRET` and `ENCRYPTION_SECRET` to deployment secrets. Set `CORS_ORIGIN` when a browser frontend uses a different origin.

```bash
docker run --rm -p 3000:3000 \
  -e DATABASE_URL='postgres://postgres:password@db-host:5432/postgres' \
  -e CORS_ORIGIN='https://frontend.example.com' \
  -e JWT_SECRET='replace-with-a-secret' \
  -e ENCRYPTION_SECRET='replace-with-a-secret' \
  monev-guard-backend
```

The health endpoint is available at `http://localhost:3000/health`.

### Building and running the web image

Build the web image for `linux/amd64` from the repository root. `VITE_API_URL` is compiled into the static bundle, so set it to the backend URL that browsers will call:

```bash
docker build --platform linux/amd64 -f Dockerfile.web \
  --build-arg VITE_API_URL='https://api.example.com' \
  -t monev-guard-web .
```

Run the image and publish port 80. Nginx serves the static bundle and falls back to `index.html`, so client-side routes resolve when loaded directly:

```bash
docker run --rm -p 8080:80 monev-guard-web
```

Open `http://localhost:8080`. The API URL is fixed at build time, so rebuild the image when it changes.

Serve the web app and the API from the same site, for example subdomains of one registrable domain. The API refresh cookie is `SameSite=Lax`, so hosting them on unrelated domains breaks token refresh.

### Publishing images to GHCR

The `Docker Publish` workflow builds both images for `linux/amd64` and pushes them to the GitHub Container Registry on every push to `main`, on `v*` tags, and on manual dispatch. It authenticates with the workflow `GITHUB_TOKEN`, so pushing needs no extra registry token.

Set the repository variable `VITE_API_URL` under **Settings -> Secrets and variables -> Actions -> Variables** to the backend URL that browsers will call. The web image build fails when the variable is empty.

The workflow publishes these images:

- `ghcr.io/titanaprilian/monev-guard-backend`
- `ghcr.io/titanaprilian/monev-guard-web`

Every build is tagged `sha-<short>`. Pushes to `main` also tag `latest`, and `v*` tags publish the semver version (for example, `v1.2.3` publishes `1.2.3`).

GHCR packages are private by default. Make each package public in its repository settings, or log in on the VPS with a token that has `read:packages`:

```bash
echo "$TOKEN" | docker login ghcr.io -u <github-user> --password-stdin
docker pull ghcr.io/titanaprilian/monev-guard-backend:latest
docker pull ghcr.io/titanaprilian/monev-guard-web:latest
```

### Deploying the production stack on a VPS

`docker-compose.prod.yml` runs the published GHCR images next to a private PostgreSQL service. Compose publishes the backend on `BACKEND_PORT` (default `3000`) and the web app on `WEB_PORT` (default `80`). PostgreSQL stores its data in the `postgres_data` volume and stays inside the compose network, with no published host port.

Copy the production template and replace every placeholder:

```bash
cp .env.prod.example .env
```

Compose reads `.env` from the repository root automatically. Both `.env` and `.env.prod` are gitignored, so a filled copy cannot be committed.

Validate the resolved configuration, then start the stack:

```bash
docker compose -f docker-compose.prod.yml config
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml ps
docker compose -f docker-compose.prod.yml logs -f backend
```

`config` resolves every compose default, so it prints the effective configuration before any `.env` exists and validates the file in CI on every push.

Keep `DATABASE_URL` pointed at the `postgres` service, with the same user, password, and database as the PostgreSQL credentials above it. Set `CORS_ORIGIN` to the browser origin that serves the web app, for example `https://monev.example.com`. The backend sends an allow-origin header only to that exact origin, so a mismatch breaks browser requests.

The web bundle's API URL is compiled into the image by the `VITE_API_URL` repository variable at build time in the GHCR workflow. Editing `.env` cannot retarget a running web container; rebuild and pull the image after that variable changes.

### Running development servers

Start all applications in parallel via Turborepo:

```bash
bun run dev
```

This runs both `@repo/backend` on `http://localhost:3000` and `@repo/web` on `http://localhost:5173`. To start a single app:

```bash
bun run dev:backend
bun run dev:web
```

### Running tests and verification

Run unit tests across all workspaces (uses Vitest on Node.js; bare `bun test` is not supported):

```bash
bun run test
```

Run backend integration tests against a running PostgreSQL instance (`test_db` is created and migrated automatically by `apps/backend/test/global-setup.ts`):

```bash
bun run test:integration
```

Run the full verification suite:

```bash
bun run typecheck && bun run lint && bun run test && bun run build
```

## Documentation index

- [Root Agent Context Protocol](./AGENTS.md)
- [Backend Agent Context Protocol](./apps/backend/AGENTS.md)
- [Web Agent Context Protocol](./apps/web/AGENTS.md)
- [Database Agent Context Protocol](./packages/db/AGENTS.md)
- [Frontend Design Specification](./apps/web/DESIGN.md)
- [Architecture Overview](./ARCHITECTURE.md)
- [Domain Context](./CONTEXT.md)
- [Architecture Decision Records](./docs/adr/0001-deep-modules-with-lint-enforcement.md)
