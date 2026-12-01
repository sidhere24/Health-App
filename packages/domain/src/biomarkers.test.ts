import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildBiomarkerTrendSeries,
  normalizeBiomarkerReading,
} from './biomarkers.ts';

test('normalizeBiomarkerReading converts international SI units cleanly into canonical units', () => {
  const vitD = normalizeBiomarkerReading({
    name: 'Vitamin D (25-OH)',
    value: '50',
    unit: 'nmol/L',
  });
  assert.equal(vitD.key, 'vitamin_d');
  assert.equal(vitD.canonicalUnit, 'ng/mL');
  assert.ok(vitD.canonicalValue && Math.abs(vitD.canonicalValue - 20.0) <= 0.1);
  assert.equal(vitD.educationalBand, 'borderline');

  const glucose = normalizeBiomarkerReading({
    name: 'Fasting Glucose',
    value: 5.2,
    unit: 'mmol/L',
  });
  assert.equal(glucose.key, 'fasting_glucose');
  assert.ok(glucose.canonicalValue && glucose.canonicalValue >= 93 && glucose.canonicalValue <= 95);
  assert.equal(glucose.educationalBand, 'optimal');

  const testo = normalizeBiomarkerReading({
    name: 'Total Testosterone',
    value: 18,
    unit: 'nmol/L',
  });
  assert.equal(testo.key, 'total_testosterone');
  assert.ok(testo.canonicalValue && testo.canonicalValue >= 518 && testo.canonicalValue <= 520);
  assert.equal(testo.educationalBand, 'optimal');
});

test('buildBiomarkerTrendSeries aggregates longitudinal readings chronologically', () => {
  const series = buildBiomarkerTrendSeries([
    {
      analyzedAt: '2026-11-01T10:00:00Z',
      markers: [{ name: 'Vitamin D (25-OH)', value: '19', unit: 'ng/mL' }],
    },
    {
      analyzedAt: '2026-12-01T10:00:00Z',
      markers: [{ name: 'Vitamin D (25-OH)', value: '90', unit: 'nmol/L' }],
    },
  ]);

  assert.equal(series.length, 1);
  assert.equal(series[0].points.length, 2);
  assert.equal(series[0].points[0].dateLabel, '2026-11-01');
  assert.equal(series[0].points[0].value, 19);
  assert.equal(series[0].points[1].dateLabel, '2026-12-01');
  assert.ok(series[0].points[1].value >= 35.5 && series[0].points[1].value <= 36.5);
  assert.equal(series[0].points[1].band, 'optimal');
});
