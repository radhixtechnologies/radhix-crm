import test from 'node:test';
import assert from 'node:assert/strict';
import { csv, previousRange, total } from '../src/pages/reports/reportTools.mjs';

test('matching comparison periods cross leap days and month boundaries', () => {
  assert.deepEqual(previousRange('2024-03-01','2024-03-03'), { startDate:'2024-02-27', endDate:'2024-02-29' });
  assert.equal(previousRange('','2024-03-03'),null);
});
test('CSV escapes control characters and neutralizes spreadsheet formulas', () => {
  assert.equal(csv([['a",b',' =1+2',-5]]), '\uFEFF"a"",b","\' =1+2","-5"');
});
test('summary rates are calculated from combined totals', () => {
  assert.equal(total([{convertedCount:1,totalCount:1},{convertedCount:1,totalCount:9}], 'conversionRate'),20);
  assert.equal(total([{earned:160,actualSpend:100},{earned:20,actualSpend:50}], 'roi'),20);
  assert.equal(total([], 'roi'),null);
});