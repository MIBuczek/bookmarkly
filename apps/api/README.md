# Bookmarkly API

Express/TypeScript backend for Bookmarkly, imported from `MIBuczek/bookmarly-service`.

## Local setup

Copy `.env.example` to `.env` and fill in the Cosmos DB and Twilio credentials. From the repository root:

```bash
npm install
npm run api:dev
```

The API listens on `http://localhost:3000` by default; routes are mounted under `/api` and Swagger is available at `/api-docs`.

## Tests

```bash
npm run api:test
```

Jest injects dummy Cosmos, JWT, and Twilio values, so no local `.env` is required for tests.

Use `npm run api:build`, `npm run api:lint`, and `npm run api:typecheck` for the other Nx targets. Docker/deployment integration is tracked in #44.
