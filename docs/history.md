# 작업 이력 아카이브 (History Archive)

이 문서는 v2.0.8부터 v2.7.0까지 구현 및 검증이 완료된 기능들의 상세 배경, 기술적 의사결정, 트러블슈팅 기록을 영구 보존하기 위한 아카이브입니다.  
현재 진행 중인 작업과 인계 사항은 [`docs/handoff.md`](file:///Users/choiwoojae/Documents/치지직%20올인원/docs/handoff.md)를 참고하세요.

---

## 1. 과거 릴리스 및 아키텍처 상세

### 1-1. 릴리스 zip 자동화 (`.github/workflows/build-release.yml`)
- `main`에 코드가 푸시되면 GitHub Actions가 `yarn test` → `yarn build`를 실행하고 `dist` 내용을 `chzzk-plus-extension.zip`으로 패키징.
- **버전 릴리스** `v<version>`을 만들고, 본문에 `scripts/releaseNotes.ts`가 추출한 변경 사항을 삽입. 같은 버전을 다시 빌드하면 태그와 릴리스 자산을 최신 커밋으로 갱신.
- **롤링 릴리스** `latest`는 자동 업데이터가 내려받는 고정 주소로, 매 빌드마다 갱신되며 "이번 빌드 변경"과 "버전 전체 변경"을 함께 수록.
- 고정 다운로드 주소: `https://github.com/Yeonjaewoo/chzzk-plus-personal/releases/download/latest/chzzk-plus-extension.zip`
- 버전 릴리스 및 `latest` 릴리스 모두 zip과 함께 `update-extension.ps1`, `update-extension.cmd`, `update-extension-macos.zip`을 첨부.
- 커밋 본문의 bullet 목록이 릴리스 노트의 상세 설명으로 자동 렌더링되므로, 사용자 대상 변경점은 "무엇이/왜/어떻게"를 커밋 본문에 기록.

### 1-2. 자동 업데이트 시스템 (v2.1.0)
- `scripts/buildInfo.ts`가 빌드마다 `dist/build-info.json`을 생성 (`version`, `buildId`, `builtAt`, `commit` 기록).
- `buildId`는 `<version>+<shortSha>.<UTC timestamp>.run<runId>.<attempt>` 형식으로 고유성 보장.
- `src/background.ts`에서 `chrome.alarms`를 통해 1분마다 `build-info.json`을 `cache: no-store`로 확인.
- 디스크의 `buildId`가 실행 중인 버전과 다르면 `chrome.runtime.reload()`로 확장 자동 재로드 (무한 재로드 방지: 최대 2회 제한).
- 자동 재로드 후 `czp-update-pending` 플래그 및 배지 `↑` 표시. 치지직 탭 재접속 시 배지 해제.
- **Windows 업데이터 (`update-extension.ps1`, `.cmd`)**:
  - Chrome/Edge/Whale의 `Preferences`에서 언팩 설치(`location=4`) 폴더 자동 탐지.
  - `%LOCALAPPDATA%\CheesePlusUpdater\backups`에 최근 5개 백업 보관 후 `robocopy /MIR`로 교체.
  - 소스 저장소 루트(`.git`/`src`) 대상 실행 실수 차단.

### 1-3. 광고 차단 및 1080p GRID 우회 (`public/ad-skip.js`)
- **MAIN World 정적 주입**: `document_start`, `all_frames`. 빌드 스크립트(`scripts/mainWorldContentScript.ts`)가 `dist/manifest.json`에 직접 등록하여 페이지의 첫 스크립트보다 먼저 후킹 설치.
- `fetch`, `XMLHttpRequest`, `JSON.parse`, `Response.prototype.json` 후킹.
- **차단 대상**: 배너, Veta 전체 API(`gfp|call|vas|openrtb`), `ad-polling` 스텁, `display-status`, `my-info` 광고 플래그 제거.
- **암호화 `service/t` 후킹**: `crypto.subtle.decrypt`를 가로채 `gfp-tunnel-response-v1`(AES-GCM, AAD 40바이트) 평문 복호화 직후 광고/GRID 재작성.
- **GRID(P2P) 우회**:
  - `livePlaybackJson` 내 `p2pPath`의 `cdn_url`(URL-safe base64)을 디코딩하여 `pstatic.net`/`navercdn.com` 직접 CDN 주소로 교체.
  - `max-bitrate` 제한 제거, `meta.p2p=false`, `p2pQuality=[]`, `dab=false` 설정.
  - `PLAYABLE_LOW_RESOLUTION` 상태를 `PLAYABLE`로 승격하고 `trafficThrottling=-1` 복구.
- **광고 영상 스킵**: IMA 광고 컨테이너 감지 시 음소거 + 16배속 + 재생 종료 지점으로 스킵 처리.
- **진단 도구**: 콘솔에서 `window.__czpDiagnose()` 호출 시 최근 재생 응답 원본과 우회 통계 JSON 반환.

### 1-4. 녹화 및 스크린샷 (`src/feature/recordCapture.ts`)
- 플레이어 컨트롤 바에 녹화 및 캡처 버튼 주입 (`src/page/live.ts`, `src/page/video.ts`).
- **녹화 (`RecordButton`)**: `findMainVideo()`로 영상 선택 후 `captureStream()` → `MediaRecorder` (WebM 형식, 1초 타임슬라이스).
- **캡처 (`CaptureButton`)**: Video 프레임을 Canvas에 복사하여 PNG 추출. 저장 방식은 파일 다운로드 / 클립보드 복사 / 둘 다 지원 (단축키 `Ctrl+Shift+S` / Mac `Cmd+Shift+S`).
- `unmountReactElement()`를 통해 컴포넌트 언마운트 시 MediaStream 트랙 및 리스너 누수 방지.

### 1-5. 자동 통나무 수집 (`src/feature/powerCollect.ts`)
- **다중 탭 리더 선출**: `chrome.storage.local` 임대(lease, 45초 유효, 15초 주기 갱신) 메커니즘으로 여러 탭 중 단 1개 탭만 수집 실행.
- **실제 재생 조건 가드**: `isLivePage()` + 비디오가 실제 `playing`(paused=false, ended=false, readyState >= 2) 상태일 때만 수집 API 및 버튼 클릭 트리거.
- `powerDom.ts`를 통해 채팅창 수령 버튼(통나무/파워/claim 등) 감지 및 3초 쿨다운 적용.

### 1-6. 시작 화질 고정 (`src/qualityLoader.ts`, `src/feature/qualityFix.ts`)
- 치지직 플레이어가 초기화 시 localStorage `live-player-video-track` 값을 복원하는 동작 이용.
- 합성 클릭은 `event.isTrusted === false` 방어로 차단되므로, `document_start` 시점에 브라우저 저장소 값을 사전 주입하는 방식 채택.
- 선호 화질(기본 1080p) 설정 및 기능 비활성화 시 기존 값 자동 백업/복원 지원.

### 1-7. 팔로잉 목록 정리 (`src/feature/followingList.ts`)
- 사이드바 팔로잉 목록 자동 '더보기' 클릭 및 오프라인 채널 `data-czp-offline="true"` 속성 부여 후 CSS 숨김 처리.
- DOM에서 요소를 삭제하지 않고 CSS로만 숨겨 기존 즐겨찾기 정렬과 알림 동작 영향 없음.
- 사이드바 변경 감지 MutationObserver(50ms 디바운스) 적용.

### 1-8. 마우스 휠 음량 조절 (`src/feature/wheelVolume.ts`)
- 플레이어 전체가 아닌 **왼쪽 하단 볼륨 컨트롤 영역 위에서만** 동작하도록 제한하여 페이지 스크롤 간섭 방지.
- `deltaY` 누적(100px당 5%) 조절 및 네이티브 스타일의 볼륨 퍼센트(%) 툴팁을 전체화면 최상위 컨테이너에 표시 (900ms 자동 소멸).

### 1-9. 설정 UI 개편 (v2.5.0 ~ v2.5.1)
- Toss 스타일의 카드형 UI 및 `--czp-*` 토큰 기반 디자인 적용 (`App.tsx`, `App.css`).
- 모달 열림 시 `role="dialog"` 접근성 및 Escape/외부 클릭 닫기 처리.
- v2.5.1: 배경 블러(`backdrop-filter: blur`) 제거하여 뒤 화면 가독성 유지.

### 1-10. Chrome 사이드 패널 지원 (v2.6.0 ~ v2.6.2)
- Manifest V3 `sidePanel` API 연동 및 상단 "크롬 패널에서 열기" 버튼 추가.
- 서비스 워커 시작 시 `openPanelOnActionClick: false`를 지정하여 툴바 아이콘 클릭 시 팝업이 유지되도록 회귀 방지.
- 반응형 쿼리 추가(가로 탭 휠 스크롤 지원 및 팝업 크기 왜곡 방지).

### 1-11. macOS 자동 업데이터 및 GRID 분기 (v2.7.0)
- `scripts/update-extension.sh` 및 `.command` 추가 (`update-extension-macos.zip`).
- Chrome, Edge, Whale 프로필 디렉토리 내 언팩 확장 프로그램 탐지 및 `rsync` 교체.
- `GRID_BYPASS_ENABLE`(`czp-grid-bypass`) 토글을 광고 차단과 분리하여, Mac 등 그리드가 불필요한 환경에서 선택적으로 P2P 우회만 비활성화할 수 있도록 개선.

---

## 2. 과거 실측 조사 기록 (2026-10-26, macOS 크롬)
- 플레이어 아키텍처: React 기반 MSE(HLS) 플레이어로, 구버전의 Vuex `$store.dispatch("selectVideoTrack")`는 완전 동작 불가 확인.
- HLS 스트림: `livecloud.pstatic.net`을 통해 1080p, 720p, 480p, 360p 제공.
- 광고 SDK: Veta(`nam.veta.naver.com`, `siape.veta.naver.com`) 및 Google IMA(`imasdk.googleapis.com`) 공존 확인.
- 시작 화질: `localStorage.getItem('live-player-video-track')`에 `{ label, width, height }` 주입으로 강제 제어 가능 입증.
