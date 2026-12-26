# 작업 이력 아카이브 (History Archive)

이 문서는 v2.0.8부터 v2.10.14까지 구현·검증된 기능의 상세 배경, 버전별 작업 이력, 기술적 의사결정, 보관용 로드맵을 영구 보존하기 위한 아카이브입니다. (기존 `docs/handoff.md` 내용은 2026-12-27 이 문서로 통합되었습니다.)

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

---

## 3. 버전별 작업 이력 요약 (v2.0.9 ~ v2.10.14)

| 버전 | 커밋 | 핵심 작업 요약 |
| :--- | :--- | :--- |
| **v2.0.9** | `882cdc7` | 광고 차단 모듈, 암호화 `service/t` 후킹, P2P 직접 CDN 우회 규칙 고도화 |
| **v2.1.0** | `32c628f` | 빌드 메타데이터(`buildId`), Windows 자동 업데이터 스크립트 구축 |
| **v2.2.0** | - | 팔로잉 목록 자동 펼치기 및 오프라인 채널 CSS 숨김 |
| **v2.3.x** | - | 플레이어 볼륨바 위 마우스 휠 음량 조절(5%) 및 치지직 스타일 볼륨 툴팁 |
| **v2.4.x** | - | 화면 정리(사이드바 단어 필터, 메뉴/탭 숨김) + 네이버 공지사항 아이콘 드롭다운 |
| **v2.5.x** | - | Toss 스타일 카드형 설정 UI 개편, dialog 접근성, 모달 배경 블러 제거 |
| **v2.6.x** | - | Chrome 사이드 패널 지원, 팝업 회귀 방지, 상단 탭 마우스 휠 가로 스크롤 |
| **v2.7.0** | `e201de1` | macOS 자동 업데이터 추가, GRID 우회 토글 분리(`czp-grid-bypass`) |
| **v2.8.0** | `600b9ba` | 홈 최상위(`/`) 추천 섹션(`추천콘텐츠`, `이런 채널도...`) 숨김 기능 추가 |
| **v2.8.1** | `88fca35` | 텍스트 제목이 없는 기본 아트워크(`pc_group_default.png`) 추천 묶음 숨김 보정 |
| **v2.8.2** | `0aa8490` | 팔로잉 채널 호버 미리보기 UI 구 올인원 개편 (제목 하단 이동, 방송 업타임 실시간 표시) |
| **v2.8.3** | `c7df2b7` | 호버 미리보기 방송 제목 크기 확대(15px bold) 및 방송 업타임을 제목 아래 행으로 재배치 |
| **v2.8.4** | `11e5a25` | 호버 미리보기 저지연 LL-HLS 트랙 우선 재생 및 Hls.js 저지연 옵션 튜닝 (스트림 딜레이 단축) |
| **v2.8.5** | `4692271` | 중복 latest 롤링 릴리스 생성 제거 및 업데이터 엔드포인트를 GitHub 공식 latest release로 단일화 |
| **v2.8.6** | `e28a4ff` | 패키지 번들 다이어트(403KB→256KB, 36.5% 감축), HLS 경량화, PNG 메타데이터 스트립, 코드 리팩토링 |
| **v2.9.0** | - | 채팅 모아보기(올인원 분할 패널+세션 캐시, Ctrl+Shift+K), 블라인드 챗 원문 복구(호버/상시) |
| **v2.9.1** | - | macOS 자동 업데이터 권한 격리 대응(표준 폴더 자동 탐색 폴백 및 사용자 경로 입력 지원) |
| **v2.9.2** | `3720ac3` | 채팅 모아보기 4대 버그 수정 (React 크래시 방지, 헤더 버튼 겹침/소실 해결, 채널 세션 복원) |
| **v2.9.3** | `80f35ee` | 모아보기 버튼 위치 표준화('채팅' 우측, 세로 3점 좌측) 및 고정핀/미션 헤더 오마운트 원천 방지 |
| **v2.9.4** | `e8b4994` | 헤더 탐색자 광범위 필터 제거 및 복원(과도한 fixed/popup 필터로 인한 버튼 미노출 완치) |
| **v2.9.5** | `f168b78` | 타이틀 기반 1열 헤더 탐색 및 우측 툴바 내 버튼 삽입 표준화(e스포츠 중계정보·3점 좌측 완벽 배치) |
| **v2.9.6** | `7fd0c22` | 승부예측/투표/모달 팝업 레이어 오마운트 원천 차단 및 중복 버튼 전수 제거 가드로 무한증식 결함 완치 |
| **v2.9.7** | `923796a` | 모아보기 패널 상단바 중복 ✕ 닫기 버튼 제거 및 '지우기' 버튼 맨 우측 단독 배치 |
| **v2.9.8** | `d2043db` | 영상 미송출(방종/오프라인) 상태에서도 채팅창 모아보기 패널, 헤더 버튼 및 옵저버 수집 완전 보장 |
| **v2.9.9** | `974efac` | 블라인드 채팅 원문 복구 결함 완치 (닉네임 오인식 방지, fiber.return 상향 탐색, 사후 블라인드 감지, 기본 활성화 및 클릭 고정) |
| **v2.9.10** | `7d5e070` | 방송 진입 시 페이지 응답 없음(프리징) 긴급 패치: 옵저버 속성 재귀 루프 차단, DOM 전수 탐색 제거 및 fiber 탐색 5단계 경량화 |
| **v2.9.11** | `3eb927a` | 미사용 클린봇 Fiber 추출 및 JSON 파싱 코드 전면 제거, 순수 DOM 텍스트 백업 기반 매니저 블라인드 복구로 단순화 및 경량화 |
| **v2.9.12** | `f744d6a` | 팔로잉 채널 호버 미리보기 3대 편의성 개선: 방송 카테고리 뱃지 노출, 뷰포트 하단/우측 짤림 방지 클램핑, 19금 방송 세션 쿠키 연동 및 전용 UI 배지/안내 |
| **v2.9.13** | - | 블라인드 채팅 원문 복구 치즈 후원(치트 후원) 오인식 결함 수정: 네이버 a11y 숨김 클래스(.blind) 오탐지 제거 및 텍스트 검증 강화 |
| **v2.9.14** | `4fc8ebe` | 라이브 타임머신(되감기) 구현: `live-playback-json-meta` 권한 플래그 조작(`tmp: true`, `timeMachine: true`), M3U8 chunklist 실시간 청크 누적 및 재작성, 좌우 방향키(`ArrowLeft`/`ArrowRight`) 5초 탐색 지원 |
| **v2.9.15** | `2151148` | 타임머신 M3U8 동기 누적 및 LL-HLS 결함 수정: XHR `responseText`/`response` 게터 내 동기 패치 보장(Hls.js 리스너 역전 완치), LL-HLS 미완료 `EXT-X-PART` 및 `PRELOAD-HINT` 보존, 마스터 플레이리스트 오탐지 방지 |
| **v2.9.16** | `3af57cc` | 타임머신 방향키 시크바 동기화 결함 완치: 20초 임계값(`POLICY_LIVE_EDGE_THRESHOLD_S`) 2초 단축 보정, `onLive`/`refinedCurrentTime` 게터 래핑으로 되감기 위치 보존, 방향키 입력 즉시 슬라이더 CSS/DOM 인라인 동기화 및 `timeupdate`/`seeking` 이벤트 전달, `live-detail` `timeMachineActive` 자동 주입 |
| **v2.9.17** | - | 타임머신 방향키 5초 단일 이동 및 볼륨바 오조작 결함 수정: `public/ad-skip.js` 내 키보드 이벤트 전파 차단(`stopPropagation`/`stopImmediatePropagation`)으로 치지직 기본 단축키 중복 호출(-10초 점프) 방지, 시크바 UI 동기화 대상을 프로그레스바 컨테이너로 엄격 한정하고 볼륨 조절바(`.pzp-pc__volume-slider`, `pzp-ui-slider--volume`) 오조작 원천 방지 |
| **v2.9.18** | `9bc8ebe` | 방송 간 이동 시 청크리스트 갭 누적 및 0초대 지연시간 버퍼링 결함 수정: streamKey 전체 경로 보존, 연속하지 않는 시퀀스(`startSeq > latestSeq + 1`) 감지 시 저장소 클린 리셋, SPA/히스토리 이동(`popstate`/`pushState`/`replaceState`/`hashchange`) 시 청크 캐시 즉시 비우기, `Object.prototype` 오염 제거 및 `onLive` 판정 임계값 5초 보정 |
| **v2.9.19** | - | 설정 화면 4대 카테고리 통합 및 아코디언 수납: 8개 분산 탭을 [시청 · 플레이어], [화면 · 사이드바], [채팅], [최적화 · 채널]로 통합 재배치, 11개 세부 슬라이더(사운드 컴프레서/비디오 필터) 및 채팅 제거 요소를 접이식 아코디언으로 수납하여 설정 복잡도 대폭 완화 |
| **v2.10.0** | `9e50deb` | 멀티뷰(메인 1 + 사이드 서브 3/5/7) 및 더블클릭 주 채널 전환 구현: `src/feature/multiview.ts` 및 `src/utils/multiviewLayout.ts` 추가, 사이드바 드래그·검색 추가, 서브 칸 `hls.js` 경량 재생 및 `stream.ts` p2pPath GRID 우회 연동, 더블클릭 시 메인 맞교환 + SPA(`pushState`/`popstate`) 소리·채팅 동시 전환 |
| **v2.10.1** | `4726aab` | 멀티뷰 3대 버그 수정: 토글 버튼 `title` 제거 및 PZP 네이티브 `.pzp-pc-setting-button` + `.pzp-button__tooltip` 규격 일치로 툴팁·자동숨김 통일, `1+3`↔`1+5`/`1+7` 배치 변경 시 새 `.czp-mv-empty`가 기존 `.czp-mv-cell`을 덮지 않도록 `z-index` 분리(`empty: 1`, `cell: 2`, `main: 3`) 및 `insertBefore` DOM 순서 보정 |
| **v2.10.2** | `fecb93a` | 멀티뷰 `+` 채널 추가 목록 보정: 팔로잉 목록 내 생방송 중인 채널만 추출(`findFollowingNav`, `getFollowingChannelItems`)하도록 제한하고, 프로필 위 `LIVE` 배지 `<span>` 대신 `[class*="_name_"]`에서 실제 스트리머 닉네임을 읽도록 수정 |
| **v2.10.3** | `acb546b` | 멀티뷰 파티 방송 목록 누락 및 타 방송 이동 시 화면 미노출 버그 수정: `+` 목록에서 `followings/live` API(`fetchFollowingLiveChannels`) 병행 조회로 파티(같이 보기)·접힌 팔로잉 방송까지 누락 없이 표시, `content.tsx`에 Navigation API(`navigatesuccess`)·`reconcile()` URL 변경 감지 및 `reconcileMultiview()` 분리 호스트 자동 종료 가드 추가 |
| **v2.10.4** | `48a37ef` | 멀티뷰 더블클릭 메인 전환 깜빡임 제거: 전환 직전 메인/서브 마지막 프레임을 스냅샷 캡처해 메인 `czp-mv-swap-cover`(loadeddata 시 180ms 페이드아웃) 및 강등 서브 `video.poster`로 유지하고, `isSwapping` 중 `MutationObserver` + `czp-mv-swapping` 가드로 호스트 교체 즉시 무손실 재부착 |
| **v2.10.5** | `6adb28a` | 멀티뷰 더블클릭 전환 잔여 렉 완화 시도: `canvas` 직접 커버(`.czp-mv-sub-cover`), `moveBefore`, `live-detail` 사전 조회 추가 |
| **v2.10.6** | `3a9e387` | 멀티뷰 전환 코드 경량 정리: 체감 이득이 미미한 `.czp-mv-sub-cover`·`moveBefore` 보일러플레이트 제거 후 `poster` 구조로 단순화하고, `live-detail` 병렬 사전 조회만 유지 |
| **v2.10.7** | `ccabc60` | 멀티뷰 `+` 채널 추가 목록 UI 확대(3안): 팝오버 폭 `390px`·목록 높이 `290px`·2열 그리드·28px 프로필·다크 스크롤바 적용 및 `1+3`/`1+5`/`1+7` 가장자리 잘림 방지(`align-left`/`align-right`/`up`) |
| **v2.10.8** | `18b5e45` | 외부 임베드 클립 휠 음량 조절 지원: `embed-wheel.js` 정적 IIFE 번들(`*://chzzk.naver.com/embed/*`, `*://chzzk.naver.com/clips/*`, `all_frames: true`) 추가로 타 사이트 iframe 내 동적 import 차단 없이 `wheelVolume.ts` 구동 및 음소거 버튼·클립 컨테이너 폴백 선택자 보강 |
| **v2.10.9** | `d44c269` | 클립/임베드 음량 노멀라이제이션(`_solLoudness`) 비율 보정: 슬라이더 UI 비율(`readSliderUiFraction`) 대비 실제 `video.volume` 스케일을 추적해 마우스 최대(예: 65%)에서 100%로 일치시키고 슬라이더 핸들 UI 바 이탈 차단 |
| **v2.10.10** | `d397229` | `wheelVolume` 절반(50%)에서 100%로 오인되던 버그 수정: HTML5 `<input class="pzp-ui-slider__aria-range" max="1">`의 기본 `step=1`로 0.5 이상이 `"1"`로 양자화되는 문제를 회피해 `.pzp-ui-slider__handler-wrap` 위치(`%`)와 `aria-valuenow`만 읽도록 `readSliderUiFraction()` 수정 |
| **v2.10.11** | `010c0cd` | 채널 홈 오프라인 방송창 이동 버튼 추가: 방송 중이 아닌 채널 홈(`chzzk.naver.com/<channelId>`) 팔로우 버튼 옆에 현재 탭으로 `/live/<channelId>`로 이동하는 `방송창 이동` 버튼 추가 (`OFFLINE_LIVE_BUTTON_ENABLE`, 기본 ON, `liveNewTab` 예외 처리 포함) |
| **v2.10.12** | `1a8394c` | 오프라인 방송창 이동 버튼 위치 조정: 팔로우 옆 같은 줄 대신 액션 행을 `flex-wrap`으로 전환하고 다음 줄(`#czp-offline-live-btn-row`)의 `구독 선물` 버튼 아래 우측 정렬로 배치 |
| **v2.10.13** | `a700023` | 오프라인 방송창 이동 버튼 줄바꿈 부작용 수정: CHZZK 프로필 flex 컨테이너에 `flex-wrap: wrap`을 걸지 않고 `position: absolute`로 `구독 선물` 버튼 바로 아래(8px 간격, 우측 끝 정렬)에 고정 배치 및 `ResizeObserver`/`resize` 추종 |
| **v2.10.14** | - | 오디오 압축 자동 활성화 버그 수정 및 명칭 통일 + 팔로우 자동 새로고침 30초 조정: 방송 이동/비디오 교체 시 이전 `active=true`만 남아 새 `<video>`에 그래프가 연결되지 않던 문제 해결(`isAudioCompressorActiveForCurrentVideo`, `loadeddata`/`play` 재연결, `suspended` capture 제스처 resume), 설정 화면의 `사운드 압축`/`사운드 압축기` 문구를 `오디오 압축`으로 통일, 팔로우 채널 자동 새로고침 주기를 10초→30초로 변경 및 설정 변경 즉시 반영 |

