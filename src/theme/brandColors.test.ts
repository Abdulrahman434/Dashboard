import test from 'node:test';
import assert from 'node:assert/strict';
import { brandCss } from './brandColors.ts';

test('a page colour becomes the site colour, with CareInn as the fallback', () => {
  assert.equal(brandCss('.bg-\\[\\#4EBEE3\\]{background-color:#4ebee3}'), '.bg-\\[\\#4EBEE3\\]{background-color:var(--brand-main,#4ebee3)}');
  assert.equal(brandCss('.a{color:#4ebee3;border-color:#3DA5CA}'), '.a{color:var(--brand-text,#4ebee3);border-color:var(--brand-dark,#3da5ca)}');
});
test('navy is ink for text and a fill elsewhere', () => {
  assert.equal(brandCss('.a{color:#16274D;background-color:#16274d}'), '.a{color:var(--brand-ink,#16274d);background-color:var(--brand-fill,#16274d)}');
});
test('see-through colours keep their opacity in every form Tailwind writes', () => {
  assert.equal(brandCss('.a{background-color:#4ebee333}'), '.a{background-color:color-mix(in srgb,var(--brand-main,#4ebee3) 20%,transparent)}');
  assert.equal(brandCss('.a{background-color:oklab(75.2172% -.0823526 -.0776644/.2)}'), '.a{background-color:color-mix(in srgb,var(--brand-main,#4ebee3) 20%,transparent)}');
  assert.equal(brandCss('.a{box-shadow:0 0 0 1px rgba(78,190,227,0.41)}'), '.a{box-shadow:0 0 0 1px color-mix(in srgb,var(--brand-main,#4ebee3) 41%,transparent)}');
});
test('class names, states and other colours are left alone', () => {
  for (const css of ['.hover\\:bg-\\[\\#4EBEE3\\]\\/20:hover{opacity:1}', '.a{color:#ef4444}', '.a{color:oklab(63.6834% .187864 .0889285/.1)}', '@media (hover:hover){.x:hover{color:red}}'])
    assert.equal(brandCss(css), css);
});
test('Arabic letters in Poppins text take the site Arabic font', () => {
  assert.equal(brandCss('.a{font-family:Poppins,sans-serif}'), '.a{font-family:Poppins,var(--brand-arabic,sans-serif),sans-serif}');
});
