// Draaien: npm test. De voorbeelden met "Belastingdienst" staan letterlijk in de
// Nieuwsbrief Loonheffingen 2027, uitgave 3, bladzijde 10 en 12.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bereken, dagenUitPeriode, leesRdw, DAGEN_IN_MAAND, type Invoer } from '../src/lib/eindheffing.ts';

const basis: Invoer = {
  brandstof: 'fossiel', soort: 'personenauto', gebruik: 'prive', voor2027: 'nee', situatie: 'geen',
  waarde: 30000, dagen: [...DAGEN_IN_MAAND],
};
const maand = (m: number, dagen: number) => DAGEN_IN_MAAND.map((_, i) => (i === m ? dagen : 0));

test('Belastingdienst: 12% van 30.000 is 3.600 per jaar en 300 per maand', () => {
  const u = bereken(basis);
  assert.equal(u.jaarbedrag, 3600);
  assert.equal(u.maandbedrag, 300);
  assert.equal(u.totaal, 3600);
});

test('Belastingdienst: 14 mei t/m 13 november is 6 maanden, 1.800', () => {
  const dagen = dagenUitPeriode('2027-05-14', '2027-11-13')!;
  assert.deepEqual(dagen, [0, 0, 0, 0, 18, 30, 31, 31, 30, 31, 13, 0]);
  const u = bereken({ ...basis, dagen });
  assert.equal(u.aantalMaanden, 6);
  assert.equal(u.totaal, 1800);
});

test('Belastingdienst: tabel met auto XX-YY-99', () => {
  assert.equal(bereken({ ...basis, dagen: maand(0, 5 + 7) }).totaal, 0);
  const meiJuni = dagenUitPeriode('2027-05-25', '2027-06-10')!;
  assert.equal(meiJuni[4], 7);
  assert.equal(meiJuni[5], 10);
  assert.equal(bereken({ ...basis, dagen: meiJuni }).totaal, 0);
  assert.equal(bereken({ ...basis, dagen: maand(9, 10 + 10) }).totaal, 300);
});

test('grens: 14 dagen niet, 15 dagen de hele maand', () => {
  assert.equal(bereken({ ...basis, dagen: maand(1, 14) }).totaal, 0);
  assert.equal(bereken({ ...basis, dagen: maand(1, 15) }).totaal, 300);
});

test('uitzonderingen geven 0, met het bedrag dat anders zou gelden', () => {
  const gevallen: [Partial<Invoer>, string][] = [
    [{ brandstof: 'elektrisch' }, 'elektrisch'], [{ soort: 'bestelauto' }, 'bestelauto'],
    [{ gebruik: 'zakelijk' }, 'zakelijk'], [{ situatie: 'lesauto' }, 'lesauto'],
    [{ situatie: 'demo' }, 'demo'], [{ voor2027: 'ja' }, 'overgangsrecht'],
  ];
  for (const [deel, reden] of gevallen) {
    const u = bereken({ ...basis, ...deel });
    assert.equal(u.reden, reden);
    assert.equal(u.totaal, 0);
    assert.equal(u.zonderUitzondering, 3600);
  }
});

test('onbekend telt niet als vrijstelling', () => {
  assert.equal(bereken({ ...basis, gebruik: 'onbekend', voor2027: 'onbekend' }).totaal, 3600);
});

test('rare invoer', () => {
  assert.equal(bereken({ ...basis, waarde: NaN }).totaal, 0);
  assert.equal(bereken({ ...basis, waarde: -5 }).totaal, 0);
  assert.equal(bereken({ ...basis, dagen: maand(1, 99) }).maanden[1].dagen, 28);
  assert.equal(bereken({ ...basis, waarde: 33333.33 }).maandbedrag, 333.33);
  assert.equal(dagenUitPeriode('2027-06-02', '2027-06-01'), null);
  assert.equal(dagenUitPeriode('', '2027-06-01'), null);
  assert.deepEqual(dagenUitPeriode('2026-01-01', '2028-12-31'), DAGEN_IN_MAAND);
  assert.equal(dagenUitPeriode('2027-03-28', '2027-03-28')![2], 1);
});

test('RDW: hybride is fossiel, waterstof laten we open, 25 jaar rond de jaargrens', () => {
  const b = (...s: string[]) => s.map((brandstof_omschrijving) => ({ brandstof_omschrijving }));
  assert.equal(leesRdw({}, b('Benzine', 'Elektriciteit')).brandstof, 'fossiel');
  assert.equal(leesRdw({}, b('Elektriciteit')).brandstof, 'elektrisch');
  assert.equal(leesRdw({}, b('Waterstof', 'Elektriciteit')).brandstof, null);
  assert.equal(leesRdw({}, []).brandstof, null);
  assert.equal(leesRdw({ europese_voertuigcategorie: 'N1' }, []).soort, 'bestelauto');
  assert.equal(leesRdw({ datum_eerste_toelating: '20011231' }, []).ouder25, true);
  assert.equal(leesRdw({ datum_eerste_toelating: '20020601' }, []).ouder25, null);
  assert.equal(leesRdw({ datum_eerste_toelating: '20030101' }, []).ouder25, false);
});
