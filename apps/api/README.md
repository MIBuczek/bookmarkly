# Bookmarkly API

Express/TypeScript backend for Bookmarkly, imported from `MIBuczek/bookmarly-service`.

## Local setup

Copy `.env.example` to `.env` and fill in the Cosmos DB and Twilio credentials. From the repository root:

```bash
npm install
npm run api:dev
```

The API listens on `http://localhost:3000` by default; routes are mounted under `/api` and Swagger is available at `/api-docs`.

## API contracts

Request and response contracts live in `libs/shared/types` and are imported by both the API and mobile app. The shared barrel exports user, settings, link, OTP, auth payload, and auth response types.

`UserSettings.notification` is the Expo permission status string (`granted`, `denied`, or `undetermined`), not a boolean. The API model and Swagger schema use the same value, so the mobile sign-up payload round-trips without conversion.

`TCreateLink` contains the client-supplied link fields. `userPhone`, `id`, and `createdAt` are server-owned and are not part of the create payload.

## Tests

```bash
npm run api:test
```

Jest injects dummy Cosmos, JWT, and Twilio values, so no local `.env` is required for tests.

Use `npm run api:build`, `npm run api:lint`, and `npm run api:typecheck` for the other Nx targets. Docker/deployment integration is tracked in #44.