---

## 4. v2.8.0 ~ v2.9.0 주요 구현 상세

- **채팅 모아보기 (`src/feature/chatCollector.ts`, `src/utils/chatCollectorStore.ts`)**:
  - 올인원 1.5.1의 상단 분할 패널(Split View) UI 계승: 상단에 모아보기 창, 하단에 실시간 전체 채팅 동시 노출.
  - 마우스 드래그 실시간 높이 조절 바(100px~600px) 및 `chrome.storage.local` 저장.
  - 치지직 채팅 헤더에 원클릭 토글 아이콘 주입 및 단축키 `Ctrl+Shift+K` (Mac `Cmd+Shift+K`) 지원 (`live_chatting_header_container` 형제 레벨 삽입, 28x28px 인라인 크기, React 리렌더링 대비 1초 주기 재부착 가드).
  - `sessionStorage` 기반 채널별 격리 저장(`czp_collected_chats_<channelId>`): 채널 이동 후 복귀 시 수집 내역 복원, 채널당 최대 200개 FIFO 큐, 탭/브라우저 종료 시 자동 정리.
  - 필터 대상: 스트리머(기본 ON), 매니저(기본 ON, `userRoleCode`·뱃지 키워드·DOM 이미지 폴백 감지), 치즈/후원(기본 ON), 지정 시청자 닉네임 태그 목록.
  - `public/inject.js`(MAIN world)에서 React Fiber 메시지 메타데이터(`role`, `donation`, `originalContent`, `msgId`)를 DOM 속성(`data-czp-*`)으로 선행 각인.
