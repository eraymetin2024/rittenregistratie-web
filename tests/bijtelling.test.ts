// Draaien: npm test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bereken, type Invoer } from '../src/lib/bijtelling.ts';

const uit = (i: Partial<Invoer>) => bereken({ brandstof: 'fossiel', jaar: 2024, maand: 3, waarde: 40000, ...i });
const gelijk = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.005, `${a} is niet ${b}`);

test('benzine: 22% van 40.000 is 8.800', () => gelijk(uit({}).totaal, 8800));
test('benzine van voor 2017: 25%', () => gelijk(uit({ jaar: 2016 }).totaal, 10000));
test('benzine van 2017: 22%', () => gelijk(uit({ jaar: 2017 }).totaal, 8800));
test('elektrisch uit 2027: 20% tot 30.000, daarboven 22%', () => {
  const u = uit({ brandstof: 'elektrisch', jaar: 2027, maand: 1 });
  gelijk(u.totaal, 8200);
  assert.equal(u.wisselt, null);
});
test('auto uit juli 2027: alleen de maanden vanaf juli', () => {
  const u = uit({ jaar: 2027, maand: 7 });
  gelijk(u.totaal, 4400);
  assert.equal(u.maanden.filter((m) => m === 0).length, 6);
});
test('elektrisch uit maart 2022: tot en met maart 16%, daarna het tarief van 2027', () => {
  const u = uit({ brandstof: 'elektrisch', jaar: 2022, maand: 3 });
  assert.equal(u.wisselt, 4);
  gelijk(u.maanden[2], (35000 * 0.16 + 5000 * 0.22) / 12);
  gelijk(u.maanden[3], 8200 / 12);
});
test('elektrisch uit december 2022 houdt heel 2027 het oude percentage', () => {
  const u = uit({ brandstof: 'elektrisch', jaar: 2022, maand: 12 });
  assert.equal(u.wisselt, null);
  gelijk(u.totaal, 6700);
});
test('elektrisch uit 2019: het tarief van 2027', () => gelijk(uit({ brandstof: 'elektrisch', jaar: 2019 }).totaal, 8200));
test('youngtimer: 35% van de huidige waarde', () => {
  const u = uit({ jaar: 2009, waarde: 10000 });
  assert.ok(u.youngtimer);
  gelijk(u.totaal, 3500);
});
test('geen bedrag als de auto in 2027 zeventien wordt, of elektrisch van voor 2017', () => {
  assert.equal(uit({ jaar: 2010 }).geenBedrag, 'wordt-youngtimer');
  assert.equal(uit({ brandstof: 'elektrisch', jaar: 2016 }).geenBedrag, 'oud-elektrisch');
});
