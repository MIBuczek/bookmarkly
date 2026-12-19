# Bookmarkly

Bookmarkly is an Expo/React Native bookmark manager organized as an Nx monorepo. The app lives in `apps/mobile`; shared code lives in `libs/`. Start with [docs/project-documentation.md](docs/project-documentation.md) for the full project guide and [docs/diagrams/azure-infrastructure.svg](docs/diagrams/azure-infrastructure.svg) for the Azure architecture graphic.

## Stack

- Expo SDK 57, React Native 0.86, React 19.2
- Expo Router
- Redux Toolkit and redux-persist
- NativeWind/Tailwind CSS
- TypeScript
- Nx 22
- Jest and React Native Testing Library

## Repository layout

| Path                  | Responsibility                                                                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/mobile`         | Expo app shell: routes in `app/`, app-local components/screens/hooks/providers, assets, locales, and app config (Babel, Metro, Tailwind, Jest). |
| `apps/api`            | Express/TypeScript API for auth, links, metadata, and user settings.                                                                            |
| `libs/shared/types`   | Domain types shared across features.                                                                                                            |
| `libs/shared/utils`   | Pure helpers, constants, and theme tokens.                                                                                                      |
| `libs/data-access`    | API services, Redux slices/store, and persistence.                                                                                              |
| `libs/ui`             | Presentational components and primitives.                                                                                                       |
| `libs/features/auth`  | Sign-in, sign-up, verification, auth providers, and the auth guard.                                                                             |
| `libs/features/links` | Dashboard/details screens, link forms, and link hooks.                                                                                          |
| `docs`                | Project documentation, Azure architecture, migration notes, and the Phase 0 baseline.                                                           |

## Getting started

Node 24 is pinned in `.nvmrc` and `package.json#engines`.

```bash
nvm use
npm ci
npm start
```

`npm start` is a thin wrapper around `nx run mobile:start`. The Nx target names are the canonical workflow:

```bash
npx nx run mobile:start
npx nx run mobile:ios
npx nx run mobile:android
```

iOS requires macOS and Xcode. Android requires the Android SDK and an emulator or device. The root aliases `npm run ios` and `npm run android` call the same targets. The app targets iOS and Android only; web support was removed in the SDK 57 upgrade.

## Nx workflow

```bash
npx nx graph                         # visualize projects and dependencies
npx nx show projects                 # list workspace projects
npx nx test mobile                   # test one project
npx nx run-many -t test              # test every project
npx nx affected -t lint test typecheck
npm run verify                       # alias for the affected gate
```

Use `nx affected` for pull requests: it runs only projects changed by the branch and their dependents. `npm run verify` is also the pre-push hook.

To produce a production bundle locally:

```bash
npx nx run mobile:export --platform=ios
```

## Root scripts

Root scripts are thin Nx wrappers. Prefer `npx nx ...` when you need a project-specific command.

| Command                     | Description                                                 |
| --------------------------- | ----------------------------------------------------------- |
| `npm start`                 | Start the Expo dev server (`mobile:start`).                 |
| `npm run ios`               | Run the iOS app (`mobile:ios`; macOS only).                 |
| `npm run android`           | Run the Android app (`mobile:android`).                     |
| `npm test`                  | Run tests for every project.                                |
| `npm run api:build`         | Build the API and generated Swagger spec.                   |
| `npm run api:test`          | Run the API test suite.                                     |
| `npm run api:test:coverage` | Run API tests with the separate coverage gate.              |
| `npm run test:watch`        | Run app tests in watch mode.                                |
| `npm run test:affected`     | Run tests for affected projects.                            |
| `npm run test:coverage`     | Merge mobile/library coverage and enforce the ratchet gate. |
| `npm run lint`              | Lint every project.                                         |
| `npm run typecheck`         | Typecheck every project.                                    |
| `npm run verify`            | Affected lint, test, and typecheck (pre-push).              |
| `npm run graph`             | Open the Nx project graph.                                  |
| `npm run format`            | Format with Prettier.                                       |

## Folder conventions

- Keep app-only code in `apps/mobile`: routes, app-local screens/components, assets, locales, and Expo config.
- Put shared domain types in `libs/shared/types` and pure helpers/constants/theme values in `libs/shared/utils`.
- Put API clients, Redux state, and persistence in `libs/data-access`.
- Keep `libs/ui` presentational. It should not own feature screens or API calls. The one exception is `ThemedText`, which reads the persisted font-size setting.
- Put feature screens, forms, and feature hooks in `libs/features/<feature>`.
- Import through the public barrels:
  - `@bookmarkly/shared/types`
  - `@bookmarkly/shared/utils`
  - `@bookmarkly/data-access`
  - `@bookmarkly/ui`
  - `@bookmarkly/features/auth`
  - `@bookmarkly/features/links`
- Do not deep-import another project's `src` files. The `@/` and `@assets/` aliases are app-local and should only be used inside `apps/mobile`.
- New shared code belongs in the narrowest library that can own it. New feature-specific code belongs in that feature library.

## Boundary tags

Every project declares tags in `project.json`. The ESLint rule `@nx/enforce-module-boundaries` is configured as an `error`.

