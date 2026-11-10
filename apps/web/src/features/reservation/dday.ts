// D-day 배지와 오늘 대여 가능 여부를 묻는 기간(명세 0010). 날짜는 서울 기준이다.
import type { ReservationView } from '@sb/contracts';

const DAY = 86_400_000;
const HALF_HOUR = 30 * 60_000;
const seoulDay = (ms: number) => Math.floor((ms + 9 * 3_600_000) / DAY);

/**
 * 확정 예약의 D-day. 받기 전에는 수령일, 받은 뒤에는 반납일 기준.
 * 확정이 아니거나 반납이 끝났거나 수령일이 지나도록 받지 않은 예약은 null.
 */
export function ddayLabel(
  reservation: Pick<ReservationView['reservation'], 'status' | 'startAt' | 'endAt' | 'handover'>,
  now: number,
): string | null {
  if (reservation.status !== 'CONFIRMED') return null;
  const stage = reservation.handover?.stage ?? 'READY';
  const today = seoulDay(now);
  if (stage === 'READY') {
    const days = seoulDay(Date.parse(reservation.startAt)) - today;
    return days > 0 ? `수령 D-${days}` : days === 0 ? '오늘 수령' : null;
  }
  if (stage === 'PICKED_UP') {
    const days = seoulDay(Date.parse(reservation.endAt)) - today;
    return days > 0 ? `반납 D-${days}` : days === 0 ? '오늘 반납' : '반납일 지남';
  }
  return null;
}

/** 지금 이후 가장 가까운 30분 단위부터 1시간. 시작이 내일로 넘어가면 null. */
export function todaySlot(now: number): { startAt: string; endAt: string } | null {
  const start = (Math.floor(now / HALF_HOUR) + 1) * HALF_HOUR;
  if (seoulDay(start) !== seoulDay(now)) return null;
  return {
    startAt: new Date(start).toISOString(),
    endAt: new Date(start + 2 * HALF_HOUR).toISOString(),
  };
}
