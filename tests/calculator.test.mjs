import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculate, numberInput } from '../calculator.mjs';

const sample = (overrides = {}) => ({ fx: '500', tax: '7', rounding: 'none', expenseUSD: '', expenseCRC: '', items: [{ name: 'Ejemplo', price: '100', quantity: '1', markup: '25', agreed: '' }], ...overrides });

test('7% tax, then 25% markup: USD 100 → 107 → 133.75', () => {
  const r = calculate(sample());
  assert.equal(r.valid, true);
  assert.equal(r.taxUSD, 7);
  assert.equal(r.costUSD, 107);
  assert.equal(r.suggestedUSD, 133.75);
  assert.equal(r.saleCRC, 66875);
  assert.equal(r.netCRC, 13375);
  assert.equal(r.margin, 20);
});
test('10% markup is selectable per item and in the comparison after tax', () => {
  const state = sample({ items: [{ name: 'Ejemplo', price: '100', quantity: '1', markup: '10', agreed: '' }] });
  const r = calculate(state);
  assert.equal(r.valid, true);
  assert.equal(r.costUSD, 107);
  assert.equal(r.markupUSD, 10.7);
  assert.equal(r.suggestedUSD, 117.7);
  assert.equal(r.saleCRC, 58850);
  assert.equal(r.netCRC, 5350);
  assert.equal(calculate(sample(), 10).netCRC, 5350);
});
test('15% markup is selectable per item and in the comparison after tax', () => {
  const state = sample({ items: [{ name: 'Ejemplo', price: '100', quantity: '1', markup: '15', agreed: '' }] });
  const r = calculate(state);
  assert.equal(r.valid, true);
  assert.equal(r.costUSD, 107);
  assert.equal(r.markupUSD, 16.05);
  assert.equal(r.suggestedUSD, 123.05);
  assert.equal(r.saleCRC, 61525);
  assert.equal(r.netCRC, 8025);
  assert.equal(calculate(sample(), 15).netCRC, 8025);
});
test('30% markup is applied after tax, not added to tax rate', () => {
  const r = calculate(sample(), 30);
  assert.equal(r.suggestedUSD, 139.1);
  assert.equal(r.netCRC, 16050);
});
test('rounds tax and markup per line in USD', () => {
  const state = sample({ items: [{ name: 'Artículo', price: '499', quantity: '1', markup: '25', agreed: '' }] });
  const r = calculate(state);
  assert.equal(r.costUSD, 533.93);
  assert.equal(r.markupUSD, 133.48);
  assert.equal(r.suggestedUSD, 667.41);
});
test('quantity, mixed markups, and expenses in two currencies', () => {
  const state = sample({ expenseUSD: '5', expenseCRC: '1000', items: [
    { price: '10', quantity: '3', markup: '25', agreed: '' },
    { price: '100', quantity: '1', markup: '30', agreed: '' }
  ] });
  const r = calculate(state);
  assert.equal(r.quantity, 4);
  assert.equal(r.costUSD, 139.1);
  assert.equal(r.saleCRC, 89615);
  assert.equal(r.expensesCRC, 3500);
  assert.equal(r.netCRC, 16565);
});
test('agreed CRC price overrides computed sale and rounding for whole line', () => {
  const r = calculate(sample({ rounding: 'up1000', items: [{ price: '100', quantity: '2', markup: '30', agreed: '120500' }] }));
  assert.equal(r.saleCRC, 120500);
  assert.equal(r.costCRC, 107000);
  assert.equal(r.netCRC, 13500);
  assert.equal(calculate(sample({ items: [{ price: '100', quantity: '1', markup: '25', agreed: '0' }] })).netCRC, -53500);
});
test('rounding to next or nearest thousand changes revenue and profit', () => {
  assert.equal(calculate(sample({ rounding: 'up1000' })).saleCRC, 67000);
  assert.equal(calculate(sample({ rounding: 'nearest1000' })).saleCRC, 67000);
  assert.equal(calculate(sample({ fx: '490', rounding: 'nearest1000' })).saleCRC, 66000);
});
test('excess expenses produce a loss and negative margin', () => {
  const r = calculate(sample({ expenseCRC: '20000' }));
  assert.equal(r.netCRC, -6625);
  assert.ok(r.margin < 0);
});
test('requires FX and actual entered price; does not infer costs', () => {
  for (const fx of ['', '0', '-1', 'abc']) {
    const r = calculate(sample({ fx }));
    assert.equal(r.valid, false);
    assert.equal(r.netCRC, null);
  }
  assert.equal(calculate(sample({ items: [{ price: '', quantity: '1', markup: '25', agreed: '10000' }] })).valid, false);
});
test('rejects partial numbers, fractions of units, invalid tax or expenses', () => {
  for (const price of ['100abc', '-3', 'Infinity', '1e5', '1.000,00', '1.222', '0xFF']) assert.equal(numberInput(price), null);
  assert.equal(numberInput('12,99'), 12.99);
  assert.equal(calculate(sample({ tax: '101' })).valid, false);
  assert.equal(calculate(sample({ expenseUSD: '-10' })).valid, false);
  assert.equal(calculate(sample({ items: [{ price: '100', quantity: '1.5', markup: '25', agreed: '' }] })).valid, false);
  assert.equal(calculate(sample({ items: [] })).valid, false);
});
test('zero cost and zero sales remain finite', () => {
  const r = calculate(sample({ items: [{ price: '0', quantity: '1', markup: '25', agreed: '' }] }));
  assert.equal(r.valid, true);
  assert.equal(r.netCRC, 0);
  assert.equal(r.margin, null);
});
