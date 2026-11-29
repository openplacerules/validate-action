'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { checkText } = require('../dist/check.js');
const fx = (p) => fs.readFileSync(path.join(__dirname, 'fixtures', p), 'utf8');
const dir = (d) => fs.readdirSync(path.join(__dirname, 'fixtures', d)).map((f) => `${d}/${f}`);

test('valid fixtures pass', () => {
  for (const f of dir('valid')) assert.equal(checkText(fx(f)).valid, true, f);
});
test('clean fixture has no warnings', () => {
  assert.deepEqual(checkText(fx('valid/clean.json')).warnings, []);
});
test('invalid fixtures fail', () => {
  for (const f of dir('invalid')) assert.equal(checkText(fx(f)).valid, false, f);
});
test('errors carry the right lines', () => {
  const r = checkText(fx('invalid/bad-values.json'));
  const find = (s) => r.errors.find((e) => e.message.startsWith(s));
  assert.equal(find('$.spec').line, 2);
  assert.equal(find('$.place.geometry.center').line, 5);
  assert.equal(find('$.place: unknown property "colour"').line, 6);
  assert.equal(find('$.rules.camera_glasses').line, 9);
  assert.equal(find('$.zones[0].rules.recording').line, 13);
  assert.equal(find('$.contact.email').line, 15);
  assert.equal(find('$: missing required "updated"').line, 1);
  assert.ok(r.errors.length >= 9, `got ${r.errors.length}`);
});
test('syntax errors point at the line', () => {
  const r = checkText(fx('invalid/broken-syntax.json'));
  assert.equal(r.parsed, false);
  assert.equal(r.errors.length, 1);
  assert.equal(r.errors[0].line, 5);
});
test('warnings are advisory', () => {
  const r = checkText(fx('warn/expired.json'));
  assert.equal(r.valid, true);
  const msgs = r.warnings.map((w) => w.message).join('\n');
  for (const s of ['$.expires', 'no "source"', 'no "contact"', 'no "geometry"', 'Mars/Olympus', 'http://']) assert.ok(msgs.includes(s), s);
});
test('vendored schema and validator agree on required fields', () => {
  const schema = require('../vendor/place-rules.schema.json');
  assert.deepEqual(schema.required.sort(), ['place', 'rules', 'spec', 'updated']);
  const r = checkText('{}');
  for (const k of schema.required) assert.ok(r.errors.some((e) => e.message.includes(`"${k}"`)), k);
});
test('version file names the source commit', () => {
  const v = require('../vendor/VERSION.json');
  assert.match(v.source_commit, /^[0-9a-f]{40}$/);
  assert.equal(v.spec, 'place-rules/0.1');
});
test('v1.1.0: the optional "openplacerules" verification proof is accepted, and checked', () => {
  for (const f of ['valid/with-openplacerules-proof.json', 'valid/with-openplacerules-proofs.json']) {
    const r = checkText(fx(f));
    assert.equal(r.valid, true, f);
    assert.deepEqual(r.warnings, [], f + ' adds no warnings');
  }
  const bad = checkText(fx('invalid/bad-openplacerules-proof.json'));
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.some((e) => e.message.startsWith('$.openplacerules.id')));
  assert.ok(bad.errors.some((e) => e.message.startsWith('$.openplacerules.token')));
  const schema = require('../vendor/place-rules.schema.json');
  assert.ok(schema.properties.openplacerules, 'vendored schema has the property');
  // the original spec examples are unchanged and still pass
  for (const f of ['valid/clean.json', 'valid/simple-cafe.json', 'valid/museum-with-zones.json', 'valid/park-polygon.json']) assert.equal(checkText(fx(f)).valid, true, f);
});
