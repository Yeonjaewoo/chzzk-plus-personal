# 치즈 플러스 (Cheese Plus) 개발 현황 요약

## 1. 프로젝트 기본

- **이름**: 치즈 플러스 (Cheese Plus) — 치지직 웹 확장 Chrome 확장 프로그램
- **저장소**: `Yeonjaewoo/chzzk-plus-personal` (private), 포크 기준 업스트림 `kyechan99/chzzk-plus` v2.0.8
- **확장 버전**: 2.8.3 (manifest.json / package.json)
- **Manifest**: Chrome Manifest V3
- **라이선스**: MIT (원작자 표기 유지)

## 2. 기술 스택

- **언어/프레임워크**: TypeScript, React 18, React DOM
- **빌드**: Vite 4.5 + CRXJS Vite Plugin 2.0 beta + `@vitejs/plugin-react-swc`
- **테스트**: Vitest 0.34 + jsdom 22 (167개 테스트)
- **린트/포맷**: ESLint 8 + typescript-eslint + prettier 3 (max-warnings 0)
- **패키지 매니저**: yarn 1.22.22
- **기타 의존성**: hls.js, @types/chrome, vite-plugin-svgr
- **Node**: 24 (CI) / 26 (로컬, localStorage 스텁 필요)

## 3. 개발 규칙 (준수)

- **Manifest V3**: `manifest.json` 권한·host permission·content script·web-accessible resource 변경은 최소 권한 원칙 검토.
- **idempotent 초기화**: `content.tsx` / `feature/` / `page/` 는 여러 번 실행되어도 중복 DOM·listener·observer 금지. SPA 전환/unmount 시 timer/observer 정리.
- **MutationObserver 범위**: 채팅처럼 자주 바뀌는 DOM엔 전체 DOM 재탐색 금지, debounce/throttle 사용.
- **chrome.storage 키/기본값**: 기존 사용자 데이터 보존. background.ts 기본값, 설정 UI, 기능 사용처 3곳 동시 갱신.
- **main world 경계**: `public/inject.js` / `public/ad-skip.js` 는 MAIN world; 페이지 데이터 신뢰 금지, postMessage 최소화.
- **DOM selector 견고성**: 대상 페이지/상태 없을 때 안전 종료, 지연 렌더링 고려.
- **설정 저장**: `chrome.storage` sync/local 키 통일, 새로고침 배너(`*`) 표시.
- **버전 관리**: Conventional Commit, 버전 릴리스는 `v<version>` 태그 + GitHub Actions 자동 빌드/zip.
- **검증**: `yarn test` → `yarn lint` → `yarn build` 통과 필수, DOM 회귀는 jsdom 테스트 추가.
- **보안**: 시크릿/개인정보는 모델로 전송 금지, 외부 전송 최소화.

## 4. 구현 완료 기능

1. **광고 차단 + GRID 우회** (`public/ad-skip.js`, `src/adSkipLoader.ts`) — fetch/XHR/JSON.parse 후킹, Veta·IMA 광고 skip, P2P→직접 CDN, 터널 복호화. 토글 분리(`czp-grid-bypass`).
2. **자동 통나무 수집** (`src/feature/powerCollect.ts`) — API claim + 버튼 클릭, 다중 탭 lease 리더, 재생 중에만 수집.
3. **녹화·스크린샷** (`src/feature/recordCapture.ts`) — MediaRecorder WebM, PNG 캡처, 클립보드/파일, `Ctrl+Shift+S`.
4. **시작 화질 고정** (`src/qualityLoader.ts`, `src/feature/qualityFix.ts`) — localStorage `live-player-video-track` 사전 주입.
5. **마우스 휠 음량 조절** (`src/feature/wheelVolume.ts`) — 볼륨바 위에서만, 5% 단위, 볼륨 퍼센트 툴팁.
6. **Chrome 사이드 패널 설정** (`src/utils/sidePanel.ts`) — 팝업/사이드 패널, 휠 가로 스크롤.
7. **화면 정리** (`src/feature/layoutCleanup.ts`) — 사이드바 단어 필터, 기본 메뉴/헤더 탭/헤더 버튼 숨김, **홈 추천 섹션 숨김** (추천 콘텐츠 묶음 + 이런 채널도), 공지사항 아이콘.
8. **팔로잉 목록 정리** (`src/feature/followingList.ts`) — 자동 펼침, 오프라인 채널 숨김.
9. **macOS/Windows 자동 업데이트** (`scripts/update-extension.*`) + **GRID 우회 토글**.
10. **설정 UI 개편** — Toss 스타일, 사이드바 내비, 모달 Escape/바깥 클릭.
11. **자동 통나무·녹화·스크린샷·화질 고정·팔로잉·휠 볼륨·화면 정리 Windows 실사용 검증** (일부 완료).

## 5. 미완성/예정 작업

- **채팅 필터** (다음 1순위) — 금칙어·패턴 기반 채팅 숨김.
- **사이드바 폴더** — 팔로잉 채널 폴더 그룹화.
- **데스크톱 알림** — 방송 시작·채팅 알림.
- **시작 화질 재생 중 자동 재적용** (현재 시작 시점만).
- **자동 통나무 확장** — A의 본방 우선, 수집 통계, 초기화 주기.
- **녹화·스크린샷·자동 통나무 실사이트 검증** (절차 7-1/7-2).
- **홈 추천 섹션 육안 확인** — 기본 아트워크(`pc_group_default.png`) 그룹 DOM 판별 구현됨, 노출 조건 충족 시 확인 필요.
- **Windows 자동 업데이트 실사용 검증**, **macOS 자동 업데이터 Finder 더블클릭 검증**.

## 6. 릴리스/배포

- GitHub Actions (`build-release.yml`) — `main` 푸시 시 `yarn test` → `yarn build` → `latest` + `v<version>` 릴리스 zip.
- 자동 업데이터: 빌드마다 `build-info.json` 비교, 1분 주기 재로드.
- 고정 다운로드: `https://github.com/Yeonjaewoo/chzzk-plus-personal/releases/download/latest/chzzk-plus-extension.zip`
