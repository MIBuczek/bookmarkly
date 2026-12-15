# Bookmarkly API

Express/TypeScript backend for Bookmarkly, imported from `MIBuczek/bookmarly-service`.

## Local setup

Copy `.env.example` to `.env` and fill in the Cosmos DB and Twilio credentials. From the repository root:

```bash
npm install
npm run dev -w @bookmarkly/api
```

The API listens on `http://localhost:3000` by default; routes are mounted under `/api` and Swagger is available at `/api-docs`.

## Tests

```bash
COSMOS_ENDPOINT='https://dummy.documents.azure.com:443/' \
COSMOS_KEY='dHVtbXkta2V5LWZvci10ZXN0aW5nLXB1cnBvc2VzLW9ubHk=' \
JWT_SECRET='test-secret' \
npm test -w @bookmarkly/api
```

Nx targets and Docker/deployment integration are tracked in #42 and #44.
