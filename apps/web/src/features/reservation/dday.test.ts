import { expect, it } from 'vitest';
import { validatePeriod } from '@sb/contracts';
import { ddayLabel, todaySlot } from './dday.js';

const at = (seoul: string) => Date.parse(`${seoul}:00+09:00`);
const reservation = (stage: 'READY' | 'PICKED_UP' | 'RETURNED' | 'COMPLETED' | null) => ({
  status: 'CONFIRMED' as const,
  startAt: new Date(at('2026-11-12T10:00')).toISOString(),
  endAt: new Date(at('2026-11-14T16:00')).toISOString(),
  handover: stage && {
    stage,
    pickedUpAt: null,
    pickupPhotoId: null,
    returnedAt: null,
    returnPhotoId: null,
    comparison: null,
    inspection: null,
  },
});

it('counts down to pickup before handover, by Seoul calendar day', () => {
  expect(ddayLabel(reservation('READY'), at('2026-11-10T23:59'))).toBe('수령 D-2');
  expect(ddayLabel(reservation(null), at('2026-11-11T00:00'))).toBe('수령 D-1');
  expect(ddayLabel(reservation('READY'), at('2026-11-12T00:00'))).toBe('오늘 수령');
  expect(ddayLabel(reservation('READY'), at('2026-11-13T09:00'))).toBeNull();
});

it('counts down to return while picked up', () => {
  expect(ddayLabel(reservation('PICKED_UP'), at('2026-11-12T11:00'))).toBe('반납 D-2');
  expect(ddayLabel(reservation('PICKED_UP'), at('2026-11-14T08:00'))).toBe('오늘 반납');
  expect(ddayLabel(reservation('PICKED_UP'), at('2026-11-15T08:00'))).toBe('반납일 지남');
});

it('shows nothing for unconfirmed or finished reservations', () => {
  const now = at('2026-11-10T12:00');
  expect(ddayLabel({ ...reservation('READY'), status: 'PENDING' }, now)).toBeNull();
  expect(ddayLabel(reservation('RETURNED'), now)).toBeNull();
  expect(ddayLabel(reservation('COMPLETED'), now)).toBeNull();
});

it('asks about the next valid hour today, and nothing once it would start tomorrow', () => {
  const now = at('2026-11-10T14:00');
  const slot = todaySlot(now)!;
  expect(slot.startAt).toBe(new Date(at('2026-11-10T14:30')).toISOString());
  expect(slot.endAt).toBe(new Date(at('2026-11-10T15:30')).toISOString());
  expect(validatePeriod(slot.startAt, slot.endAt, now).valid).toBe(true);
  expect(todaySlot(at('2026-11-10T23:20'))?.startAt).toBe(
    new Date(at('2026-11-10T23:30')).toISOString(),
  );
  expect(todaySlot(at('2026-11-10T23:40'))).toBeNull();
});
