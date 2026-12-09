import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_MIRED,
  MIN_MIRED,
  fromMired,
  fromPercent,
  fromScaled,
  hsvToRgbInt,
  parseValues,
  rgbIntToHsv,
  toMired,
  toPercent,
} from '../src/devices/convert.js';

test('percentages map onto the declared range', () => {
  const range = { min: 10, max: 1000 };
  assert.equal(toPercent(10, range), 1);
  assert.equal(toPercent(1000, range), 100);
  assert.equal(fromPercent(1, range), 10);
  assert.equal(fromPercent(100, range), 1000);
  assert.equal(fromPercent(150, range), 1000, 'clamped');
  for (const percent of [1, 25, 50, 77, 100]) {
    assert.equal(toPercent(fromPercent(percent, range), range), percent);
  }
  assert.equal(toPercent(140, { min: 25, max: 255 }), 51);
});

test('color temperatures convert to mireds, warm end high', () => {
  const range = { min: 0, max: 1000 };
  assert.equal(toMired(0, range), MAX_MIRED);
  assert.equal(toMired(1000, range), MIN_MIRED);
  assert.equal(fromMired(MAX_MIRED, range), 0);
  assert.equal(fromMired(MIN_MIRED, range), 1000);
  assert.equal(fromMired(1000, range), 0, 'beyond the warm end');
  assert.equal(toMired(fromMired(250, range), range), 250);
});

test('colors convert between HSV and the Gladys integer', () => {
  assert.equal(hsvToRgbInt(0, 1, 1), 0xff0000);
  assert.equal(hsvToRgbInt(120, 1, 1), 0x00ff00);
  assert.equal(hsvToRgbInt(240, 1, 1), 0x0000ff);
  assert.equal(hsvToRgbInt(0, 0, 1), 0xffffff);
  assert.deepEqual(rgbIntToHsv(0xff0000), { h: 0, s: 1, v: 1 });
  assert.deepEqual(rgbIntToHsv(0x0000ff), { h: 240, s: 1, v: 1 });
  const { h, s } = rgbIntToHsv(0xff8000);
  assert.equal(hsvToRgbInt(h, s, 1), 0xff8000);
});

test('scaled integers and specification values are decoded', () => {
  assert.equal(fromScaled(523, 1), 52.3);
  assert.equal(fromScaled(245), 245);
  assert.deepEqual(parseValues('{"min":1}'), { min: 1 });
  assert.deepEqual(parseValues({ min: 2 }), { min: 2 });
  assert.deepEqual(parseValues('not json'), {});
  assert.deepEqual(parseValues(undefined), {});
});
