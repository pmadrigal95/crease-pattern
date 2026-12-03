import { describe, expect, test } from 'vitest';
import {
  formatBox,
  formatCount,
  formatDate,
  formatKb,
  formatList,
  formatMonth,
  formatMs,
  formatMsPrecise,
  formatNumber,
  formatOwnerTimeParts,
  formatPx,
  formatScore,
  formatSpeedup,
  padNumber,
} from '../../src/lib/format';
import { fill } from '../../src/i18n/template';

describe('format', () => {
  test('dates are calendar days: midnight UTC never shows as the day before', () => {
    expect(formatDate(new Date('2026-11-11T00:00:00Z'))).toBe('November 11, 2026');
  });

  test('months read short, bare years stay as they are', () => {
    expect(formatMonth('2019-09')).toBe('Sep 2019');
    expect(formatMonth('2015')).toBe('2015');
  });

  test('numbers, lists and serials', () => {
    expect(formatNumber(3432)).toBe('3,432');
    expect(formatList(['English', 'Spanish', 'Japanese'])).toBe('English, Spanish, and Japanese');
    expect(padNumber(1)).toBe('001');
    expect(padNumber(3, 2)).toBe('03');
  });

  test('measures read in the page language, with the unit after a space', () => {
    expect(formatMs(1240.4)).toBe('1,240 ms');
    expect(formatMsPrecise(2.44)).toBe('2.4 ms');
    expect(formatMsPrecise(2.44, 'es')).toBe('2,4 ms');
    expect(formatKb(12.36)).toBe('12.4 KB');
    expect(formatKb(12.36, 'es')).toBe('12,4 KB');
    expect(formatPx(319.6)).toBe('320 px');
    expect(formatBox(1280.2, 719.7)).toBe('1,280 × 720 px');
    expect(formatScore(0.1234)).toBe('0.123');
    expect(formatSpeedup(3.06, 'es')).toBe('3,1×');
  });

  test("the owner's time splits into the clock and its day period", () => {
    const evening = new Date('2026-12-02T23:57:00Z'); // 5:57 p.m. in Costa Rica (UTC-6)
    expect(formatOwnerTimeParts(evening)).toEqual({ time: '5:57', period: 'PM' });
    expect(formatOwnerTimeParts(evening, 'es').time).toBe('5:57');
    expect(formatOwnerTimeParts(evening, 'es').period).toMatch(/p\.\s?m\./);
  });

  test('counts pick their sentence, and zero falls back to many without its own form', () => {
    const forms = { one: '1 post', many: '{count} posts' };
    expect(formatCount(1, forms)).toBe('1 post');
    expect(formatCount(1200, forms)).toBe('1,200 posts');
    expect(formatCount(0, forms)).toBe('0 posts');
    expect(formatCount(0, { ...forms, zero: 'No posts yet' })).toBe('No posts yet');
  });

  test('fill refuses a missing placeholder instead of shipping "{count}"', () => {
    expect(fill('{a} and {b}', { a: 1, b: 'two' })).toBe('1 and two');
    expect(() => fill('{a} and {b}', { a: 1 })).toThrow(/Missing value for \{b\}/);
  });
});
