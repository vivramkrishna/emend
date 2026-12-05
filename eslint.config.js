// Lint config. Two import boundaries are enforced here and again in test/boundary/imports.test.ts:
//  - src/engine is pure TypeScript (no @forge/* imports);
//  - src/agent can never reach the page-write path (invariant I-6, decision D-10).
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules/**', 'bench/results/**', '.forge/**', 'dist/**', 'coverage/**'] },
  ...tseslint.configs.recommended,
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] } },
  {
    files: ['src/engine/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [{ group: ['@forge/*'], message: 'src/engine is pure: no @forge/* imports.' }] }],
    },
  },
  {
    files: ['src/agent/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          group: ['**/confluence/write', '**/service/review', '**/service/capability', '**/resolvers/*'],
          message: 'Agents can only propose: no import path to the page-write code (I-6).',
        }],
      }],
    },
  },
);
