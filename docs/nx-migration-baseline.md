# Nx migration — Phase 0 baseline

Tracking issue: [#10](https://github.com/MIBuczek/bookmarkly/issues/10)

> Paths in this document describe the pre-Phase-2 layout (app at the repository root). Since Phase 2 they live under `apps/mobile/`.

This document records the starting point for the Nx monorepo migration. It is intentionally short and should be updated if the baseline changes before Phase 1 starts.

## Environment

| Item | Value |
| --- | --- |
| Package manager | npm workspaces (keep the existing `package-lock.json`) |
| Node (pinned) | 20 (`.nvmrc`, `package.json#engines`) |
| Node used for this run | 24.22.3 |
| npm used for this run | 12.2.2 |
| Dependency install | `npm ci` — 1343 packages in ~14s |

Node is pinned to 20 because `azure-pipelines-ios.yaml` installs `20.x`. The local run used Node 24, so CI should be re-run on Node 20 to confirm parity.

## Baseline gates

All commands are run from the repository root.

| Gate | Command | Result |
| --- | --- | --- |
| Install | `npm ci` | Pass |
| Typecheck | `npx tsc --noEmit` | Pass (after the fixes below) |
| Lint | `npm run lint` | Pass — 0 errors, 18 warnings |
| Tests | `npm test -- --ci --maxWorkers=2` | Pass — 4 tests in 1 suite |

### Pre-existing failures fixed in Phase 0

1. **Typecheck failed on a dependency source file.** `components/ToastMessage.tsx` deep-imported `react-native-toast-notifications/src/toast`, which pulls the package's `.tsx` source into the program. That source is incompatible with the React 19 types (`JSX` namespace, `useRef`, `Animated` transforms).
   - Changed the import to `import type { ToastProps } ...` so it is erased at runtime.
   - Added `tsconfig.json` path mappings to the package's published declarations (`lib/typescript/*`).
   - Added an explicit `exclude` for `node_modules`, `android`, `ios`, `dist`, and `.expo`.
2. **Jest failed with "No tests found".** The `test` script ran Jest in watch mode, and there were no test files.
   - `test` now runs `jest`; `test:watch` keeps `jest --watchAll`.
   - Added `utils/helper.test.ts` as a smoke test for `formatDate` and `safeJsonParse`.

### CI baseline

`azure-pipelines-ios.yaml` runs Node 20, `npm ci`, typecheck, lint, and Jest. It does not build iOS; iOS builds need a macOS agent and signing.

The Azure Pipelines duration was not accessible from this environment. The Phase 6 local comparison below uses Node 24/npm 12 with `npm ci` already complete. Cold rows clear `.nx/cache` and the Jest cache. The old-pipeline row re-runs the pre-Phase-6 commands on the current code because the original Azure duration was never captured.

| Path | Scope | Cold | Warm cache |
| --- | --- | --- | --- |
| Old pipeline gates | mobile only | 35.5s | 4.9s |
| New affected, mobile change | mobile only | 37.8s | 1.4s |
| New affected, UI change | ui + auth + links + mobile | 53.4s | 2.3s |
| New affected, main (`HEAD~1`) | all 7 projects | 62.9s | 1.5s |

`npm ci` is about 14–18s in both paths and is not included above. The old pipeline covered only the mobile app; the new path covers all seven projects and 69 tests. A mobile-only change is comparable cold and about 3.5x faster with the Nx cache; a UI change fans out to its dependents. The `HEAD~1` row is a worst case because the Phase 5 merge touched every project; typical main merges affect fewer projects. Record the actual Azure duration on the first Phase 6 run; Node 20 may differ from the local Node 24.

## Import inventory

Scope: 96 `.ts`/`.tsx` files under `app/`, `components/`, `screens/`, `hooks/`, `providers/`, `services/`, `store/`, `utils/`, `types/`, `constants/`, and `mocks/` (test files excluded).

- 244 internal import statements.
- 274 external import statements.
- `@/` alias: **226 occurrences across 63 files**.
- `@assets/` alias: **7 occurrences across 7 files**.
- No unresolved internal imports.

### Cross-folder dependencies

| From | To | Count |
| --- | --- | --- |
| `screens` | `components` | 58 |
| `components` | `hooks` | 9 |
| `app` | `screens` | 8 |
| `components` | root (`i18n`, `assets`) | 7 |
| `screens` | `store` | 7 |
| `screens` | `utils` | 7 |
| `components` | `constants` | 6 |
| `components` | `store` | 6 |
| `components` | `types` | 5 |
| `app` | `components` | 4 |
| `screens` | `providers` | 4 |
| `screens` | root (`assets`) | 4 |
| `screens` | `services` | 4 |
| `services` | `types` | 4 |
| `app` | `hooks` | 3 |
| `components` | `services` | 3 |
| `components` | `utils` | 3 |
| `hooks` | `services` | 3 |
| `hooks` | `store` | 3 |
| `screens` | `constants` | 3 |
| `app` | `constants` | 2 |
| `app` | root | 2 |
| `hooks` | `utils` | 2 |
| `providers` | `utils` | 2 |
| `screens` | `hooks` | 2 |
| `screens` | `types` | 2 |
| `store` | `types` | 2 |
| `app` | `store` | 1 |
| `constants` | root (`assets`) | 1 |
| `hooks` | `components` | 1 |
| `hooks` | `constants` | 1 |
| `hooks` | `types` | 1 |
| `mocks` | `types` | 1 |
| `services` | `store` | 1 |

### Findings that affect the extraction plan

- **Folder cycle:** `components -> hooks -> components`. `hooks/useUpdateSettings.ts` imports `ThemeType` from `components/bottom-sheet/SettingsBottomSheet`. Move `ThemeType` (and other shared UI types) into `libs/shared/types` before extracting hooks.
- **`services -> store`:** `services/utils.ts` reads the auth token from the Redux store to build the axios interceptor. This is expected for now, but the interceptor should live in `libs/data-access` together with the store rather than in a generic service folder.
- **`components` depend on `store`, `services`, and `hooks` directly.** During Phase 4, split these into `libs/ui` (presentational), `libs/data-access`, and `libs/features/*` so the UI library does not import app state.
- **`@assets/*` is used in 7 files.** Keep the alias mapped in `tsconfig.base.json` and keep `assets/` in `apps/mobile/`, or move shared theme tokens into a library if they are reused by future apps.
- **Root imports** are mostly `i18n.ts`, `global.css`, and `assets/`. These should stay app-local in `apps/mobile`.

### Recommended extraction order

1. `libs/shared/types` — no dependencies; unblocks everything else.
2. `libs/shared/utils` — `utils/*` and `constants/*`; move `ThemeType` here or to `shared/types`.
3. `libs/data-access` — `services/*` and `store/*` together, because the axios interceptor depends on the store.
4. `libs/ui` — presentational components only; remove direct store/service imports.
5. `libs/features/auth` and `libs/features/links` — screens, forms, and feature hooks.

## Smoke-test checklist

Run on both iOS and Android before and after each migration phase.

- [ ] App opens to onboarding on a fresh install.
- [ ] Onboarding completes and reaches sign-in/sign-up.
- [ ] Sign-up with a phone number sends a verification code.
- [ ] Verification code signs the user in and lands on the dashboard.
- [ ] Sign-in with an existing phone number works.
- [ ] Session is restored after killing and reopening the app.
- [ ] Dashboard lists saved links.
- [ ] Read/unread filters work.
- [ ] Search by title and tag works.
- [ ] Add link: generate metadata, edit title/description/tags, save.
- [ ] Edit an existing link.
- [ ] Mark a link read/unread.
- [ ] Delete a link.
- [ ] Settings: avatar, language, appearance, notifications, storage.
- [ ] Logout clears the session and returns to sign-in.
- [ ] No new red screens or Metro resolution errors.

## Decisions

- Use **npm workspaces** and keep one lockfile at the root.
- Keep the Expo app at `apps/mobile`; do not introduce a second app in this migration.
- Extract libraries one per PR, in the order above, running `nx affected` after each move.