- **블라인드 채팅 원문 복구 (`src/feature/blindRestore.ts`)**:
  - React Fiber `originalContent` 및 DOM 렌더링 즉시 원문 인메모리 맵(최대 2,000개) 백업.
  - 모드: 호버 툴팁(`hover`, 기본) / 항상 원문 치환(`always`), `[원문]` 접두어 및 `czp-blinded-restored` 스타일 적용, 기존 `czp-blind-remover`와 충돌 방지 가드.
- **설정 모달 Toss 카드 UI 개편 (`src/components/chatCollector/ChatCollectorSettings.tsx`, `src/App.tsx`)**:
  - '채팅' 탭 상단에 채팅 모아보기 카드 및 블라인드 챗 원문 복구 설정 추가.
- **번들 다이어트 및 코드 리팩토링 (v2.8.6)**:
  - PNG 아이콘 4종 메타데이터(`caBX`) 제거(222KB → 18.4KB), 미사용 `favicon.ico`·`vite.svg`·`vite-plugin-svgr` 제거.
  - `hls.light.mjs` 적용(`vendor-hls` 523KB → 341KB), 차단 스트리머 필터 공통화(`src/feature/block.ts`), 레거시 선택자 및 미참조 이미지 정리.
  - 최종 산출물: `dist` 1.3MB → 852KB (-34.5%), 배포 ZIP 403KB → 256KB (-36.5%).
