import { FlatCompat } from '@eslint/eslintrc';
import nx from '@nx/eslint-plugin';
import globals from 'globals';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

export default [
  ...compat.extends('expo'),
  {
    files: ['**/*.{ts,tsx,js,jsx}'],
    plugins: {
      '@nx': nx,
    },
    rules: {
      // SDK 57 enables React Compiler diagnostics that flag existing patterns.
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/use-memo': 'warn',
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          // The app imports its own files through the `@/` alias.
          allowCircularSelfDependency: true,
          allow: [],
          depConstraints: [
            {
              sourceTag: 'type:app',
              onlyDependOnLibsWithTags: ['type:feature', 'type:data-access', 'type:ui', 'type:util'],
            },
            {
              sourceTag: 'type:feature',
              onlyDependOnLibsWithTags: ['type:data-access', 'type:ui', 'type:util'],
            },
            {
              sourceTag: 'type:data-access',
              onlyDependOnLibsWithTags: ['type:util'],
            },
            {
              // ThemedText reads the persisted font-size setting.
              sourceTag: 'type:ui',
              onlyDependOnLibsWithTags: ['type:data-access', 'type:util'],
            },
            {
              sourceTag: 'type:util',
              onlyDependOnLibsWithTags: ['type:util'],
            },
          ],
        },
      ],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    settings: {
      'import/resolver': {
        typescript: {
          project: ['apps/mobile/tsconfig.json', 'apps/api/tsconfig.json', 'libs/**/tsconfig.json'],
        },
      },
    },
  },
  {
    files: ['apps/api/**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],
    },
  },
  {
    files: ['tools/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    files: ['**/jest.setup.js'],
    languageOptions: {
      globals: {
        jest: 'readonly',
        afterAll: 'readonly',
      },
    },
  },
  {
    ignores: [
      '**/.expo/*',
      '**/node_modules/*',
      '**/babel.config.js',
      '**/metro.config.js',
      '**/jest.config.js',
      '**/tailwind.config.js',
      '**/dist/*',
    ],
  },
];
