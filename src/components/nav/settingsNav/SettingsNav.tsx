import { useEffect, useRef, useState, type ReactNode } from 'react';
import './SettingsNav.css';

export interface SettingsNavItem {
  id: string;
  label: string;
}

interface SettingsNavProps {
  items: SettingsNavItem[];
  scrollContainerRef: React.RefObject<HTMLElement>;
  title?: string;
  brandName?: string;
  brandTagline?: string;
  footer?: ReactNode;
}

const NAV_ICONS: Record<string, ReactNode> = {
  'section-player': (
    <>
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="m10 9 5 3-5 3z" />
    </>
  ),
  'section-screen': (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M9 4v16" />
      <path d="M14 9h4M14 14h4" />
    </>
  ),
  'section-chat': (
    <>
      <path d="M4 5h16v11H9l-5 4z" />
      <path d="M8 9h8M8 12h5" />
    </>
  ),
  'section-system': (
    <>
      <path d="M12 3 4.5 6v5.5c0 4.4 3.1 7.8 7.5 9.5 4.4-1.7 7.5-5.1 7.5-9.5V6z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  'section-sidebar': (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3" />
      <path d="M9 4v16" />
    </>
  ),
  'section-cleanup': (
    <>
      <path d="M4 7h16M4 12h10M4 17h7" />
      <path d="m16.5 15 2 2 3-3" />
    </>
  ),
  'section-channel': (
    <>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20a7 7 0 0 1 14 0" />
    </>
  ),
  'section-live': (
    <>
      <circle cx="12" cy="12" r="2" />
      <path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9" />
      <path d="M4.8 4.8a10 10 0 0 0 0 14.4M19.2 4.8a10 10 0 0 1 0 14.4" />
    </>
  ),
  'section-ads': (
    <>
      <path d="M12 3 4.5 6v5.5c0 4.4 3.1 7.8 7.5 9.5 4.4-1.7 7.5-5.1 7.5-9.5V6z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  'section-etc': (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4" />
    </>
  ),
};

/**
 * 좌측 TOC(목차) 네비게이션.
 * - 클릭 시 해당 섹션으로 즉시 스크롤 이동(jump)
 * - 우측 스크롤 영역을 IntersectionObserver로 관찰하여
 *   현재 보이는 섹션에 맞춰 active 상태를 자동으로 갱신
 */
function SettingsNav({
  items,
  scrollContainerRef,
  title = '설정 메뉴',
  brandName = '치즈 플러스',
  brandTagline = 'CHZZK PLUS',
  footer,
}: SettingsNavProps) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? '');
  const navRef = useRef<HTMLElement>(null);
  // 클릭으로 직접 이동 중일 때는 옵저버가 활성 상태를 덮어쓰지 않도록 잠시 잠금
  const isClickScrolling = useRef(false);
  const clickScrollTimeout = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const sections = items.map(item => document.getElementById(item.id)).filter((el): el is HTMLElement => el !== null);

    if (sections.length === 0) return;

    // 섹션 경계가 바뀔 때마다 컨테이너 상단에 가장 가까운 섹션을 active로 판단한다.
    // (이전 섹션이 1~2px 남아 있어도 새 섹션으로 넘어가도록 위치를 직접 비교)
    const updateActive = () => {
      if (isClickScrolling.current) return;

      const containerTop = container.getBoundingClientRect().top;
      const atBottom = container.scrollTop + container.clientHeight >= container.scrollHeight - 8;

      if (atBottom) {
        const lastId = items[items.length - 1]?.id;
        if (lastId) setActiveId(lastId);
        return;
      }

      let nextId = items[0]?.id ?? '';

      for (const section of sections) {
        if (section.getBoundingClientRect().top - containerTop > 24) break;
        nextId = section.id;
      }

      setActiveId(nextId);
    };

    const observer = new IntersectionObserver(updateActive, {
      root: container,
      // 상단 근처에서 섹션이 바뀌도록 관찰 범위를 컨테이너 위쪽 30%로 제한
      rootMargin: '0px 0px -70% 0px',
      threshold: [0, 0.1, 0.5, 1],
    });

    sections.forEach(section => observer.observe(section));

    return () => observer.disconnect();
  }, [items, scrollContainerRef]);

  useEffect(
    () => () => {
      if (clickScrollTimeout.current) clearTimeout(clickScrollTimeout.current);
    },
    [],
  );

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    /**
     * 사이드 패널의 가로 탭은 세로 휠을 가로 스크롤로 바꿔야 끝쪽 카테고리를
     * 볼 수 있다. 실제로 넘치는 가로 탭일 때만 처리하고, 트랙패드 가로
     * 제스처와 Ctrl/Meta+휠(확대)은 브라우저 기본 동작을 유지한다.
     */
    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      if (nav.scrollWidth <= nav.clientWidth) return;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;

      const delta =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? event.deltaY * 16
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? event.deltaY * nav.clientWidth
            : event.deltaY;

      if (delta === 0) return;

      const maxScrollLeft = nav.scrollWidth - nav.clientWidth;
      const nextScrollLeft = Math.max(0, Math.min(maxScrollLeft, nav.scrollLeft + delta));

      // 이미 끝에 닿았으면 preventDefault 하지 않아 다른 기본 동작을 막지 않는다.
      if (nextScrollLeft === nav.scrollLeft) return;

      nav.scrollLeft = nextScrollLeft;
      event.preventDefault();
    };

    nav.addEventListener('wheel', handleWheel, { passive: false });
    return () => nav.removeEventListener('wheel', handleWheel);
  }, []);

  const handleClick = (id: string) => {
    const container = scrollContainerRef.current;
    const target = document.getElementById(id);
    if (!container || !target) return;

    isClickScrolling.current = true;
    setActiveId(id);

    target.scrollIntoView({ behavior: 'auto', block: 'start' });

    if (clickScrollTimeout.current) clearTimeout(clickScrollTimeout.current);
    clickScrollTimeout.current = setTimeout(() => {
      isClickScrolling.current = false;
    }, 150);
  };

  return (
    <nav ref={navRef} className="settings-nav" aria-label={title}>
      <div className="settings-nav-brand">
        <span className="settings-nav-mark" aria-hidden>
          <svg viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect width="28" height="28" rx="9" fill="currentColor" />
            <path d="M6 11.8 21 5.5l4 5.2V21a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V11.8Z" fill="#101113" />
            <circle cx="11" cy="17" r="1.4" fill="currentColor" />
            <circle cx="16" cy="19" r="1.1" fill="currentColor" />
            <circle cx="18" cy="14" r="1.2" fill="currentColor" />
          </svg>
        </span>
        <span className="settings-nav-brand-copy">
          <strong>{brandName}</strong>
          <span>{brandTagline}</span>
        </span>
      </div>

      <p className="settings-nav-label">{title}</p>
      <ul className="settings-nav-list">
        {items.map(item => (
          <li key={item.id}>
            <button
              type="button"
              className={`settings-nav-item${item.id === activeId ? ' active' : ''}`}
              onClick={() => handleClick(item.id)}
              aria-current={item.id === activeId ? 'page' : undefined}
            >
              <svg
                className="settings-nav-icon"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                {NAV_ICONS[item.id] ?? NAV_ICONS['section-etc']}
              </svg>
              <span>{item.label}</span>
            </button>
          </li>
        ))}
      </ul>

      {footer ? <div className="settings-nav-footer">{footer}</div> : null}
    </nav>
  );
}

export default SettingsNav;
