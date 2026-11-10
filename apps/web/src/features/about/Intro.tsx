// 팀·서비스 소개(명세 0010). 진입 화면과 /about이 같은 장면을 쓴다.
// 장면은 스크롤로 화면에 들어올 때 움직이며 나타난다. 움직임 줄이기 설정에서는 처음부터 다 보인다(about.css).
import { useEffect, useRef, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { HUB_SPOTS } from '../../lib/campus.js';
import { SEONGBUK_SVG, project } from '../../lib/seongbuk-map.js';
import { useSession } from '../../lib/session.js';
import { illustrations } from '../../assets/illustrations/manifest.js';
import mascotAvatar from '../voice-call/assets/mascot-avatar.webp';
import './about.css';

/** 만든 사람들. 지도에는 팀 대학만 표시한다(거점 대학 전체가 아니다). side·dy는 이름표가 서로 겹치지 않게 두는 자리. */
export const TEAM = [
  {
    placeId: 'place-korea',
    school: '고려대학교',
    short: '고려대',
    name: '이원준',
    side: 'right',
    dy: 0,
  },
  {
    placeId: 'place-dongduk',
    school: '동덕여자대학교',
    short: '동덕여대',
    name: '권도담',
    side: 'right',
    dy: 0,
  },
  {
    placeId: 'place-seokyeong',
    school: '서경대학교',
    short: '서경대',
    name: '강민주',
    side: 'up',
    dy: 0,
  },
  {
    placeId: 'place-sungshin',
    school: '성신여자대학교',
    short: '성신여대',
    name: '이성민',
    side: 'left',
    dy: -12,
  },
  {
    placeId: 'place-hansung',
    school: '한성대학교',
    short: '한성대',
    name: '김준호',
    side: 'left',
    dy: 12,
  },
] as const;

/** 지도 이름표 크기(SVG 단위). */
const TAG = { w: 70, h: 46 };

const order = (i: number) => ({ '--i': i }) as CSSProperties;

/** data-reveal 요소가 화면에 들어오면 is-in을 붙인다. 한 번 나타난 것은 그대로 둔다. */
function useReveal() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const targets = [...(root.current?.querySelectorAll('[data-reveal]') ?? [])];
    if (typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.classList.add('is-in'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-in');
          observer.unobserve(entry.target);
        }
      },
      { threshold: 0.3 },
    );
    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  return root;
}

/** 성북구 지도에서 팀 대학과 팀원 이름표가 하나씩 켜지고 선으로 이어져 빌리로 모인다. */
function TeamMap() {
  const pins = TEAM.map((member) => ({ ...member, ...project(HUB_SPOTS[member.placeId]!) }));
  // 모이는 곳: 대학들의 가운데에서 조금 위(이름표와 겹치지 않게).
  const cx = pins.reduce((sum, p) => sum + p.x, 0) / pins.length;
  const cy = pins.reduce((sum, p) => sum + p.y, 0) / pins.length - 30;
  return (
    <svg
      className="intro-map"
      data-reveal
      viewBox={`0 0 ${SEONGBUK_SVG.width} ${SEONGBUK_SVG.height}`}
      role="img"
      aria-label={`성북구 지도에서 ${TEAM.map((m) => `${m.school} ${m.name}`).join(', ')}이 빌리로 이어지는 그림`}
    >
      <path d={SEONGBUK_SVG.outline} className="sb-land" />
      <path d={SEONGBUK_SVG.dongs} className="sb-dongs" />
      <path d={SEONGBUK_SVG.outline} className="sb-edge" />
      {pins.map((p, i) => (
        <line
          key={p.placeId}
          className="intro-link"
          style={order(i)}
          pathLength={1}
          x1={p.x}
          y1={p.y}
          x2={cx}
          y2={cy}
        />
      ))}
      {pins.map((p, i) => {
        // 이름표: 핀 바로 옆(또는 위)에 붙는다.
        const tag =
          p.side === 'up'
            ? { x: p.x - TAG.w / 2, y: p.y - 13 - TAG.h }
            : { x: p.side === 'left' ? p.x - 13 - TAG.w : p.x + 13, y: p.y - TAG.h / 2 + p.dy };
        return (
          <g key={p.placeId} className="intro-pin" style={order(i)}>
            <circle cx={p.x} cy={p.y} r="17" className="halo" />
            <circle cx={p.x} cy={p.y} r="8" className="dot" />
            <g className={`intro-tag intro-tag-${p.side}`}>
              <rect x={tag.x} y={tag.y} width={TAG.w} height={TAG.h} rx="12" />
              <text className="school" x={tag.x + TAG.w / 2} y={tag.y + 17} textAnchor="middle">
                {p.short}
              </text>
              <text className="name" x={tag.x + TAG.w / 2} y={tag.y + 37} textAnchor="middle">
                {p.name}
              </text>
            </g>
          </g>
        );
      })}
      <g className="intro-billy" style={order(pins.length)}>
        <circle cx={cx} cy={cy} r="25" />
        <image href="/brand/billy-house.svg" x={cx - 15} y={cy - 13.5} width="30" height="25" />
      </g>
    </svg>
  );
}

