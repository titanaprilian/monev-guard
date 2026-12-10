# MagangHub API Reference

Reference documentation for the 13 upstream Kemnaker SSO and MagangHub Monev endpoints. All endpoint definitions, normalized camelCase DTOs, client interfaces, and error types live in [`packages/contracts/src/maganghub.ts`](../packages/contracts/src/maganghub.ts) (`@repo/contracts`).

## Base URLs

Default base URLs are exported as `MAGANGHUB_DEFAULT_URLS` and can be overridden per client via `MagangHubClientConfig`:

| Key           | Default URL                                         | Purpose                                     | Contract field                             |
| ------------- | --------------------------------------------------- | ------------------------------------------- | ------------------------------------------ |
| `monevApi`    | `https://monev-api.maganghub.kemnaker.go.id/api/v1` | Monev REST API and OAuth init/callback      | `MagangHubClientConfig.monevApiBaseUrl`    |
| `kemnakerSso` | `https://account.kemnaker.go.id`                    | Kemnaker SSO login and OAuth authorize      | `MagangHubClientConfig.kemnakerSsoBaseUrl` |
| `webOrigin`   | `https://monev.maganghub.kemnaker.go.id`            | Browser `Origin` and `Referer` header value | `MagangHubClientConfig.webOrigin`          |

## Required Headers

### Monev API requests

- `Accept: application/json`
- `Content-Type: application/json` (for `POST` and `PUT` requests)
- `Origin: https://monev.maganghub.kemnaker.go.id` (from `webOrigin`)
- `Referer: https://monev.maganghub.kemnaker.go.id/`
- `Authorization: Bearer <accessToken>` (required for all 8 Monev endpoints)

### Kemnaker SSO requests

- Maintain a per-login cookie jar across all 5 steps (no shared global cookie state).
- Send `Origin` / `Referer` matching `kemnakerSsoBaseUrl` when submitting the login form (`POST /auth/login`).
- Include the extracted CSRF token (`_token` or `csrf-token` meta tag) in the `POST /auth/login` form body.

## 5-Step Kemnaker SSO Authentication Flow

`MagangHubClient.login(credentials)` orchestrates the 5-step OAuth2 authorization-code flow and returns a `MagangHubSession` (`{ accessToken, expiresAt }`). Failures throw `MagangHubSsoError` tagged with `step`:

| Step | Catalog ID    | Method & Path              | Service        | Failure `step` tag(s) |
| ---- | ------------- | -------------------------- | -------------- | --------------------- |
| 1    | `ssoInit`     | `GET /auth/login`          | `monev-api`    | `init`                |
| 2    | `ssoPage`     | `GET /login`               | `kemnaker-sso` | `sso_page`, `csrf`    |
| 3    | `ssoLogin`    | `POST /auth/login`         | `kemnaker-sso` | `credentials`         |
| 4    | `ssoRedirect` | `GET /oauth/authorize`     | `kemnaker-sso` | `redirect`            |
| 5    | `ssoCallback` | `GET /auth/login/callback` | `monev-api`    | `callback`            |

1. **Initiate SSO (`ssoInit`)**: Call `GET /auth/login` on Monev API (without following redirects automatically if inspecting `Location`) to obtain the Kemnaker SSO authorization URL.
2. **Fetch SSO page & CSRF (`ssoPage`)**: `GET` the SSO login page on `account.kemnaker.go.id`, persist session cookies, and parse the CSRF token from the HTML form/meta tag (`csrf` step error if missing).
3. **Submit credentials (`ssoLogin`)**: `POST /auth/login` on `account.kemnaker.go.id` with `{ email, password, _token }` and session cookies (`credentials` step error on invalid credentials or non-redirect rejection).
4. **Capture OAuth code (`ssoRedirect`)**: Follow the `GET` redirect URI on `account.kemnaker.go.id` to obtain the OAuth `code` and `state` query parameters (`redirect` step error if `code` is absent).
5. **Exchange callback (`ssoCallback`)**: Call `GET /auth/login/callback?code=...&state=...` on Monev API to exchange the authorization code for the bearer `accessToken` (`callback` step error on failure).

## Monev API Endpoints (8 Endpoints)

All 8 Monev endpoints require `Authorization: Bearer <accessToken>` and return `MagangHubUnauthorizedError` on HTTP `401` or `403`, `MagangHubTimeoutError` on timeout, and `MagangHubApiError` on other HTTP/network errors.

### 1. `getProfile` — `GET /users/me`

- **Params**: None.
- **Response DTO**: `MagangHubProfile`
  - `id: string`
  - `name: string`
  - `email: string | null`
  - `nim?: string | null`
  - `nik?: string | null`
  - `photoUrl: string | null`
  - `programName?: string | null`
  - `companyName?: string | null`
  - `mentorName?: string | null`
  - `raw: Record<string, unknown>` (preserves the full upstream payload for unmapped fields)

### 2. `listDailyLogs` — `GET /daily-logs`

- **Query params**: `MagangHubListQuery` (`page?: number`, `limit?: number`).
- **Response DTO**: `MagangHubPaginatedResult<MagangHubDailyLog>`
  - `MagangHubDailyLog`: `{ id, date, activity, status?, attendanceId?, createdAt?, updatedAt? }`
  - `meta`: `{ page, limit, total, totalPages }`