- **홈 추천 섹션 숨김 (`src/feature/layoutCleanup.ts`, v2.8.0~v2.8.1)**:
  - `#layout-body` 아래 `추천콘텐츠`·`이런 채널도 마음에 드실 거예요!` 및 기본 아트워크(`pc_group_default.png`) 수동 추천 그룹 숨김(커스텀 대회/이벤트 배너 보존), `data-czp-layout-hidden="true"` + 전용 `<style>`로 옵저버 루프 방지.
- **릴리스 배포 단일화 (v2.8.5)**:
  - 중복 `latest` 롤링 릴리스 제거, Windows/macOS 업데이터(`update-extension.ps1`, `update-extension.sh`)가 GitHub 공식 `releases/latest`를 직접 참조하도록 표준화.

---

## 5. 보관용 로드맵 및 제외 항목 (기존 handoff.md 이관)

- **보관용 예정 작업 (TODO)**:
  1. 채팅 필터 구현: 키워드·정규식 차단, 닉네임 필터 (`reference/` 채팅 세부 옵션 참고)
  2. 사이드바 폴더 (채널 그룹화): 올인원 1.5.1 즐겨찾기 그룹/폴더 기능 이식
  3. 데스크톱 방송 알림: 백그라운드 서비스 워커 기반 팔로우 방송 시작 알림
  4. 미완료 실사이트 검증 체크리스트: 맥북 PiP 전환 시 메인 화면 트랙패드 스크롤(`scrollRestore.ts`), 자동 통나무 수집(다중 탭 1개 수집·재생 중 가드), 녹화(WebM 10초)·스크린샷 단축키(`Ctrl+Shift+S`), Windows v2.8.1 홈 추천 묶음 숨김 시각 확인
- **제외 합의 기능**: GC 모니터, 정적 로고 고정, 설정 테마·확대, 초기 가이드, 셀렉터 피커, 실험실 기능.
- **저장소 비고**: `https://github.com/Yeonjaewoo/chzzk-plus-personal` (비공개 개인 포크 유지).
