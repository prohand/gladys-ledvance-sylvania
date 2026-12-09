import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, normalizeConfig } from '../src/config.js';

test('an empty config gets the defaults', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('the values typed in the form are cleaned up', () => {
  const config = normalizeConfig({
    access_id: '  abc ',
    access_secret: ' s3cret\n',
    region: 'weu',
    poll_frequency: '300',
  });
  assert.deepEqual(config, {
    access_id: 'abc',
    access_secret: 's3cret',
    region: 'weu',
    poll_frequency: 300,
  });
});

test('an unknown region and an out-of-range interval fall back to safe values', () => {
  assert.equal(normalizeConfig({ region: 'mars' }).region, 'eu');
  assert.equal(normalizeConfig({ poll_frequency: 5 }).poll_frequency, 30);
  assert.equal(normalizeConfig({ poll_frequency: 99999 }).poll_frequency, 3600);
  assert.equal(normalizeConfig({ poll_frequency: 'soon' }).poll_frequency, 120);
});
