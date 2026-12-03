'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { idOf, IDENTITY_SCRIPT } = require('../src/identity');
const { decodeContent } = require('../src/store');
const { SEND_SCRIPT } = require('../src/sender');

test('idOf normalizes primitive and common ID wrapper values', () => {
  assert.equal(idOf(123), '123');
  assert.equal(idOf(123n), '123');
  assert.equal(idOf({ str: 'abc' }), 'abc');
  assert.equal(idOf({ id: 42 }), '42');
  assert.equal(idOf(null), '');
});

test('identity script defines idOf in the page execution context', () => {
  assert.match(IDENTITY_SCRIPT, /const idOf\s*=\s*\(value\)/);
  assert.match(IDENTITY_SCRIPT, /Array\.from\(source\.entries\(\)\)/);
});

test('decodeContent safely handles an empty payload', () => {
  assert.deepEqual(decodeContent(new Uint8Array()), { text: '', kind: 'unknown' });
});

test('quoted send script preserves numeric message IDs as BigInt', () => {
  assert.match(SEND_SCRIPT('conversation', 'hello', '1064'), /BigInt\("1064"\)/);
});

test('plain send script does not add quote metadata', () => {
  assert.match(SEND_SCRIPT('conversation', 'hello', null), /undefined/);
});
