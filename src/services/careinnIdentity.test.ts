import { test } from 'node:test';
import assert from 'node:assert/strict';
import { screensWithoutCareInn, withoutCareInn } from './careinnIdentity.ts';

const careinn = { hospitalName: 'CareInn', hospitalNameAr: 'كيرإن', hospitalShortName: 'CareInn', logo: 'data:x', logoName: 'CareInn Logo-01.png', primaryColor: '#16274D', secondaryColor: '#4EBEE3', termsUrl: 'https://a.test' };

test("CareInn's identity saved on another site is ignored, the rest stays", () => {
  assert.deepEqual(withoutCareInn('dsfh', careinn), { termsUrl: 'https://a.test' });
});
test('CareInn keeps its own', () => {
  assert.deepEqual(withoutCareInn('org-demo', careinn), careinn);
});
test("a site's own name, logo and colours stay", () => {
  const own = { hospitalName: 'BITS Arabia', logo: 'https://a.test/l.png', logoName: 'bits.png', primaryColor: '#16274D', secondaryColor: '#646667' };
  assert.deepEqual(withoutCareInn('bits-arabia', own), own);
});
test('the same for what the screens receive', () => {
  assert.deepEqual(screensWithoutCareInn('bits-arabia', { name: 'CareInn', name_ar: 'كيرإن', logo: 'https://a.test/l.png' }), { logo: 'https://a.test/l.png' });
  assert.equal(screensWithoutCareInn('bits-arabia', undefined), undefined);
});
