// The calculator works out sums with its own small parser (never eval), angles in degrees.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, fmt, sayExpr } from '../src/core/calc.js';

const is = (src, want, ans = 0) => assert.equal(fmt(evaluate(src, ans)), want, src);

test('the four operations, in the right order', () => {
  is('2+3×4', '14');
  is('(2+3)×4', '20');
  is('10−4−3', '3');
  is('8÷4÷2', '1');
  is('7÷2', '3.5');
});

test('the keyboard\'s signs work too', () => {
  is('6*7', '42');
  is('9/3', '3');
  is('5-8', '-3');
});

test('powers, squares, roots and percent', () => {
  is('2^3^2', '512');   // from the right
  is('3²', '9');
  is('√16', '4');
  is('√(9+16)', '5');
  is('50%', '0.5');
  is('-2^2', '-4');     // the power first, as in school
  is('−3²', '-9');
  is('(−2)^2', '4');
  is('2^−1', '0.5');
  is('2^3^2', '512');
  is('3×−2', '-6');
  is('−(2+3)', '-5');
});

test('angles are in degrees, with clean zeros', () => {
  is('sin(30)', '0.5');
  is('cos(90)', '0');
  is('tan(45)', '1');
  is('sin(180)', '0');
});

test('π, Ans and written-together multiplication', () => {
  is('2π', fmt(2 * Math.PI));
  is('3(4+1)', '15');
  is('Ans+1', '8', 7);
  is('Ans×2', '14', 7);
});

test('a bracket left open is closed for her', () => {
  is('(2+3', '5');
});

test('nonsense is an error, not an answer', () => {
  for (const s of ['2+', '×3', '2)', 'abc', '', '()', 'alert(1)']) assert.throws(() => evaluate(s, 0), s);
});

test('division by zero shows nothing', () => {
  assert.equal(fmt(evaluate('1÷0', 0)), null);
  assert.equal(fmt(NaN), null);
});

test('answers are rounded for reading', () => {
  is('0.1+0.2', '0.3');
  is('1÷3', '0.3333333333');
  assert.equal(fmt(2e13), '2.000000e+13');
});

test('the sum is read aloud in Hebrew', () => {
  assert.equal(sayExpr('2+3'), '2 ועוד 3');
  assert.equal(sayExpr('sin(30)'), 'סינוס של סוגריים 30 סוף סוגריים');
  assert.equal(sayExpr('√9×2'), 'שורש 9 כפול 2');
});