export function IntroScenes() {
  const root = useReveal();
  return (
    <div className="intro" ref={root}>
      <section className="intro-scene" aria-labelledby="intro-what-title">
        <p className="intro-eyebrow" data-reveal>
          빌리가 하는 일
        </p>
        <h2 id="intro-what-title" data-reveal>
          잠깐 필요한 물건,
          <br />
          사지 말고 동네에서 빌려요
        </h2>
        <ol className="intro-features">
          <li data-reveal>
            <div className="intro-visual intro-visual-ask" aria-hidden="true">
              <img src={mascotAvatar} alt="" width="64" height="64" />
              <span className="intro-bubble">주말에 청소기 빌리고 싶어요</span>
            </div>
            <span className="intro-step">1</span>
            <h3>말로 부탁해요</h3>
            <p>AI 상담원 감탄이에게 전화하듯 말하면 돼요.</p>
          </li>
          <li data-reveal>
            <div className="intro-visual intro-visual-browse" aria-hidden="true">
              {[illustrations.cleaning, illustrations.tools, illustrations.travel].map((art, i) => (
                <img key={art.src} src={art.src} alt="" style={order(i)} />
              ))}
            </div>
            <span className="intro-step">2</span>
            <h3>둘러보고 예약해요</h3>
            <p>공공 물품과 이웃 물품을 한곳에서 골라요.</p>
          </li>
          <li data-reveal>
            <div className="intro-visual intro-visual-hub" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M12 22s7-6.2 7-12a7 7 0 0 0-14 0c0 5.8 7 12 7 12Z" />
                <circle cx="12" cy="10" r="2.6" />
              </svg>
              <span>가까운 캠퍼스 대여소</span>
            </div>
            <span className="intro-step">3</span>
            <h3>가까운 캠퍼스에서 받아요</h3>
            <p>집 근처 대학 캠퍼스 대여소에서 받고 돌려줘요.</p>
          </li>
        </ol>
      </section>
      <section className="intro-scene" aria-labelledby="intro-team-title">
        <p className="intro-eyebrow" data-reveal>
          만든 사람들
        </p>
        <h2 id="intro-team-title" data-reveal>
          성북구 다섯 대학 학생들이
          <br />
          함께 만들었어요
        </h2>
        <div className="intro-map-frame">
          <TeamMap />
        </div>
      </section>
    </div>
  );
}

/** /about: 홈의 '소개 다시 보기'가 여는 화면. */
export function AboutPage() {
  const { session } = useSession();
  return (
    <section className="about-page">
      <img className="about-logo" src="/brand/billy-logo.svg" alt="빌리" />
      <h1>
        우리 동네 공공 물품과 이웃의 물품을
        <br />
        한곳에서 찾아보세요
      </h1>
      <IntroScenes />
      <Link className="button" to={session ? '/' : '/entry'}>
        {session ? '홈으로 돌아가기' : '시작하기'}
      </Link>
    </section>
  );
}
