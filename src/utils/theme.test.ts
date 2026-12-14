import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveInitialTheme, toggleThemeMode } from './theme';

test('resolveInitialTheme honors explicit stored dark or light preference over system setting', () => {
  assert.equal(resolveInitialTheme('dark', false), 'dark');
  assert.equal(resolveInitialTheme('light', true), 'light');
  assert.equal(resolveInitialTheme('"dark"', false), 'dark');
  assert.equal(resolveInitialTheme('"light"', true), 'light');
});

test('resolveInitialTheme falls back to system preference when storage is empty or invalid', () => {
  assert.equal(resolveInitialTheme(null, true), 'dark');
  assert.equal(resolveInitialTheme(null, false), 'light');
  assert.equal(resolveInitialTheme('', true), 'dark');
  assert.equal(resolveInitialTheme('sepia', false), 'light');
  assert.equal(resolveInitialTheme('unknown', true), 'dark');
});

test('toggleThemeMode flips cleanly between light and dark', () => {
  assert.equal(toggleThemeMode('light'), 'dark');
  assert.equal(toggleThemeMode('dark'), 'light');
});