- **Pagination helper**: `MagangHubClient.findDailyLogByDate(accessToken, date)` pages through `listDailyLogs` until a matching `date` (`YYYY-MM-DD`) is found or pages are exhausted.

### 3. `listAttendances` — `GET /attendances`

- **Query params**: `MagangHubListQuery` (`page?: number`, `limit?: number`).
- **Response DTO**: `MagangHubPaginatedResult<MagangHubAttendance>`
  - `MagangHubAttendance`: `{ id, date, status, checkInTime?, checkOutTime?, notes?, dailyLog? }`
  - `status`: `'PRESENT' | 'PERMIT' | 'SICK' | 'ABSENT'`

### 4. `submitAttendanceWithDailyLog` — `POST /attendances/with-daily-log`

- **Payload**: `SubmitAttendanceWithDailyLogInput` (`{ date, status, activity, notes? }`)
- **Response DTO**: `MagangHubAttendance`

### 5. `updateAttendanceWithDailyLog` — `PUT /attendances/{id}/with-daily-log`

- **Path param**: `id` (attendance ID)
- **Payload**: `UpdateAttendanceWithDailyLogInput` (`{ id, status, activity, notes? }`)
- **Response DTO**: `MagangHubAttendance`

### 6. `updateAttendance` — `PUT /attendances/{id}`

- **Path param**: `id` (attendance ID)
- **Payload**: `UpdateAttendanceInput` (`{ id, status, notes? }`, where `status` is `Exclude<MagangHubAttendanceStatus, 'PRESENT'>`, i.e., `'PERMIT' | 'SICK' | 'ABSENT'`)
- **Response DTO**: `MagangHubAttendance`

### 7. `getSystemTime` — `GET /system/time`

- **Params**: None.
- **Response DTO**: `MagangHubSystemTime` (`{ serverTime, timezone, date }`)

### 8. `listHolidays` — `GET /holidays`

- **Query params**: `MagangHubListQuery` (`page?: number`, `limit?: number`).
- **Response DTO**: `MagangHubPaginatedResult<MagangHubHoliday>`
  - `MagangHubHoliday`: `{ id, date, name, type, isNational }`
- **Pagination helper**: `MagangHubClient.listAllHolidays(accessToken)` fetches all pages and returns `MagangHubHoliday[]`.

## Known Upstream Quirks

1. **`/daily-logs` ignores `?date=`**: Passing `?date=YYYY-MM-DD` to `GET /daily-logs` is ignored by the upstream API, which still returns all logs in paginated order. Use `findDailyLogByDate(accessToken, date)` to scan pages client-side and match `log.date === date`.
2. **`/users/me` fallback keys and relative `photoUrl`**: Upstream profile payloads vary across participant records (e.g. nested `user` / `participant` wrappers or snake_case fallback keys for `name`, `email`, `nim`, `nik`, `company`, `mentor`). `photoUrl` may also be returned as a relative path rather than an absolute URL, so normalizers resolve relative paths against `monevApiBaseUrl` / origin and preserve the original payload in `MagangHubProfile.raw`.
3. **`/holidays` `NATIONAL` filtering**: Upstream holiday entries carry a `type` field (e.g. `'NATIONAL'`). Normalization sets `isNational: boolean` (`type.toUpperCase() === 'NATIONAL'`) so callers do not repeat string comparisons.
4. **`PRESENT` vs non-`PRESENT` update payloads**: Updating a `PRESENT` attendance record requires `PUT /attendances/{id}/with-daily-log` (`updateAttendanceWithDailyLog`) with an `activity` string. Updating a non-`PRESENT` record (`PERMIT`, `SICK`, `ABSENT`) uses `PUT /attendances/{id}` (`updateAttendance`) without a daily log payload.

## Contract Mapping (`@repo/contracts`)

| Concept                   | Export in `@repo/contracts`                                                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Default base URLs         | `MAGANGHUB_DEFAULT_URLS`                                                                                                               |
| 13-endpoint catalog       | `MAGANGHUB_ENDPOINTS`, `MagangHubEndpointId`, `MagangHubEndpointDefinition`                                                            |
| Client config & interface | `MagangHubClientConfig`, `MagangHubClient`                                                                                             |
| Auth & session DTOs       | `MagangHubCredentials`, `MagangHubSession`                                                                                             |
| Domain DTOs               | `MagangHubProfile`, `MagangHubDailyLog`, `MagangHubAttendance`, `MagangHubAttendanceStatus`, `MagangHubSystemTime`, `MagangHubHoliday` |
| Mutation inputs           | `SubmitAttendanceWithDailyLogInput`, `UpdateAttendanceWithDailyLogInput`, `UpdateAttendanceInput`                                      |
| Pagination types          | `MagangHubListQuery`, `MagangHubPaginationMeta`, `MagangHubPaginatedResult<T>`                                                         |
| Error hierarchy           | `MagangHubApiError`, `MagangHubUnauthorizedError`, `MagangHubSsoError`, `MagangHubTimeoutError`, `MagangHubSsoStep`                    |
