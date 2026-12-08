import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { getErrorMessage } from '../src/lib/errors';
import {
  isCurrencyCode,
  isExpenseCategory,
  isMemberRole,
  isTravelMode,
} from '../src/lib/domainGuards';
import { tryRupeesToPaise } from '../src/lib/finance/money';

describe('typed form value guards', () => {
  it('accepts supported values and rejects unknown values', () => {
    assert.equal(isCurrencyCode('INR'), true);
    assert.equal(isCurrencyCode('CAD'), false);
    assert.equal(isExpenseCategory('food'), true);
    assert.equal(isExpenseCategory('lodging'), false);
    assert.equal(isMemberRole('admin'), true);
    assert.equal(isMemberRole('owner'), false);
    assert.equal(isTravelMode('train'), true);
    assert.equal(isTravelMode('teleport'), false);
  });
});

describe('non-throwing currency parser', () => {
  it('parses valid paise amounts and returns null for incomplete input', () => {
    assert.equal(tryRupeesToPaise('42.35'), 4235);
    assert.equal(tryRupeesToPaise('42.356'), null);
    assert.equal(tryRupeesToPaise(''), null);
  });
});

describe('error message formatting', () => {
  it('handles Error, message-shaped, and unknown thrown values', () => {
    assert.equal(getErrorMessage(new Error('failed'), 'fallback'), 'failed');
    assert.equal(getErrorMessage({ message: 'request failed' }, 'fallback'), 'request failed');
    assert.equal(getErrorMessage(null, 'fallback'), 'fallback');
  });
});
