# AGENTS.md

Repository-specific context for OpenHands and other agents.

Start with [docs/project-documentation.md](docs/project-documentation.md) for the system overview, API routes, local workflow, CI/CD, and Azure architecture. The standalone infrastructure graphic is [docs/diagrams/azure-infrastructure.svg](docs/diagrams/azure-infrastructure.svg).

## Project layout

- `apps/mobile` — Expo/React Native app.
- `apps/api` — Express/TypeScript API migrated from `MIBuczek/bookmarly-service`.
- `libs/shared/types` — runtime-agnostic API and domain contracts used by both apps.
- `libs/shared/utils` — shared utilities.

The API source of truth is `apps/api`; do not make changes in the archived legacy backend repository.

## Commands

```bash
npm run api:test
npm run api:test:coverage
npm run verify
npm run test:coverage
```

The API coverage gate is 95% statements, 90% branches, 95% functions, and 95% lines. The mobile/library gate is separate and uses `coverage.config.json`.

## API validation

Write routes use the Zod schemas in `apps/api/src/utils/validation.ts` through `apps/api/src/middleware/validate.ts`. Unknown keys are stripped, server-owned fields such as `id`, `userPhone`, `createdAt`, `updatedAt`, and `tokenVersion` are rejected, and failures return `{ error: 'ValidationError', message: 'Invalid request payload', details }`. Link updates are also validated in `link.model.ts`. Keep Swagger request schemas aligned with these runtime schemas.

## Deployment

Production deployment is manual through `.github/workflows/api-deploy.yml`. See [docs/production-cutover.md](docs/production-cutover.md) for deployment, smoke checks, rollback, and legacy repository archival. Azure infrastructure can be provisioned with either Bicep or Azure CLI; see [infra/azure/README.md](infra/azure/README.md).

Never commit or print `.env` files, Azure credentials, Twilio credentials, JWTs, or other secrets. Use the existing GitHub secrets and `.env.example` templates.
