import assert from 'node:assert/strict';
import test from 'node:test';
import { darkColors, lightColors, touchTargets, typography } from './index';

test('design-tokens provide matching keys for light and dark wellness palettes', () => {
  const lightKeys = Object.keys(lightColors).sort();
  const darkKeys = Object.keys(darkColors).sort();
  assert.deepEqual(lightKeys, darkKeys);
  assert.equal(lightColors.brandPrimary, '#174D3B');
  assert.equal(lightColors.bgCanvas, '#F8F7F1');
  assert.equal(lightColors.accentTerracotta, '#D88B69');
});

test('design-tokens enforce accessible typography floor and touch targets', () => {
  assert.ok(typography.scale.caption.sizePx >= 12);
  assert.ok(touchTargets.webMinPx >= 44);
  assert.ok(touchTargets.iosMinPt >= 44);
  assert.ok(touchTargets.androidMinDp >= 48);
});
