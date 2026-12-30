import { describe, it, expect } from 'vitest';
import { getSeasonalTheme, getNextSeasonChangeDelay, SEASON_COPY } from './utils/seasonalTheme';

describe('seasonalTheme (Africa/Lagos UTC+1)', () => {
  it('shows christmas before Jan 1, 2027 00:00 WAT', () => {
    expect(getSeasonalTheme(new Date('2026-12-30T17:00:00Z'))).toBe('christmas');
    // 2026-12-31 23:59:59 WAT == 2026-12-31 22:59:59 UTC
    expect(getSeasonalTheme(new Date('2026-12-31T22:59:59Z'))).toBe('christmas');
  });

  it('switches to newyear exactly at Jan 1, 2027 00:00 WAT', () => {
    // 2027-01-01 00:00:00 WAT == 2026-12-31 23:00:00 UTC
    expect(getSeasonalTheme(new Date('2026-12-31T23:00:00Z'))).toBe('newyear');
    expect(getSeasonalTheme(new Date('2027-01-05T12:00:00Z'))).toBe('newyear');
    expect(getSeasonalTheme(new Date('2027-01-10T22:59:59Z'))).toBe('newyear');
  });

  it('returns none automatically after Jan 10, 2027 23:59:59 WAT', () => {
    expect(getSeasonalTheme(new Date('2027-01-10T23:00:00Z'))).toBe('none');
    expect(getSeasonalTheme(new Date('2027-02-01T00:00:00Z'))).toBe('none');
  });

  it('computes positive rollover delays until season ends', () => {
    expect(getNextSeasonChangeDelay(new Date('2026-12-31T22:59:00Z'))).toBe(60_000);
    expect(getNextSeasonChangeDelay(new Date('2027-01-10T22:59:00Z'))).toBe(60_000);
    expect(getNextSeasonChangeDelay(new Date('2027-01-11T00:00:00Z'))).toBeNull();
  });

  it('defines copy for both christmas and newyear', () => {
    expect(SEASON_COPY.christmas.title).toMatch(/Christmas/i);
    expect(SEASON_COPY.newyear.title).toMatch(/New Year 2027/i);
  });
});