| Project       | Tags                               |
| ------------- | ---------------------------------- |
| `mobile`      | `type:app`, `scope:mobile`         |
| `data-access` | `type:data-access`, `scope:mobile` |
| `ui`          | `type:ui`, `scope:mobile`          |
| `auth`        | `type:feature`, `scope:mobile`     |
| `links`       | `type:feature`, `scope:mobile`     |
| `types`       | `type:util`, `scope:shared`        |
| `utils`       | `type:util`, `scope:mobile`        |

Allowed dependency directions:

| Source tag         | May depend on                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------- |
| `type:app`         | `type:feature`, `type:data-access`, `type:ui`, `type:util`                                  |
| `type:feature`     | `type:data-access`, `type:ui`, `type:util`                                                  |
| `type:data-access` | `type:util`                                                                                 |
| `type:ui`          | `type:data-access`, `type:util` (the `type:data-access` exception is only for `ThemedText`) |
| `type:util`        | `type:util`                                                                                 |

`scope:mobile` is used by the mobile projects. `types` uses `scope:shared` because both the API and mobile app consume it. Future apps can add their own scope tags and restrict dependencies further. If a new dependency direction is genuinely needed, update `depConstraints` in `eslint.config.js` and explain why in the PR.

## Testing

Each project has a Jest `test` target. The app, `libs/ui`, `libs/features/auth`, and `libs/features/links` use `jest-expo` and React Native Testing Library; pure-logic library specs use `ts-jest`.

```bash
npx nx test <project>
npm test
```

- Put library tests next to the source as `*.spec.ts` or `*.spec.tsx`.
- Put component tests next to the component in `libs/ui`, `libs/features/auth`, and `libs/features/links`; those projects use `jest-expo` and React Native Testing Library. Put app-level flow tests under `apps/mobile/__tests__`. Pure-logic library specs stay focused on logic with `ts-jest`.
- Reuse `createTestStore`, `renderWithProviders`, and `renderWithStore` from `apps/mobile/__tests__/test-utils.tsx` for app tests, `createTestStore` / `renderWithProviders` from `libs/ui/test-utils.tsx` for UI tests, and the matching helpers in `libs/features/auth/test-utils.tsx` and `libs/features/links/test-utils.tsx` for auth and links tests. Pass a `wrapper` for router, theme, toast, or i18n providers, or mock those modules at the test boundary when a component only consumes hooks.
- Use the factories in `apps/mobile/__tests__/fixtures.ts` (`makeUser`, `makeLink`, `makeSettings`) instead of duplicating fixture objects.
- Run `npm run test:coverage` to collect mobile/library coverage, merge it, and enforce `coverage.config.json`. The gate is ratcheting: the current minimum starts at the measured baseline, while the program target is 95% statements/lines/functions and 90% branches.
- API coverage is separate: `npm run api:test:coverage` writes `apps/api/coverage` and enforces the API floor in `apps/api/jest.config.js`. The API gate is equivalent to the program target: 95% statements, 90% branches, 95% functions, and 95% lines. API coverage is not merged into `coverage.config.json`; the separate gate keeps the mobile/library report stable.
- Coverage excludes test files, mocks, barrels, type-only files, generated env declarations, and `.expo`. Add an exclusion only with a documented reason.
- The mobile/lib suite has 286 tests across 7 projects; `apps/api` adds 327 backend tests across 29 suites.

## CI

`azure-pipelines-ios.yaml` is a Linux quality gate, not an iOS build. It uses Node 24, runs `npm ci`, restores the npm and `.nx/cache` caches, checks out full history, and runs:

```bash
npx nx affected -t lint test typecheck --base=$(NX_BASE) --parallel=3
npx nx run api:build
npm run api:test:coverage
npm run test:coverage
```

Pull requests compare against `origin/main`; main builds compare against `HEAD~1`. `NX_DAEMON=false` and `NX_BRANCH=main` are set in CI. Nx Cloud is optional and is not configured; the local Nx cache is used. The API build preserves `apps/api/dist/swagger.json`. The API coverage step publishes `apps/api/coverage` and enforces the equivalent 95/90/95/95 API gate; the final mobile/library coverage step merges those reports and fails below the ratchet minimum in `coverage.config.json`. A real iOS build needs a separate macOS pipeline with signing.

See `docs/nx-migration-baseline.md` for the Phase 0 baseline and the local CI timing comparison.

`.github/workflows/api-ci.yml` validates the API and shared types on pull requests and main pushes that touch `apps/api`, `libs/shared/types`, or the workspace manifests. It publishes the API coverage report and Swagger spec as `api-coverage` and `api-swagger` artifacts. It also builds both Docker images to verify the migration, but it does not push images or deploy. Production deployment is a separate manual workflow, `.github/workflows/api-deploy.yml`; see [docs/production-cutover.md](docs/production-cutover.md) for the deployment, smoke-check, rollback, and archive procedure. [docs/azure-infrastructure-proposal.md](docs/azure-infrastructure-proposal.md) describes the target Azure shape, identity model, and phased hardening plan; [infra/azure/README.md](infra/azure/README.md) documents the Bicep and Azure CLI provisioning options.

## Migration

The Nx migration is tracked in [#10](https://github.com/MIBuczek/bookmarkly/issues/10). See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch, test, and PR workflow.
