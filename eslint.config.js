import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['dist', 'node_modules', '.shots'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ['tools/**/*.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly', URL: 'readonly', setTimeout: 'readonly', window: 'readonly', document: 'readonly', performance: 'readonly', requestAnimationFrame: 'readonly', localStorage: 'readonly', navigator: 'readonly' } },
  },
  {
    // La simulación debe ser determinista: nada de azar, reloj ni trigonometría del motor.
    files: ['src/sim/**/*.ts'],
    rules: {
      'no-restricted-properties': ['error',
        ...['random', 'sin', 'cos', 'tan', 'atan', 'atan2', 'exp', 'log', 'pow', 'hypot'].map((property) => ({ object: 'Math', property, message: 'Usa src/sim/math.ts' })),
        { object: 'Date', property: 'now', message: 'La simulación no usa reloj' },
        { object: 'performance', property: 'now', message: 'La simulación no usa reloj' }],
      'no-restricted-globals': ['error', 'window', 'document', 'performance', 'localStorage'],
    },
  },
);
