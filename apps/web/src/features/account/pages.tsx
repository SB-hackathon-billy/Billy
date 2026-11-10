import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CatalogItemSchema, HUB_MANAGER_ID, listDataSchema } from '@sb/contracts';
import { useSession, useSync } from '../../lib/session.js';
import { useAction, useOnline } from '../../lib/hooks.js';
import { ActionButton, ArrowBadge, ErrorNotice, Loading, Status } from '../../components/ui.js';
import { api, formatSeoulDateTime, serverClock } from '../../lib/api.js';
import { illustrations } from '../../assets/illustrations/manifest.js';
import { isEmptyRequest } from '../../lib/presentation.js';
import { useReservations } from '../reservation/data.js';
import { ReservationCard } from '../reservation/parts.js';
import { NearbyHubs } from '../reservation/NearbyHubs.js';
import { todaySlot } from '../reservation/dday.js';
import { IntroScenes, TEAM } from '../about/Intro.js';
import mascotAvatar from '../voice-call/assets/mascot-avatar.webp';

export function EntryPage() {
  const { session, loading, signIn } = useSession();
  const action = useAction();
  const online = useOnline();
  const navigate = useNavigate();
  const [handle, setHandle] = useState('');
  const composing = useRef(false);
  // 아이디 선택이 화면에 보이기 전까지 아래에 시작 버튼을 띄워 둔다(명세 0010).
  const [start, setStart] = useState<HTMLDivElement | null>(null);
  const [startVisible, setStartVisible] = useState(false);
  useEffect(() => {
    if (!start || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setStartVisible(!!entry?.isIntersecting),
      { threshold: 0.15 },
    );
    observer.observe(start);
    return () => observer.disconnect();
  }, [start]);
  if (loading) return <Loading />;
  if (session) return <Navigate to="/" replace />;
  return (
    <section className="entry-page">
      <div className="entry-hero">
        <img className="entry-logo" src="/brand/billy-logo.svg" alt="빌리" />
        <h1 className="entry-lead">
          우리 동네 공공 물품과 이웃의 물품을
          <br />
          한곳에서 찾아보세요!
        </h1>
        <p className="entry-sub">성북구 다섯 대학 학생들이 함께 만든 공유대여 서비스</p>
        <p className="entry-scroll" aria-hidden="true">
          아래로 내려 빌리를 만나 보세요
          <span>↓</span>
        </p>
      </div>
      <IntroScenes />
      <div className="entry-start" ref={setStart}>
        <h2 className="entry-pick" tabIndex={-1}>
          아이디를 선택해서 시작하세요
        </h2>
        <div className="handle-options">
          {['hana', 'duri', 'seul', 'jun', 'bom'].map((name, i) => (
            <button
              type="button"
              key={name}
              className="handle-chip"
              aria-pressed={handle === `demo-${name}`}
              onClick={() => setHandle(`demo-${name}`)}
            >
              {['하나', '두리', '슬', '준', '봄'][i]} – {name}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (composing.current) return;
            action.run(async (scope) => {
              await signIn(handle.trim(), scope);
              navigate('/');
            });
          }}
          onCompositionStart={() => {
            composing.current = true;
          }}
          onCompositionEnd={() => {
            composing.current = false;
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.nativeEvent.isComposing || composing.current))
              e.preventDefault();
          }}
        >
          <label>
            <span className="visually-hidden">데모 아이디</span>
            <input
              name="handle"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              placeholder="아이디"
              maxLength={64}
              required
            />
          </label>
          <ActionButton
            type="submit"
            aria-label="데모 시작하기"
            isDisabled={action.pending || !online || !handle.trim()}
          >
            {action.pending ? '들어가는 중…' : '시작하기'}
          </ActionButton>
        </form>
        <ErrorNotice action={action} />
      </div>
      {!startVisible && (
        <button
          type="button"
          className="button entry-cta"
          aria-label="아이디 선택으로 이동"
          onClick={() => {
            const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            start?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
            start?.querySelector<HTMLElement>('.entry-pick')?.focus({ preventScroll: true });
          }}
        >
          시작하기
        </button>
      )}
    </section>
  );
}
export function HomePage() {
  const { session } = useSession();
  const sync = useSync();
  const recent = [...(sync.data?.requestSummaries ?? [])]
    .filter((request) => !isEmptyRequest(request, sync.data?.tasks))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 3);
  const offered = sync.data?.requestSummaries.reduce((sum, r) => sum + r.offeredCount, 0) ?? 0;
  // 명세 0004: 다가오는 확정 예약.
  const reservations = useReservations('REQUESTER');
  const upcoming = (reservations.data?.items ?? [])
    .filter(
      (v) => v.reservation.status === 'CONFIRMED' && Date.parse(v.reservation.endAt) > Date.now(),
    )
    .sort((a, b) => a.reservation.startAt.localeCompare(b.reservation.startAt))
    .slice(0, 2);
  // 명세 0010: 지금 빌릴 수 있는 물품 미리보기. 내 물품과 오늘 빌릴 수 없는 물품은 뺀다.
  const [today] = useState(() => todaySlot(serverClock.now()));
  const catalog = useQuery({
    queryKey: ['catalog', 'home-preview', today?.startAt ?? ''],
    queryFn: ({ signal }) =>
      api.get(
        `/catalog?${new URLSearchParams({ limit: '20', ...today }).toString()}`,
        listDataSchema(CatalogItemSchema),
        signal,
      ),
  });
  const preview = (catalog.data?.items ?? [])
    .filter((item) => !item.mine && item.availability?.status !== 'UNAVAILABLE')
    .slice(0, 10);
  return (
    <section className="home-page">
      <img className="home-house" src="/brand/billy-house.svg" alt="" />
      <p className="home-hello">{session?.user.displayName}님, 안녕하세요</p>
      <h1 className="home-greeting">오늘은 무엇이 필요하신가요?</h1>
      {session?.user.id === HUB_MANAGER_ID && (
        <Link className="button secondary" to="/hub">
          거점 관리 · 인계·반납 기록하기
        </Link>
      )}
      <Link className="home-card home-ask" to="/rental">
        <img className="home-mascot" src={mascotAvatar} alt="" width="72" height="72" />
        <span>필요한 물건을 알려주세요</span>
        <strong>
          감탄이에게 물어보기 <ArrowBadge />
        </strong>
        <span className="home-ask-who">
          감탄이는 전화하듯 말로 대여를 도와주는 빌리의 AI 상담원이에요
        </span>
      </Link>
      <Link className="home-card home-browse" to="/catalog">
        <strong>
          물품 둘러보기 <ArrowBadge />
        </strong>
        <span>공공·이웃 물품을 골라 바로 신청해요</span>
      </Link>
      {preview.length > 0 && (
        <ul className="home-preview" aria-label="빌릴 수 있는 물품 미리보기">
          {preview.map((item) => (
            <li key={item.id}>
              <Link to={`/catalog/${item.id}`}>
                <img src={item.image.url} alt="" width="96" height="96" />
                <span>{item.title}</span>
              </Link>
            </li>
          ))}
          <li>
            <Link className="home-preview-all" to="/catalog">
              모두 보기 →
            </Link>
          </li>
        </ul>
      )}
      {offered > 0 && (
        <Link className="new-offers" to="/inbox">
          새로운 조건 {offered}개가 기다리고 있어요 <span>확인하기 →</span>
        </Link>
      )}
      {upcoming.length > 0 && (
        <>
          <div className="section-heading">
            <h2>다가오는 예약</h2>
            <Link to="/inbox">모두 보기</Link>
          </div>
          {upcoming.map((view) => (
            <ReservationCard key={view.reservation.id} view={view} />
          ))}
        </>
      )}
      <div className="section-heading">
        <h2>최근 내 요청</h2>
        {recent.length > 0 && <Link to="/inbox">모두 보기</Link>}
      </div>
      <ErrorNotice error={sync.error} />
      {recent.map((request) => (
        <Link className="request-link" to={`/requests/${request.id}`} key={request.id}>
          <div>
            <strong>{request.needSummary.queryText || '작성 중인 요청'}</strong>
            <span>
              {request.needSummary.startAt
                ? formatSeoulDateTime(request.needSummary.startAt)
                : '기간을 정해 주세요'}
            </span>
          </div>
          <Status value={request.status} />
        </Link>
      ))}
      {!recent.length && (
        <div className="empty-card">
          <img
            className="state-illustration"
            src={illustrations.empty.src}
            alt=""
            aria-hidden="true"
          />
          <p>
            아직 요청이 없어요.
            <br />
            잠깐 필요한 물건부터 찾아볼까요?
          </p>
        </div>
      )}
      <NearbyHubs />
      <Link to="/center" className="button home-center">
        성북구 1인가구지원센터 살펴보기 →
      </Link>
      <aside className="home-about" aria-labelledby="home-about-title">
        <h2 id="home-about-title">빌리를 만든 사람들</h2>
        <p>{TEAM.map((member) => member.short).join('·')} 학생들</p>
        <Link className="text-link" to="/about">
          소개 다시 보기 →
        </Link>
      </aside>
    </section>
  );
}
export function ProfilePage() {
  const { session, signOut } = useSession();
  const action = useAction();
  const online = useOnline();
  return (
    <section>
      <h1>
        안녕하세요,
        <br />
        {session?.user.displayName}님
      </h1>
      <div className="content-card profile-id">
        <span className="muted">데모 아이디</span>
        <p className="profile-handle">{session?.user.handle}</p>
      </div>
      <Link className="button" to="/inbox">
        내 요청 내역 보기
      </Link>
      <div className="profile-switch">
        <h2>다른 아이디로 참여하기</h2>
        <p className="field-hint">저장된 요청은 그대로 남아요.</p>
        <ActionButton
          secondary
          onPress={() => action.run(signOut)}
          isDisabled={action.pending || !online}
        >
          아이디 전환
        </ActionButton>
        <ErrorNotice action={action} />
      </div>
    </section>
  );
}
