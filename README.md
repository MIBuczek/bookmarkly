# Bookmarkly

Bookmarkly is an Expo/React Native bookmark manager organized as an Nx monorepo. The app lives in `apps/mobile`; shared code lives in `libs/`.

## Stack

- Expo SDK 54, React Native 0.81, React 19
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
| `libs/shared/types`   | Domain types shared across features.                                                                                                            |
| `libs/shared/utils`   | Pure helpers, constants, and theme tokens.                                                                                                      |
| `libs/data-access`    | API services, Redux slices/store, and persistence.                                                                                              |
| `libs/ui`             | Presentational components and primitives.                                                                                                       |
| `libs/features/auth`  | Sign-in, sign-up, verification, auth providers, and the auth guard.                                                                             |
| `libs/features/links` | Dashboard/details screens, link forms, and link hooks.                                                                                          |
| `docs`                | Migration notes and the Phase 0 baseline.                                                                                                       |

## Getting started

Node 20 is pinned in `.nvmrc` and `package.json#engines`.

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
npx nx run mobile:web
```

iOS requires macOS and Xcode. Android requires the Android SDK and an emulator or device. The root aliases `npm run ios`, `npm run android`, and `npm run web` call the same targets.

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

| Command                 | Description                                    |
| ----------------------- | ---------------------------------------------- |
| `npm start`             | Start the Expo dev server (`mobile:start`).    |
| `npm run ios`           | Run the iOS app (`mobile:ios`; macOS only).    |
| `npm run android`       | Run the Android app (`mobile:android`).        |
| `npm run web`           | Start the web target (`mobile:web`).           |
| `npm test`              | Run tests for every project.                   |
| `npm run test:mobile`   | Run the app test suite only.                   |
| `npm run test:watch`    | Run app tests in watch mode.                   |
| `npm run test:affected` | Run tests for affected projects.               |
| `npm run lint`          | Lint every project.                            |
| `npm run typecheck`     | Typecheck every project.                       |
| `npm run verify`        | Affected lint, test, and typecheck (pre-push). |
| `npm run graph`         | Open the Nx project graph.                     |
| `npm run format`        | Format with Prettier.                          |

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
| `types`       | `type:util`, `scope:mobile`        |
| `utils`       | `type:util`, `scope:mobile`        |

Allowed dependency directions:

| Source tag         | May depend on                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------- |
| `type:app`         | `type:feature`, `type:data-access`, `type:ui`, `type:util`                                  |
| `type:feature`     | `type:data-access`, `type:ui`, `type:util`                                                  |
| `type:data-access` | `type:util`                                                                                 |
| `type:ui`          | `type:data-access`, `type:util` (the `type:data-access` exception is only for `ThemedText`) |
| `type:util`        | `type:util`                                                                                 |

`scope:mobile` is currently used by every project. Future apps can add their own scope tags and restrict dependencies further. If a new dependency direction is genuinely needed, update `depConstraints` in `eslint.config.js` and explain why in the PR.

## Testing

Each project has a Jest `test` target. The app uses `jest-expo` and React Native Testing Library; libraries use `ts-jest`.

```bash
npx nx test <project>
npm test
```

- Put library tests next to the source as `*.spec.ts` or `*.spec.tsx`.
- Put app-level flow tests under `apps/mobile/__tests__`.
- Reuse `createTestStore` and `renderWithStore` from `apps/mobile/__tests__/test-utils.tsx`.
- The suite currently has 69 tests across 7 projects.

## CI

`azure-pipelines-ios.yaml` is a Linux quality gate, not an iOS build. It uses Node 20, runs `npm ci`, restores the npm and `.nx/cache` caches, checks out full history, and runs:

```bash
npx nx affected -t lint test typecheck --base=$(NX_BASE) --parallel=3
```

Pull requests compare against `origin/main`; main builds compare against `HEAD~1`. `NX_DAEMON=false` and `NX_BRANCH=main` are set in CI. Nx Cloud is optional and is not configured; the local Nx cache is used. A real iOS build needs a separate macOS pipeline with signing.

See `docs/nx-migration-baseline.md` for the Phase 0 baseline and the local CI timing comparison.

## Migration

The Nx migration is tracked in [#10](https://github.com/MIBuczek/bookmarkly/issues/10). See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch, test, and PR workflow.
