// 하단 탭과 현재 위치. 하위 화면(대여소·예약 상세 등)에서도 소속 탭이 켜진다(명세 0010).

export const TABS = [
  ['/', '홈', 'home'],
  ['/catalog', '둘러보기', 'catalog'],
  ['/rental', '공유대여', 'rental'],
  ['/inbox', '요청함', 'inbox'],
  ['/listings', '빌려주기', 'lend'],
  ['/center', '센터', 'center'],
] as const;
export type TabPath = (typeof TABS)[number][0];

/** 탭마다 소속 경로. `/hub`(거점 관리)·`/me`·`/notifications`는 머리말 화면이라 탭이 없다. */
const OWNED: [TabPath, string[]][] = [
  ['/catalog', ['/catalog', '/hubs']],
  ['/rental', ['/rental']],
  ['/inbox', ['/inbox', '/reservations', '/requests', '/owner']],
  ['/listings', ['/listings']],
  ['/center', ['/center']],
];

export function activeTab(pathname: string): TabPath | null {
  if (pathname === '/') return '/';
  return (
    OWNED.find(([, roots]) =>
      roots.some((root) => pathname === root || pathname.startsWith(`${root}/`)),
    )?.[0] ?? null
  );
}
