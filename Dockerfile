FROM oven/bun:1.3.14 AS build

WORKDIR /app
COPY . .
RUN bun install --frozen-lockfile
RUN NODE_ENV=production bun run build --filter=@repo/backend...

FROM oven/bun:1.3.14 AS runtime

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    DRIZZLE_MIGRATIONS_FOLDER=/app/migrations
COPY --from=build --chown=bun:bun /app/apps/backend/dist/index.js ./apps/backend/dist/index.js
COPY --from=build --chown=bun:bun /app/packages/db/drizzle ./migrations

USER bun
EXPOSE 3000
CMD ["bun", "apps/backend/dist/index.js"]
