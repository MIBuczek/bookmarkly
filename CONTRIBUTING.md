# Contributing to Bookmarkly

Bookmarkly uses an Nx monorepo. The Expo app is `apps/mobile`; shared code is in `libs/`. Read [README.md](README.md) for the repository layout, folder conventions, and boundary rules before making changes.

The Nx workflow replaced the old root-level app commands in [#10](https://github.com/MIBuczek/bookmarkly/issues/10). Root npm scripts are thin wrappers; use `npx nx ...` for project-specific work.

## Setup

- Node 20 (`nvm use`)
- `npm ci`

## Branch and pull request workflow

1. Create a focused branch, for example `git checkout -b feat/link-search`.
2. Put the change in the right project:
   - app-only code in `apps/mobile`
   - shared types/helpers in `libs/shared`
   - API/store/persistence in `libs/data-access`
   - presentational components in `libs/ui`
   - feature screens/forms/hooks in `libs/features/<feature>`
3. Add or update tests.
4. Run the affected gate:

   ```bash
   npm run verify
   # or
   npx nx affected -t lint test typecheck
   ```

5. Commit and push. The pre-push hook runs the same gate.
6. Open a pull request against `main` and link the related issue. Keep one feature or migration phase per PR.

## Useful commands

```bash
npx nx graph
npx nx show projects
npx nx run mobile:start
npx nx run mobile:ios
npx nx run mobile:android
npx nx test <project>
npx nx run-many -t test
npx nx affected -t lint test typecheck
npx nx run mobile:export --platform=ios
```

Use `nx affected` for pull requests. It runs only changed projects and their dependents.

## Code boundaries

- Import through the public barrels:
  - `@bookmarkly/shared/types`
  - `@bookmarkly/shared/utils`
  - `@bookmarkly/data-access`
  - `@bookmarkly/ui`
  - `@bookmarkly/features/auth`
  - `@bookmarkly/features/links`
- Do not deep-import another project's `src` files.
- The `@/` and `@assets/` aliases are app-local; use them only inside `apps/mobile`.
- Keep `libs/ui` presentational. The `ThemedText` font-size read is the only current `type:ui` → `type:data-access` exception.
- `@nx/enforce-module-boundaries` is an ESLint `error`. Run `npx nx lint <project>` after changing imports.
- If a new dependency direction is genuinely required, update `depConstraints` in `eslint.config.js` and explain why in the PR.

## Testing

- Library tests live next to the source as `*.spec.ts` or `*.spec.tsx`.
- App flow tests live under `apps/mobile/__tests__`.
- Reuse `createTestStore` and `renderWithStore` from `apps/mobile/__tests__/test-utils.tsx`.
- Run `npx nx test <project>` for one project or `npm test` for all projects.
- For native changes, run the app on iOS and Android and walk the smoke checklist in `docs/nx-migration-baseline.md`.

## CI

`azure-pipelines-ios.yaml` is a Linux quality gate. It runs Node 20, `npm ci`, restores the npm and `.nx/cache` caches, and runs the affected lint/test/typecheck command. Pull requests compare against `origin/main`; main builds compare against `HEAD~1`. The pipeline does not build iOS; native iOS builds need a macOS pipeline with signing.

## Questions

Comment on [#10](https://github.com/MIBuczek/bookmarkly/issues/10).
