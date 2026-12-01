import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COUNTRY_MARKET_CONFIGS,
  ENTITLEMENT_MATRIX,
  mapLegacyLocationToCountry,
  mapLegacyMarketChannelToCategory,
  ProfileInputSchema,
} from './index';

test('domain maps legacy regional identifiers cleanly without India lock-in', () => {
  assert.equal(mapLegacyLocationToCountry('hyderabad'), 'IN');
  assert.equal(mapLegacyLocationToCountry('usa'), 'US');
  assert.equal(mapLegacyLocationToCountry('uk'), 'GB');

  assert.equal(mapLegacyMarketChannelToCategory('Rythu Bazaar · Produce'), 'produce');
  assert.equal(mapLegacyMarketChannelToCategory('Begum Bazaar · Seeds & Grains'), 'grains_seeds');
  assert.equal(mapLegacyMarketChannelToCategory('Local Poultry, Fish & Butcher'), 'protein');
  assert.equal(mapLegacyMarketChannelToCategory('Dairy & Eggs'), 'dairy_eggs');

  assert.equal(COUNTRY_MARKET_CONFIGS.US.currencyCode, 'USD');
  assert.equal(COUNTRY_MARKET_CONFIGS.GB.rdiStandard, 'UK_SACN');
});

test('ProfileInputSchema validates global profile and enforces bounds', () => {
  const valid = ProfileInputSchema.safeParse({
    sex: 'female',
    age: 29,
    weightKg: 62,
    heightCm: 166,
    activityLevel: 'active',
    goalMode: 'recomp',
    countryCode: 'US',
    currencyCode: 'USD',
    unitSystem: 'imperial',
    dailyBudgetAmount: 18,
  });
  assert.equal(valid.success, true);

  const invalidAge = ProfileInputSchema.safeParse({
    age: 12,
    weightKg: 62,
    heightCm: 166,
    activityLevel: 'active',
    goalMode: 'recomp',
    dailyBudgetAmount: 18,
  });
  assert.equal(invalidAge.success, false);
});

test('ENTITLEMENT_MATRIX guarantees data portability even on Free tier', () => {
  assert.equal(ENTITLEMENT_MATRIX.free.dataExportEnabled, true);
  assert.ok(ENTITLEMENT_MATRIX.pro.labAnalysesPerMonth > ENTITLEMENT_MATRIX.premium.labAnalysesPerMonth);
  assert.equal(ENTITLEMENT_MATRIX.family.maxHouseholdProfiles, 5);
});
