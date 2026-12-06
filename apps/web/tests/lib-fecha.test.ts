import { afterEach, describe, expect, it, vi } from 'vitest';
import { hoyART } from '../src/lib/fecha';

describe('hoyART', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('devuelve el día anterior cuando en UTC todavía no cambió la fecha', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T02:30:00Z'));

    expect(hoyART()).toBe('2026-12-04');
  });

  it('devuelve la fecha del club cuando ya pasaron las 03:00 UTC', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T03:30:00Z'));

    expect(hoyART()).toBe('2026-12-05');
  });

  it('mantiene la fecha del club durante la tarde en UTC', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-05T23:30:00Z'));

    expect(hoyART()).toBe('2026-12-05');
  });
});
