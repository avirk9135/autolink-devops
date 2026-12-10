import js from '@eslint/js';
import globals from 'globals';

export default [
  js.configs.recommended,
  {
    files: ['app/**/*.js'],
    languageOptions: { sourceType: 'script', globals: globals.browser },
    rules: {
      // Top-level functions are called from inline HTML handlers.
      'no-unused-vars': ['error', { vars: 'local' }],
      eqeqeq: 'error',
      'prefer-const': 'warn',
    },
  },
  {
    files: ['scripts/**/*.js'],
    languageOptions: { globals: globals.node },
  },
];
