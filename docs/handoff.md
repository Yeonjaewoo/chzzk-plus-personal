# 작업 인계 노트 (Handoff)

새 세션/새 PC에서 이어서 작업할 때 이 파일부터 읽는다.
최종 갱신: 2026-10-30

## 1. 프로젝트

- 치지직 플러스(`cheese-plus`) 개인 포크. **비배포·개인용**.
- 저장소: `https://github.com/Yeonjaewoo/chzzk-plus-personal` (**private**)
- `origin` = 내 저장소, `upstream` = `kyechan99/chzzk-plus` (MIT, 원작자 표기 유지)
- 기준 버전: 업스트림 v2.0.8 (`fb3f219`)
- 현재 버전: v2.8.1 (홈 추천 콘텐츠 묶음 숨김 보정)

## 2. 확정 요구사항

| 우선순위   | 기능                                    | 상태                                |
| ---------- | --------------------------------------- | ----------------------------------- |
| 절대 1순위 | 광고 차단                               | 구현 완료, Windows 실사용 확인      |
| 절대 1순위 | 그리드 우회 (Windows 1080p)             | 구현 완료, Windows 실사용 확인      |
| 필수       | 자동 통나무 수집                        | 구현 완료, 실사이트 검증 대기       |
| 필수       | 녹화                                    | 구현 완료, 실사이트 검증 대기       |
| 필수       | 스크린샷                                | 구현 완료, 실사이트 검증 대기       |
| 추가 1순위 | 시작 화질 고정                          | 구현 완료, 확장 설치 상태 확인 대기 |
| 추가 1순위 | 마우스 휠 음량 조절                     | 구현 완료, Windows 실사용 확인      |
| 추가 1순위 | Chrome 사이드 패널                      | 구현 완료, Windows 실사용 검증 대기 |
| 추가 1순위 | 화면 정리 (사이드바·헤더·홈 추천 숨김)  | 구현 완료, Windows 실사용 검증 대기 |
| 추가 1순위 | 공지사항 아이콘                         | 구현 완료, Windows 실사용 검증 대기 |
| 추가 1순위 | 채팅 필터, 사이드바 폴더, 데스크톱 알림 | 예정                                |

버릴 것: GC 모니터, 정적 로고 고정, 설정 테마·확대, 초기 가이드, 셀렉터 피커, 실험실 기능.

## 3. 완료된 작업

| 커밋      | 내용                                              |
| --------- | ------------------------------------------------- |
| `b63e850` | 포크 기준선 + 개인 문서                           |
| `d041ba3` | 광고 차단 모듈 + Windows 설치 문서                |
| `f8763cf` | Veta 전체 차단 + Windows GRID 진단 수집기         |
| `bf2776a` | 녹화·스크린샷 버튼 재활성화                       |
| `39eebdd` | 자동 통나무 다중 탭 리더·재생 조건 적용           |
| `1b24d2b` | 시작 화질 고정 (localStorage 사전 주입)           |
| `2034978` | 화질 고정 문서·검증 절차                          |
| `7731ace` | GitHub Actions 릴리스 zip 자동화                  |
| `882cdc7` | 광고·GRID 재작성 고도화 (v2.0.9)                  |
| `d2512d4` | v2.0.9 Windows 검증 문서 갱신                     |
| `32c628f` | 버전별 릴리스 노트 자동 생성                      |
| (v2.1.0)  | 빌드 메타데이터 + Windows 자동 업데이터           |
| (v2.2.0)  | 팔로잉 목록 자동 펼침·오프라인 숨김               |
| (v2.3.0)  | 플레이어 마우스 휠 음량 조절                      |
| (v2.3.1)  | 치지직 기본 스타일 볼륨 퍼센트 툴팁               |
| (v2.4.0)  | 화면 정리 + 공지사항 아이콘                       |
| (v2.4.1)  | 볼륨바 위에서만 휠 음량 조절 + 릴리스 노트 상세화 |
| (v2.5.0)  | 설정 화면·설정 모달 UI 개편 (Toss 스타일)         |
| (v2.5.1)  | 설정 모달 배경 블러 제거 + 제보하기 버튼 제거     |
| (v2.6.0)  | Chrome 사이드 패널에서 설정 열기                  |
| (v2.6.1)  | 툴바 아이콘 팝업 복구 + 패널 버튼 표시 수정       |
| (v2.6.2)  | 사이드 패널 설정 탭 마우스 휠 가로 스크롤         |
| (v2.7.0)  | macOS 자동 업데이터 + GRID 우회 토글              |
| (v2.8.0)  | 홈 추천 섹션 숨김                                 |
| (v2.8.1)  | 홈 추천 콘텐츠 묶음(기본 아트워크) 숨김 보정      |

### 릴리스 zip 자동화 (`.github/workflows/build-release.yml`)

- `main`에 코드가 푸시되면 GitHub Actions가 `yarn test` → `yarn build`를 실행하고
  `dist` 내용을 `chzzk-plus-extension.zip`으로 묶는다.
- **버전 릴리스** `v<version>`(예: `v2.1.0`)를 만들고, 릴리스 본문에
  `scripts/releaseNotes.ts`가 생성한 변경 사항을 넣는다. 같은 버전을 다시 빌드하면
  태그와 릴리스도 최신 커밋으로 옮기고 노트·자산을 갱신한다.
- **롤링 릴리스** `latest`는 자동 업데이터가 받는 고정 주소다. 버전 릴리스와 달리
  매 빌드마다 다시 만들고, 본문에는 "이번 빌드 변경"과 "버전 전체 변경"을 함께 넣는다.
- 고정 다운로드 주소:
  `https://github.com/Yeonjaewoo/chzzk-plus-personal/releases/download/latest/chzzk-plus-extension.zip`
- zip 루트에 `manifest.json`이 있으므로, Windows에서는 압축을 풀고 그 폴더를
  `chrome://extensions`에 로드하면 된다. Git·Node 설치가 필요 없다.
- 비공개 저장소라서 GitHub 로그인이 필요하다. `workflow_dispatch`로 수동 실행할 수도 있다.
- 버전 릴리스와 `latest` 릴리스 모두 zip과 함께 `update-extension.ps1`,
  `update-extension.cmd`, `update-extension-macos.zip`을 첨부한다.
- 버전 노트는 직전 버전 태그부터 현재 커밋까지의 Conventional Commit을
  기능/수정/성능/문서/기타로 묶어 만든다. 직전 태그는
  `git tag --list 'v[0-9]*' --sort=-v:refname`에서 현재 버전을 제외해 고른다.
  `v2.0.8`/`v2.0.9` 태그와 `v2.0.9` 릴리스는 changelog 기준점으로 소급 생성했다.
- 커밋 본문의 bullet 목록은 해당 변경 아래의 상세 설명으로 함께 렌더링한다.
  사용자에게 보이는 변경은 "무엇이/왜/어떻게 달라졌는지"를 커밋 본문에 남겨
  릴리스 노트만 읽어도 동작을 이해할 수 있게 한다. 본문이 없으면 제목만 표시된다.

### 자동 업데이트 (v2.1.0)

- `scripts/buildInfo.ts`가 빌드마다 `dist/build-info.json`을 만든다.
  `version`, `buildId`, `builtAt`, `commit`을 기록하고, `buildId`는
  `2.1.0+<shortSha>.<UTC timestamp>.run<runId>.<attempt>` 형식으로 매 빌드 고유하다.
- `vite.config.ts`의 `define`이 `__CZP_BUILD_INFO__`를 실행 코드에 주입한다.
  `src/utils/buildInfo.ts`는 Vitest/개발 환경에서 `dev-<version>` 폴백을 쓴다.
- `src/background.ts`는 `chrome.alarms`로 1분마다 `build-info.json`을
  `cache: no-store` + 쿼리스트링으로 읽는다. 디스크의 `buildId`가 실행 중인
  코드와 다르면 `chrome.runtime.reload()`로 확장을 다시 로드한다.
  무한 재로드를 막기 위해 같은 빌드에 대한 재시도는 2회로 제한한다.
- 자동 재로드 후에는 `czp-update-pending` 플래그와 액션 배지 `↑`를 남긴다.
  치지직 content script가 새로 로드되면 `czp-content-ready`를 보내 배지를 지운다.
  설정 페이지를 열면 `czp-check-update`로 즉시 확인하고, 실패 시 안내를 표시한다.
- 첫 업데이트(2.0.9 → 2.1.0)는 이전 버전에 감시 코드가 없으므로
  `chrome://extensions`에서 한 번 수동 새로고침해야 한다. 이후에는 자동이다.
- Windows 업데이터 `scripts/update-extension.ps1` + `.cmd`:
  - Chrome/Edge/Whale `Preferences`/`Secure Preferences`에서 `location=4` 확장 폴더 탐지
  - `gh release download` 또는 GitHub API(`GH_TOKEN`/`GITHUB_TOKEN`)로 latest zip 다운로드
  - `%LOCALAPPDATA%\CheesePlusUpdater\backups`에 최근 5개 백업
  - `robocopy /MIR`로 교체 후 `manifest.json`/`build-info.json` 검증, 실패 시 자동 복원
  - 소스 저장소 루트(`.git`/`src`)는 실수 방지를 위해 거부
- `tests/buildInfo.test.ts` 8개, `tests/releaseNotes.test.ts` 17개, `tests/followingList.test.ts` 9개, `tests/wheelVolume.test.ts` 21개, `tests/layoutCleanup.test.ts` 26개, `tests/settingModal.test.tsx` 5개, `tests/sidePanel.test.ts` 6개, `tests/settingsNav.test.tsx` 4개, `tests/adSkipLoader.test.ts` 5개 추가. 전체 테스트 153개.
- macOS 업데이터 `scripts/update-extension.sh` + `.command`:
  - Chrome/Chrome Beta/Edge/Whale 프로필의 `Preferences`/`Secure Preferences`에서 `location=4` 확장 폴더 탐지
  - `gh release download` 또는 GitHub API(`GH_TOKEN`/`GITHUB_TOKEN`)로 latest zip 다운로드
  - `~/Library/Application Support/CheesePlusUpdater/backups`에 최근 5개 백업
  - `rsync -a --delete`로 교체 후 `manifest.json`/`build-info.json` 검증, 실패 시 자동 복원
  - 소스 저장소 루트(`.git`/`src`)와 확장 폴더 안에서의 실행을 거부
  - `docs/macos-setup.md`에 설치·인증·Gatekeeper·옵션 절차 문서화

### 광고 차단·GRID 우회 (`public/ad-skip.js`)

- MAIN world, `document_start`, `all_frames`. CRXJS의 MAIN world 로더는
  `chrome.runtime.getURL`을 쓰므로 페이지에서 동작하지 않는다. 그래서
  `scripts/mainWorldContentScript.ts`가 **빌드 마지막에** `dist/manifest.json`에
  정적 `ad-skip.js` content script(`world: "MAIN"`)를 추가한다. 이 방식은 페이지의
  첫 스크립트보다 먼저 후킹을 설치해 초기 `live-detail` 요청도 놓치지 않는다.
- `src/adSkipLoader.ts`는 `chrome.storage` 설정만 postMessage로 전달하고,
  MAIN 스크립트의 상태 요청에 응답한다.
- fetch / XHR / `JSON.parse` / `Response.prototype.json` 후킹. 7개 URL 규칙:
  배너, Veta(`gfp|call|vas|openrtb` 전체 메서드), `ad-polling` 스텁,
  `service/t`·`live-detail`/`live-status` 광고·GRID 재작성, `display-status` 스텁,
  `my-info` 광고 플래그 제거.
- **GRID 우회**: `livePlaybackJson` 안의 `p2pPath`에서 `cdn_url`(URL-safe base64)을
  디코딩해 `pstatic.net`/`navercdn.com` 직접 CDN URL로 바꾸고, `max-bitrate`를 제거한다.
  `p2p`/`p2pPath`/`p2pPathUrlEncoding`/`p2pQuality` 메타데이터를 제거하고
  `meta.p2p=false`, `p2pQuality=[]`, `dab=false`로 설정한다. 직접 CDN이 없고 `path`도
  없는 P2P 전용 트랙은 버린다. `PLAYABLE_LOW_RESOLUTION`/`FORCE_LOW_RESOLUTION`은
  `PLAYABLE`로 바꾸고 `trafficThrottling=-1`로 되돌린다.
- **암호화 `service/t`**: `crypto.subtle.decrypt`를 후킹해
  `gfp-tunnel-response-v1`(AAD 40바이트, AES-GCM, IV 12바이트, tag 128) 평문을
  복호화 직후 재작성한다. fetch/XHR만으로는 암호화 응답을 건드릴 수 없던 문제를 해결한다.
- **광고 재생**: IMA/구글 광고 영상 컨테이너를 찾아 음소거·16배속·끝으로 이동시키고,
  플레이어의 `ui_ad_skip` 콜백이 있으면 즉시 호출한다. Veta 요청 차단으로 플레이어가
  `AD_NOT_DISPLAYED` 상태에서 `src`를 지우는 할당은 막는다. 광고 차단 감지용
  `getComputedStyle` 베이트 클래스도 보이는 것처럼 응답한다.
- 설정 키 `czp-ad-skip` (기본 ON). 설정 UI → **광고·화질**.
- 진단: `window.__czpDiagnose()` → JSON 문자열. 최근 재생 응답 3개 원본과
  `adSkip.stats`(직접 트랙 수, 버린 트랙 수, 터널 재작성 수, 광고 영상/스킵 수) 포함.
- GRID/광고 재작성 규칙 일부는 `Chzzk P2P Bypass v2.1.3.261012.1`
  (NoCompromise, MIT, Greasy Fork 565645)를 참고해 이식했다. 원작자 표기는 유지한다.

### 녹화·스크린샷 (`src/feature/recordCapture.ts`)

- 설정 → **플레이어**에 `녹화 버튼`, `스크린샷 버튼`, `스크린샷 저장 방식` 추가.
  기본값은 모두 ON, 캡처 방식은 `파일로 저장`.
- `RecordButton`: `findMainVideo()`로 가장 큰 재생 영상을 골라 `captureStream()` → `MediaRecorder`.
  WebM(VP9/VP8)으로 저장하고 파일명도 실제 MIME 에 맞춰 `.webm` 으로 붙인다.
  1초 timeslice, 방송 종료(`ended`) 시 자동 저장, 언마운트 시 스트림 정리.
- `CaptureButton`: canvas → PNG. 저장 방식은 `file` / `clipboard` / `both`.
  단축키 `Ctrl+Shift+S` (Mac 은 `Cmd+Shift+S` 도 허용). 클립보드 실패 시 파일로 폴백.
- 두 버튼은 라이브·다시보기 플레이어 툴바에 마운트된다.
  `src/page/live.ts`, `src/page/video.ts`에서 `mountRecordCaptureButtons()` 호출.
- 다시보기(`video.ts`)에 있던 "오디오 압축 버튼이 이미 있으면 콜백 전체를 return" 버그도 수정.
- `src/utils/dom.ts`에 `unmountReactElement()` 추가. 설정 OFF/재마운트 시 effect 정리까지 수행.
- 회귀 테스트 `tests/capture.test.ts` 6개.

### 자동 통나무 (`src/feature/powerCollect.ts`)

- 기존 API claim(60초) + 채팅 수령 버튼 클릭(5초) 구조 유지.
- **다중 탭 리더**: `chrome.storage.local` lease(45초, 15초 갱신)로 한 탭만 수집.
  탭을 닫으면 lease 만료 후 다른 탭이 자동으로 이어받는다.
- **재생 중에만 수집**: `isLivePage()` + 메인 video가 `playing`(paused=false, ended=false,
  readyState>=2)일 때만 API claim/버튼 클릭. 일시정지/종료/로딩 중에는 건너뛴다.
- SPA로 라이브에 진입하거나 `playing`/포커스/가시성 복귀 시 즉시 1회 수집 예약.
- 버튼 판별은 `src/utils/powerDom.ts`로 분리. `통나무/파워/power/log` + `받기/수령/claim/receive`,
  랭킹 영역·`aria-expanded`·비활성 버튼 제외. 같은 버튼 3초 쿨다운.
- 회귀 테스트 `tests/powerCollect.test.ts` 7개.
- 아직 미구현: A의 본방(주 채널) 우선, 초기화 주기, 수집 통계. 필요할 때 별도 작업.

### 시작 화질 고정 (`src/qualityLoader.ts`, `src/feature/qualityFix.ts`)

- 치지직 플레이어는 `loadedmetadata` 시점에 localStorage `live-player-video-track`의
  `{ label, width, height }`를 읽어 시작 화질을 복원한다. 실측에서 720p를 심고 새로고침하니
  `videoHeight: 720`으로 재생됐다.
- 품질 목록 클릭은 페이지의 캡처 리스너가 `!event.isTrusted`일 때 `stopPropagation()` 하므로
  확장 프로그램의 합성 클릭으로는 화질을 바꿀 수 없다. `Event.isTrusted`는 non-configurable 이라
  monkeypatch 도 불가능하다. 그래서 **DOM 클릭이 아니라 플레이어 초기화 전 저장값 주입** 방식을 쓴다.
- `src/qualityLoader.ts`가 `document_start`에 설정을 읽어 `live-player-video-track`을 덮어쓴다.
  SPA 이동은 `content.tsx`의 history 후킹에서 `syncQualityFix()`로 다시 주입한다.
- 설정 키: `czp-quality-fix`(기본 OFF), `czp-preferred-quality`(기본 `1080p`).
  설정 UI → **광고·화질**. 두 키 모두 `*` 표시되어 새로고침 배너가 뜬다.
- 기능을 끄면 `czp-quality-fix-managed` / `czp-quality-fix-backup`으로 원래 사이트 값을 복원한다.
  사용자가 그 사이 직접 화질을 바꿨다면 그 값을 덮어쓰지 않는다.
- **한계**: 시작 화질만 고정한다. 재생 중 트래픽 저하로 사이트가 화질을 낮추는 것을 되돌리는
  자동 재적용은 아직 없다. 필요하면 별도 작업으로 추가한다.
- **Windows 주의**: 1080p로 시작하면 GRID 설치 팝업이 뜰 수 있다. GRID 우회 전까지는 720p 권장.
  기능 자체가 기본 OFF이므로 기존 사용자에게는 영향이 없다.

### 팔로잉 목록 정리 (`src/feature/followingList.ts`)

- 설정 → **사이드바**에 `팔로잉 목록 자동 펼치기`, `오프라인 채널 숨기기` 추가. 둘 다 기본 ON.
- **자동 펼치기**: `findFollowingMoreButton()`이 찾은 `더보기`를 엘리먼트당 한 번만 클릭한다.
  사이드바가 다시 그려져 새 버튼이 생기면 새 엘리먼트이므로 다시 펼친다.
  `aria-expanded="true"`인 버튼은 이미 펼쳐진 것으로 보고 누르지 않는다.
- **오프라인 숨기기**: 팔로잉 nav 안의 채널 `li` 가 `/live/` 링크, `_is_live_` 클래스,
  `LIVE` 텍스트 중 하나도 갖지 않으면 `data-czp-offline="true"`를 붙이고
  `#sidebar li[data-czp-offline="true"] { display: none !important; }` 로 숨긴다.
  DOM 에서 제거하지 않으므로 즐겨찾기 정렬과 팔로우 알림 스냅샷은 그대로 동작한다.
- 사이드바 MutationObserver(50ms 디바운스)로 자동 새로고침/리빌드 직후 다시 적용한다.
  사이드바 엘리먼트 자체가 교체되면 `editGlobalPage` → `refreshFollowingList()`가 옵저버를 다시 붙인다.
- 설정 변경은 `chrome.storage.onChanged`로 즉시 반영된다. 새로고침 불필요.
- 회귀 테스트 `tests/followingList.test.ts` 9개.

### 마우스 휠 음량 조절 (`src/feature/wheelVolume.ts`)

- 설정 → **플레이어**에 `마우스 휠 음량 조절` 추가. 기본 ON.
- `#live_player_layout`(라이브) / `#player_layout`(다시보기) 컨테이너에만 non-passive
  `wheel` 리스너를 붙인다. 문서 전체 스크롤 성능에는 영향을 주지 않는다.
- **볼륨 컨트롤(왼쪽 아래 볼륨 버튼·슬라이더) 위에서만** 동작한다. 플레이어의 다른
  영역에서 굴린 휠은 음량을 바꾸지 않고 페이지 스크롤 등 원래 동작을 유지한다.
  `composedPath()` 로 슬라이더 thumb·아이콘 같은 자식 요소도 같은 볼륨 영역으로 판별한다.
- `deltaY` 를 누적해 100px 당 5%씩 조절한다. 일반 마우스 한 노치와 트랙패드의 작은
  delta 모두 같은 감도로 동작하며, 방향이 바뀌거나 볼륨바 밖으로 나가면 누적값을 버린다.
- 음량은 `.webplayer-internal-video` 의 `video.volume` 을 직접 바꾼다. 광고 컨테이너
  (`[data-role="adVideoContainerEl"]`) 안의 영상은 후보에서 제외한다.
  0% 가 되면 `muted=true`, 0% 에서 위로 굴리면 음소거를 풀고 5%부터 올린다.
- Ctrl/Meta/Alt/Shift+휠은 브라우저·페이지 기본 동작을 유지한다.
- 음량이 바뀌면 치지직 기본 버튼 툴팁과 같은 모양의 `45%` 툴팁을 볼륨 슬라이더
  시작점에서 오른쪽 40px, 버튼 위쪽에 표시한다. 퍼센트만 표시하며 0% 는 `0%` 로 보인다.
- 툴팁 스타일(`padding`, `border-radius`, `background`, 글꼴 등)은 네이티브
  `.pzp-button__tooltip` 의 계산된 스타일을 복사한다. 네이티브 툴팁이 없으면 내장
  기본값(6px 12px, 14px, rgba(0,0,0,.6), 13px)을 사용한다.
- 툴팁은 `document.fullscreenElement`(없으면 `body`)에 `position: fixed` 로 붙여
  전체화면에서도 보이게 하고, 900ms 뒤 자동으로 사라진다.
- 플레이어가 SPA 전환·넓은 화면·전체화면으로 교체되면 `editGlobalPage` →
  `refreshWheelVolume()`이 컨테이너 교체를 감지해 리스너를 다시 붙인다.
- 설정 변경은 `chrome.storage.onChanged`로 즉시 반영된다. 새로고침 불필요.
- 회귀 테스트 `tests/wheelVolume.test.ts` 21개.

### 화면 정리 (`src/feature/layoutCleanup.ts`)

- 설정 → **화면 정리**에 사이드바 단어 필터, 기본 메뉴 숨김, 헤더 탭 숨김,
  스튜디오·치즈·치트키 버튼 숨김, 홈 추천 섹션 숨김, 공지사항 아이콘을 추가. 숨김 기능은 모두 기본 OFF.
- **사이드바 단어 필터**: 섹션 제목(또는 `aria-label`)에 키워드가 포함되면 섹션 전체를 숨긴다.
  기본 키워드는 `인기 카테고리`, `방송 일정`, `파트너`, `서비스 바로가기`이며 기능이 꺼져 있어도
  체크된 상태로 준비된다. 직접 추가 키워드는 최대 20개, 공백·대소문자 차이는 무시한다.
- **기본 메뉴 숨김**: `/lives`, `/clips`, `/category`, `/schedule`, `/following`, `/cheezefarm` 중
  최대 5개를 href 로 찾아 숨긴다. 상단 메뉴가 모두 사라지지 않도록 1개는 남긴다.
- **헤더 탭 숨김**: `게임`, `e스포츠`, `스포츠`, `엔터+` 4개. 4개를 모두 선택하면 탭 영역 자체를
  숨기고, 설정 UI에는 `전체 선택`/`전체 해제` 버튼이 있다.
- **헤더 버튼 숨김**: 스튜디오는 `studio.chzzk.naver.com` 링크의 감싸개, 치즈·치트키는
  `game.naver.com/profile#cash`/`#cheat_key` 링크의 감싸개를 숨긴다. 각각 독립 토글.
- **홈 추천 섹션 숨김**: 기본 OFF. 홈 최상위 경로(`/`)에서만 동작하고, `#layout-body`(없으면 `main`)
  아래 섹션을 찾아 제목이 `추천콘텐츠`, `이런 채널도 마음에 드실 거예요!`와 정확히 일치하면 섹션 전체를
  숨긴다. 공백 차이는 무시하지만 부분 일치는 허용하지 않는다. 표준 섹션은
  `section > div > strong` 제목을, 제목이 없는 수동 추천 그룹은 `role="tab"` 버튼의 `span` 이름을
  사용한다. 다른 제목이 있는 섹션은 탭 이름만으로 숨기지 않는다.
- 숨김 표시는 `data-czp-layout-hidden="true"` + 전용 `<style>`의 `display: none !important`.
  content observer 의 `attributeFilter`에 포함되지 않아 재조정 루프를 만들지 않는다.
- **공지사항 아이콘**: 기본 OFF. 알림 버튼 오른쪽, 치트키 버튼 앞에 확성기 아이콘을 넣는다.
  클릭하면 알림과 같은 드롭다운(`#czp-notice-panel`)으로 최근 공지 8개를 보여준다.
  `https://notice.naver.com/api/v1/services/CHZZK/notices?...`를 페이지 origin에서 직접 읽으며
  CORS 가 `chzzk.naver.com` 을 허용하므로 새 host permission 은 추가하지 않았다.
  응답은 `src/utils/notice.ts`에서 검증하고, 링크는 `notice.naver.com`/`chzzk.naver.com`만 허용한다.
  5분 캐시, 실패 시 `다시 시도`, 바깥 클릭·ESC 닫기, 스크롤·리사이즈 시 위치 재계산.
- SPA 전환과 자동 새로고침 후 `content.tsx` → `refreshLayoutCleanup()`이 마커를 지우고 다시 적용한다.
  사이드바/헤더가 다시 그려져도 중복 아이콘·리스너 없이 재사용한다.
- 회귀 테스트 `tests/layoutCleanup.test.ts` 26개.

### 설정 UI 개편 (`src/App.tsx`, `src/App.css`)

- Toss 디자인 시스템의 컴포넌트 패턴(카드형 설정 행, 굵은 제목·보조 설명, 큰 라운드,
  명확한 활성 상태)을 참고하되, TDS 패키지는 추가하지 않았다. 치지직의 어두운 배경과
  초록 포인트 색은 유지한다.
- `.popup`과 `.czp-setting-modal` 범위에 `--czp-*` 토큰을 정의한다.
  배경 `#141517`/`#1b1c1f`/`#232529`, 포인트 `#00ffa3`.
- 설정 화면은 사이드바 내비게이션 + 히어로 헤더 + 섹션 카드 구조다. 구분선 대신
  카드 간격으로 섹션을 나누고, 안내·고지는 접을 수 있는 `details`로 바꿨다.
- 사이드바는 스크롤 위치를 기준으로 현재 섹션을 강조한다. 컨테이너 상단에 가장 가까운
  섹션을 고르고, 맨 아래에서는 마지막 섹션을 활성화한다. 모달 안에서는 중복 브랜드를
  숨기고 헤더가 브랜드 역할을 한다.
- 주입 설정 모달은 배경 레이어 + `role="dialog"`/`aria-modal` + 닫기 버튼을 갖춘다.
  Escape·바깥 mousedown으로 닫히고, storage 리스너는 unmount 시 정리한다.
- v2.5.1: 모달 뒤 배경의 `backdrop-filter: blur()`를 제거해 뒤 화면이 흐려지지 않게 했다.
  어두운 스크림은 유지한다. 히어로의 `제보하기`(치즈 플러스 GitHub) 버튼도 제거했다.
- `.popup`/`.czp-setting-modal`에 `box-sizing: border-box`를 적용해 800×560 팝업과
  모달이 2px 넘치지 않게 했다. 모달은 작은 뷰포트에서 줄어든다.
- 이번 개편 범위는 **설정 화면과 설정 모달**까지다. 플레이어·채팅에 주입되는
  버튼/모달은 기존 UI를 유지한다.
- 회귀 테스트 `tests/settingModal.test.tsx` 5개 (열기·dialog 의미·Escape·바깥 클릭·
  닫기 버튼·리스너 정리·사이드 패널 버튼). 전체 테스트 144개.

### Chrome 사이드 패널 (v2.6.0)

- 설정 팝업 상단에 **크롬 패널에서 열기** 버튼을 추가했다. 클릭하면 현재 창의
  Chrome 사이드 패널에 같은 설정 화면(`index.html`)이 열린다.
- `manifest.json`에 `sidePanel` 권한과 `side_panel.default_path: "index.html"`을
  추가했다. 새 host permission은 없다.
- `chrome.sidePanel.open()`은 사용자 클릭과 같은 동기 흐름에서 호출해야 하므로,
  창 ID를 미리 읽어 두고 클릭 핸들러에서 바로 연다 (`src/utils/sidePanel.ts`).
- 버튼은 `main.tsx`(팝업/사이드 패널)에서만 렌더링한다. 콘텐츠 스크립트의 주입
  설정 모달에서는 `chrome.windows`를 쓸 수 없어 버튼이 나오지 않는다.
- 800px 미만에서는 세로 사이드바를 가로 스크롤 탭으로 바꾸고, 설정 행의 셀렉트·
  색상 선택이 다음 줄로 내려가도록 반응형 레이아웃을 추가했다. 팝업(800×560)은
  기존 레이아웃을 유지한다.
- 사이드 패널 폭에서는 패널 열기 버튼을 CSS로 숨긴다.
- 회귀 테스트 `tests/sidePanel.test.ts` 6개 (manifest 권한·경로, 현재 창 ID,
  사이드 패널 열기, 미지원 환경, 툴바 아이콘 동작, 팝업 최소 크기 가드).
  전체 테스트 144개.

### 사이드 패널 회귀 수정 (v2.6.1)

- `side_panel` 선언만으로는 툴바 아이콘이 `default_popup` 대신 사이드 패널을 열었다.
  서비스 워커 시작 시 `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false })`를
  호출해 아이콘이 설정 팝업을 열도록 되돌렸다. API가 없는 브라우저에서는 조용히 무시한다.
- 반응형 규칙의 `width: 100%`가 Chrome 팝업의 최소 시작 크기(약 25px)에 먼저 적용되어,
  팝업이 25×25로 접히는 문제가 있었다. 반응형 미디어 쿼리에 `min-width: 240px` 하한을
  두어 팝업은 800×560 고정 크기를 유지하고, 실제 좁은 사이드 패널에서만 적용되게 했다.
  이 때문에 팝업에 `크롬 패널에서 열기` 버튼이 보이지 않았다.
- macOS Chrome 156에서 툴바 아이콘 → 800×560 팝업, `크롬 패널에서 열기` 표시,
  사이드 패널 360px에서 가로 탭·버튼 숨김을 확인했다. Windows 실사용 확인은 남아 있다.

### 사이드 패널 설정 탭 휠 스크롤 (v2.6.2)

- 최소 폭 사이드 패널에서 가로 탭이 잘릴 때 세로 마우스 휠을 가로 스크롤로 바꾼다.
  `SettingsNav`의 nav 요소에 non-passive wheel 리스너를 붙이고, 실제 가로 오버플로가
  있을 때만 `scrollLeft`를 조정한다. 끝에 닿으면 `preventDefault`하지 않는다.
- 트랙패드 가로 제스처와 Ctrl/Meta+휠(확대)은 브라우저 기본 동작을 유지한다.
- `overscroll-behavior-x: contain`으로 가로 끝에서 브라우저 뒤로/앞으로 가기 제스처를 막는다.
- 회귀 테스트 `tests/settingsNav.test.tsx` 4개 (휠 변환·끝 클램프·오버플로 없음·가로 제스처).

### macOS 자동 업데이터 + GRID 우회 토글 (v2.7.0)

- Windows 전용이던 자동 업데이트를 macOS로 확장했다. 릴리스에
  `update-extension-macos.zip`(`update-extension.command` + `update-extension.sh`)을 첨부한다.
- 업데이터는 Chrome / Chrome Beta / Chrome Canary / Edge / Edge Beta / Whale 프로필의
  `Preferences`와 `Secure Preferences`에서 `location=4`(압축해제) 확장을 찾는다.
  이름이 `치즈 플러스 (Cheese Plus)`인 항목을 우선하고, 여러 프로필이면 선택 또는
  `--all-profiles`를 지원한다.
- latest 릴리스 zip은 `gh release download`를 먼저 시도하고, 실패하면 GitHub API와
  `GH_TOKEN`/`GITHUB_TOKEN`으로 받는다. `osascript` JXA로 JSON을 읽어 Node/Python 없이 동작한다.
  비공개 저장소에서는 `browser_download_url`(웹 링크)이 curl 인증 요청에 404를 반환하므로
  API asset URL(`asset.url`)을 사용한다.
- 기존 폴더는 `~/Library/Application Support/CheesePlusUpdater/backups`에 최근 5개까지
  백업하고, `rsync -a --delete`로 교체한 뒤 `manifest.json`/`build-info.json`을 검증한다.
  복사·검증 실패 시 백업에서 자동 복원한다.
- 소스 저장소 루트(`.git`/`src`)와 업데이터가 확장 폴더 안에 있는 경우를 거부한다.
  시스템 Bash 3.2에서도 동작하도록 `set -u` 없이 작성했다.
- `GRID_BYPASS_ENABLE = 'czp-grid-bypass'`를 추가해 GRID 우회를 광고 차단과 분리했다.
  기본값은 기존 동작 보존을 위해 ON이며, Mac에서는 설정 → **광고·화질**에서 끌 수 있다.
  광고 차단을 켠 채 GRID만 끄면 광고 스케줄·배너·Veta 차단은 유지되고 P2P 재작성만 멈춘다.
- `src/adSkipLoader.ts`가 `enabled`와 `gridBypass`를 함께 전달하고, `public/ad-skip.js`의
  규칙은 `scope: 'ad' | 'grid' | 'both'`로 활성 여부를 판단한다. 터널 복호화·JSON.parse
  후킹도 두 토글 중 하나라도 켜져 있을 때만 재작성한다.
- 회귀 테스트: `tests/adSkip.test.ts` 24개(독립 토글 3개 추가),
  `tests/adSkipLoader.test.ts` 5개. 전체 144개.
- `docs/macos-setup.md`에 설치, GitHub 인증, Gatekeeper, 옵션, 문제 해결을 정리했다.
- **검증**: macOS에서 가짜 Chrome 프로필과 로컬 zip으로 탐지·백업·교체·최신 판정·
  `--force`·`--no-backup`을 확인했고, v2.7.0 릴리스에 첨부된
  `update-extension-macos.zip`을 내려받아 실행 권한과 `gh`/GitHub API 다운로드
  양쪽 경로를 확인했다. 남은 확인은 Finder 더블클릭과 실제 Chrome 프로필, Windows 실사용이다.
- **v2.7.0 릴리스 확인 (2026-10-29)**: `chzzk-plus-extension.zip`은 manifest/build-info
  2.7.0, 커밋 `e201de1`, `update-extension-macos.zip`은 두 스크립트 모두 실행 권한을 가진다.
  릴리스 노트에 Windows/macOS 업데이트 안내가 포함된다.

### 홈 추천 섹션 숨김 (v2.8.0)

- 설정 → **화면 정리**에 `홈 추천 섹션 숨김`을 추가했다. 기본 OFF이며 홈 최상위 경로(`/`)에서만
  동작한다. `#layout-body`(없으면 `main`) 아래 `section`의 제목(`aria-label` 또는
  `section > div > strong`)이 `추천콘텐츠`·`이런 채널도 마음에 드실 거예요!`와 정확히
  일치하면 섹션 전체를 숨긴다. 공백 차이는 무시하고 부분 일치는 허용하지 않는다.
- 제목이 없는 수동 추천 그룹은 `role="tab"` 버튼 안 `span` 이름을 제목으로 사용하되,
  다른 제목이 있는 섹션은 탭 이름만으로 숨기지 않는다.
- 실제 서버 `slotTitle` 표기가 `거예요`여서 `거에요` 표기를 폴백으로 함께 허용한다.
- 숨김 표시는 `data-czp-layout-hidden="true"` + 전용 `<style>`의 `display: none !important`.
  content observer의 `attributeFilter`에 포함되지 않아 재조정 루프를 만들지 않는다.
- SPA로 홈에 돌아오면 `refreshLayoutCleanup()`이 마커를 지우고 다시 적용한다.
- 회귀 테스트는 `tests/layoutCleanup.test.ts` 26개(홈 추천 9개 추가), 전체 153개.
- **v2.8.0 릴리스 확인 (2026-10-30)**: 커밋 `600b9ba`를 `main`에 푸시해 워크플로
  `41099189023`이 성공했고, `v2.8.0`·`latest` 릴리스에 `chzzk-plus-extension.zip`과
  업데이터 3종이 첨부됐다. zip의 `build-info.json`은 2.8.0, 커밋 `600b9ba`,
  buildId `2.8.0+600b9ba.20261030T172937155Z.run41099189023.1`이다.
- **실사이트 확인 한계**: 2026-10-30 로그인 상태 홈에서
  `service/v2/topics/HOME/sub-topics/HOME/main` 응답과 렌더링된 `section`을 확인한 결과
  두 제목의 섹션이 노출되지 않았다(추천 슬롯은 `이 방송 어때요?`, `인기 클립`,
  `신입 스트리머 인사드립니다!` 등). 따라서 노출 조건이 갖춰졌을 때 육안 확인이 필요하다.
  현재 숨김 대상이 아닌 섹션은 그대로 남는 것을 로직 주입으로 확인했다.

### 홈 추천 섹션 숨김 보정 (v2.8.1)

- v2.8.0으로 숨겨지지 않던 `치지직 추천 콘텐츠` 묶음은 제목이 없는 수동 추천 그룹
  (`GROUPED_M_RECOMMENDED`) 이었다. 그림 아트워크(`pc_group_default.png`)에 문구가
  들어 있어 DOM 텍스트로는 찾을 수 없다.
- `isDefaultRecommendGroup()` 가 탭 제목(id=`*-tablist-title`)의 부모 아트워크 영역에서
  기본 이미지(`pc_group_default.png`)를 쓰는 그룹만 숨기도록 판별한다. 커스텀 아트워크가
  있는 묶음(예: WORLDS 26)은 그대로 남긴다.
- 제목이 `치지직 추천 콘텐츠`로 적힌 변형도 정규식으로 함께 잡는다.
- 회귀 테스트 4개 추가, 전체 160개 통과.

## 4. 실측 조사 결과 (2026-10-26, macOS 크롬)

- 현재 치지직 플레이어는 **React + MSE(HLS)**. 페이지 전체에 `__vue__` 없음.
  → 기존 1.5.1의 `$store.dispatch("selectVideoTrack")` 방식은 **사용 불가**.
- 라이브 스트림: `livecloud.pstatic.net` HLS. `1080p/720p/480p/360p` 변형 제공.
- 플레이어 설정 메뉴에 1080p(원본) 60fps가 정상 노출됨.
- 광고: `nam.veta.naver.com`(gfp/call/vas), `siape.veta.naver.com/openrtb`,
  **Google IMA**(`imasdk.googleapis.com`, `s0.2mdn.net`)도 로드됨. Veta는 요청 단계에서
  차단하고, IMA/보조 광고 영상은 네트워크 차단 대신 음소거·16배속·끝 이동으로 넘긴다.
- Windows에서는 1080p 선택 시 **GRID 프로그램 설치 팝업**이 뜨고 재생이 멈춘다고 함.
  macOS에서는 재현되지 않음 → OS 기반 분기로 추정.
- 플레이어 시작 화질은 localStorage `live-player-video-track`으로 복원된다.
  값은 `{ label, width, height }`이며 `label`이 실제 트랙 선택 기준이다.
- 품질 목록 `click`은 페이지 캡처 리스너가 `isTrusted === false`면 막는다.
  `isTrusted`는 이벤트 인스턴스의 non-configurable 속성이라 우회 스크립트로 바꿀 수 없다.
- 실측: 720p 페이로드를 localStorage에 심고 새로고침 → `videoHeight: 720` 확인.
  (macOS 크롬, 2026-10-26)
- 플레이어 음량: `.webplayer-internal-video` 의 `volume` 을 직접 바꾸면 PZP 볼륨 슬라이더
  (`[role="slider"][aria-label="볼륨"]` 의 `aria-valuenow`)도 즉시 동기화된다.
  음소거는 `video.muted` 로 별도 관리된다. (2026-10-27)
- 전체화면: PZP 전체화면 버튼은 `#live_player_layout` 상위의 `main` 래퍼
  (`.main _wrapper_*`)에 `requestFullscreen` 을 호출한다. 볼륨 툴팁은
  `document.fullscreenElement` 안에 `fixed` 로 붙이므로 전체화면에서도 보인다. (2026-10-27)

## 5. 다음 작업

1. **Windows 자동 업데이트 검증 (v2.1.0)**
   - 2.0.9 설치 상태에서 `update-extension.cmd` 실행 → 첫 업데이트 안내 확인
   - `chrome://extensions`에서 한 번 새로고침 → 버전/buildId 확인
   - 다음 빌드 푸시 후 업데이터 재실행 → 1분 이내 자동 재로드와 `↑` 배지 확인
   - 실패 시 `%LOCALAPPDATA%\CheesePlusUpdater\backups`와 콘솔 오류 확보
2. **광고 차단 + 1080p GRID 우회** — 2026-10-27 Windows 실사용 확인 완료.
   이후 관련 코드를 건드리면 `copy(__czpDiagnose())`로 회귀 확인한다.
3. 받은 JSON의 `captured`에서 `p2pPath`/`cdn_url`/`service/t` 필드 확인 → 추가 규칙.
4. **화질 고정 확장 설치 상태 확인** — 설정 ON + 720p → 새로고침 → `videoHeight` 확인.
   시작 화질만 고정하므로, 재생 중 자동 재적용이 필요하면 별도 작업으로 추가한다.
5. **녹화·스크린샷·자동 통나무 실사이트 검증** — 아래 7-1, 7-2 절차.
6. ~~마우스 휠 음량 조절·볼륨 툴팁 Windows 실사용 검증 (v2.4.1)~~ — Windows 확인 완료.
7. **화면 정리·공지사항 아이콘 Windows 실사용 검증** — 아래 7-6 절차.
8. **설정 UI·Chrome 사이드 패널 Windows 실사용 확인 (v2.6.2)** — 툴바 아이콘을
   눌렀을 때 800×560 설정 팝업이 열리고 `크롬 패널에서 열기` 버튼이 보이는지 먼저
   확인한다. 이어서 주입 설정 모달, 모든 섹션 스크롤·활성 표시, 새로고침 배너,
   키보드 Escape/바깥 클릭 닫기를 확인한다. 팝업의 `크롬 패널에서 열기`로 사이드
   패널이 열리고, 최소 폭에서 상단 탭이 잘릴 때 마우스 휠로 가로 스크롤되는지
   확인한다. 설정 행도 깨지지 않아야 한다.
9. **macOS 자동 업데이터 실사용 확인 (v2.7.0)** — `update-extension-macos.zip`을 내려받아
   Finder에서 `update-extension.command`를 더블클릭한다. 실제 GitHub 인증 다운로드,
   Chrome 프로필 탐지, 백업·교체·검증, 1분 내 자동 재로드를 확인한다.
10. **GRID 우회 토글 Windows/macOS 확인 (v2.7.0)** — Mac에서 GRID 우회를 끄고 광고 차단이
    유지되는지, Windows에서 GRID 우회를 켜고 1080p가 재생되는지 확인한다.
11. **홈 추천 콘텐츠 묶음 확인 (v2.8.1)** — 설정 ON 후 홈(`/`)에서 기본 아트워크
    (`치지직 추천 콘텐츠`) 묶음이 사라지고, 커스텀 아트워크 묶음(WORLDS 26 등)은
    그대로인지 확인한다. SPA로 홈에 돌아왔을 때도 다시 숨겨져야 한다.
12. 채팅 필터 → 사이드바 폴더 → 데스크톱 알림.

## 6. 주요 파일

| 경로                                                     | 역할                                           |
| -------------------------------------------------------- | ---------------------------------------------- |
| `public/ad-skip.js`                                      | 광고 차단 + GRID 우회 + 진단 (MAIN world)      |
| `scripts/mainWorldContentScript.ts`                      | 빌드 manifest 에 MAIN world 정적 주입 추가     |
| `scripts/buildInfo.ts`                                   | 빌드별 `build-info.json` 생성                  |
| `scripts/releaseNotes.ts`                                | 버전·빌드별 릴리스 노트 생성                   |
| `scripts/update-extension.ps1`                           | Windows 자동 업데이터                          |
| `scripts/update-extension.cmd`                           | Windows 업데이터 더블클릭 래퍼                 |
| `scripts/update-extension.sh`                            | macOS 자동 업데이터                            |
| `scripts/update-extension.command`                       | macOS 업데이터 더블클릭 래퍼                   |
| `docs/macos-setup.md`                                    | macOS 설치·인증·자동 업데이트 절차             |
| `src/utils/buildInfo.ts`                                 | 주입된 빌드 정보, buildId 비교                 |
| `src/constants/update.ts`                                | 업데이트 메시지·알람·storage 키                |
| `src/adSkipLoader.ts`                                    | 광고·GRID 설정 전달 (document_start)           |
| `src/qualityLoader.ts`                                   | 시작 화질 저장값 주입 (document_start)         |
| `src/feature/qualityFix.ts`                              | SPA 이동·설정 변경 시 화질 저장값 동기화       |
| `src/utils/quality.ts`                                   | 화질 페이로드, 원본 백업·복원                  |
| `src/feature/followingList.ts`                           | 팔로잉 자동 펼침·오프라인 채널 숨김            |
| `src/feature/wheelVolume.ts`                             | 플레이어 마우스 휠 음량 조절·볼륨 툴팁         |
| `src/feature/layoutCleanup.ts`                           | 화면 정리·홈 추천·공지 아이콘·드롭다운         |
| `src/utils/layoutCleanup.ts`                             | 화면 정리 설정 정규화·키워드 매칭              |
| `src/utils/notice.ts`                                    | 공지 API 응답 검증·URL 안전화·날짜 포맷        |
| `src/constants/layout.ts`                                | 메뉴/탭/키워드/홈 추천/공지 API 상수           |
| `src/components/layoutCleanup/LayoutCleanupSettings.tsx` | 화면 정리 설정 UI                              |
| `src/utils/sidebar.ts`                                   | 팔로잉 nav 탐색, 채널/라이브 판별              |
| `src/constants/storage.ts`                               | 설정 키 (`AD_SKIP_ENABLE` 등)                  |
| `src/background.ts`                                      | 기본값 등록                                    |
| `src/App.tsx`                                            | 설정 UI. `section-ads` = 광고·화질             |
| `src/components/modal/settingModal/SettingModal.tsx`     | 주입 설정 모달 셸 (Escape·바깥 클릭 닫기)      |
| `src/utils/sidePanel.ts`                                 | Chrome 사이드 패널 지원 확인·열기              |
| `src/feature/powerCollect.ts`                            | 자동 통나무 (API + 버튼 + 리더)                |
| `src/utils/powerDom.ts`                                  | 통나무 버튼 판별, 재생 상태 확인               |
| `src/feature/recordCapture.ts`                           | 녹화·스크린샷 버튼 마운트                      |
| `src/utils/capture.ts`                                   | 메인 영상 선택, 파일명/MIME, 다운로드/클립보드 |
| `src/components/button/RecordButton/RecordButton.tsx`    | 녹화                                           |
| `src/components/button/CaptureButton/CaptureButton.tsx`  | 스크린샷                                       |
| `src/page/live.ts`, `src/page/video.ts`                  | 녹화/스크린샷 마운트 지점                      |
| `public/inject.js`                                       | MAIN world 주입 (현재 fiber로 채팅 처리)       |
| `tests/adSkip.test.ts`                                   | 광고 차단·GRID 회귀 테스트 24개                |
| `tests/adSkipLoader.test.ts`                             | 광고·GRID 설정 전달 테스트 5개                 |
| `tests/buildInfo.test.ts`                                | 빌드 메타데이터·버전 동기화 테스트 8개         |
| `tests/releaseNotes.test.ts`                             | 릴리스 노트 분류·상세 렌더링 테스트 17개       |
| `tests/capture.test.ts`                                  | 녹화·스크린샷 회귀 테스트 6개                  |
| `tests/powerCollect.test.ts`                             | 통나무 버튼·재생 조건 회귀 테스트 7개          |
| `tests/quality.test.ts`                                  | 화질 정규화·백업/복원 회귀 테스트 8개          |
| `tests/followingList.test.ts`                            | 팔로잉 목록 정리 회귀 테스트 9개               |
| `tests/wheelVolume.test.ts`                              | 휠 음량 조절·볼륨 툴팁 회귀 테스트 21개        |
| `tests/layoutCleanup.test.ts`                            | 화면 정리·홈 추천·공지 회귀 테스트 26개        |
| `tests/settingModal.test.tsx`                            | 설정 모달·사이드 패널 버튼 테스트 5개          |
| `tests/sidePanel.test.ts`                                | 사이드 패널 manifest·API 테스트 6개            |
| `tests/settingsNav.test.tsx`                             | 설정 탭 휠 가로 스크롤 테스트 4개              |
| `tests/setup.ts`                                         | Node 26 + Vitest jsdom localStorage 스텁       |
| `.github/workflows/build-release.yml`                    | main 푸시 시 테스트·빌드 후 latest 릴리스 zip  |

## 7. 검증

```sh
npx --yes yarn@1.22.22 install --frozen-lockfile
npx --yes yarn@1.22.22 test     # 144/144 통과
npx --yes yarn@1.22.22 build    # 성공, dist/build-info.json 생성
npx --yes yarn@1.22.22 lint     # 통과 (--max-warnings 0)
```

v2.5.0에서 기존 업스트림 lint 오류(`src/utils/trace.ts`)와 컴포넌트 hook 의존성 경고를
정리해 전체 lint가 통과한다.

Node 22+ / 26 은 `localStorage` 전역을 실험적으로 정의하지만 옵션이 없으면 `undefined`다.
Vitest 0.34 의 jsdom 환경이 이 전역을 덮어쓰지 않으므로, `tests/setup.ts`에서 테스트용
인메모리 저장소를 주입한다. (실제 확장 프로그램 동작과는 무관)

## 7-1. 녹화·스크린샷 수동 검증

1. 확장 새로고침 후 치지직 라이브/다시보기 진입.
2. 플레이어 툴바에 빨간 점(녹화), 카메라(스크린샷) 버튼이 보이는지 확인.
3. 스크린샷 클릭 → 다운로드 폴더에 `chzzk_YYYYMMDD_HHmmss.png` 생성 확인.
4. 설정에서 저장 방식을 `클립보드에 복사`로 바꾼 뒤 `Ctrl+Shift+S` → 그림판에 붙여넣기.
5. 녹화 시작 → 10초 후 정지 → `chzzk_YYYYMMDD_HHmmss.webm` 재생 확인.
6. 녹화 중 페이지 이동 시 브라우저 콘솔에 오류가 없는지 확인.

## 7-2. 자동 통나무 수동 검증

1. 설정 → **생방송**에서 `통나무 자동 수집`이 켜져 있는지 확인.
2. 라이브 방송을 재생하고 DevTools → Network 에서 `log-power` 필터.
3. 60초 안에 `log-power` 요청과 `claims/...` PUT 이 발생하는지 확인.
4. 영상을 일시정지한 뒤 60초 동안 새 요청이 없는지 확인. 재생하면 다시 발생해야 한다.
5. 치지직 탭을 2개 열어 두고, 두 탭에서 동시에 `claims/...` PUT 이 발생하지 않는지 확인.
   (한 탭만 리더. 다른 탭은 45초 lease 만료 후 이어받음)

## 7-3. 시작 화질 고정 수동 검증

1. `yarn build` → `chrome://extensions`에서 확장 새로고침 → 치지직 탭 완전 새로고침.
2. 설정 → **광고·화질** → `시작 화질 고정` ON, `선호 화질` 720p 선택 → 새로고침 배너로 재접속.
3. 라이브 진입 후 DevTools Console:
   `document.querySelector('video').videoHeight` → `720` 인지 확인.
   플레이어 설정 → 해상도에서도 720p가 선택되어 있어야 한다.
4. 홈으로 나갔다가 다른 라이브로 SPA 이동해도 720p로 시작하는지 확인.
5. 기능 OFF 후 새로고침 → 원래 화질로 복원되는지 확인.
   `localStorage.getItem('live-player-video-track')` 값도 함께 확인한다.
6. Windows에서 1080p로도 시험하되 GRID 팝업이 뜨면 즉시 720p로 되돌리고,
   `copy(__czpDiagnose())` 결과를 `docs/grid-diagnosis.md` 절차에 따라 남긴다.

## 7-4. 팔로잉 목록 정리 수동 검증

1. 설정 → **사이드바**에서 `팔로잉 목록 자동 펼치기`, `오프라인 채널 숨기기`가 ON인지 확인.
2. 치지직 새로고침 → 팔로잉 목록이 자동으로 펼쳐지고 오프라인 채널이 보이지 않는지 확인.
3. 방송이 시작/종료되면 자동 새로고침(10초) 뒤 목록이 갱신되는지 확인.
4. 두 옵션을 OFF로 바꾸면 새로고침 없이 숨김이 풀리는지 확인.
5. 즐겨찾기 그룹 정렬과 방송 시작/종료 토스트가 그대로 동작하는지 확인.

## 7-5. 마우스 휠 음량 조절 수동 검증

1. 설정 → **플레이어**에서 `마우스 휠 음량 조절`이 ON인지 확인.
2. 라이브/다시보기 플레이어의 **왼쪽 아래 볼륨바(버튼·슬라이더) 위**에서 휠을 굴려
   치지직 플레이어 볼륨 UI 와 볼륨 퍼센트 툴팁이 함께 5%씩 변하는지 확인한다.
   (슬라이더 `aria-valuenow`)
3. 플레이어 가운데·영상 위·채팅 영역 등 **볼륨바 밖**에서 휠을 굴렸을 때는 음량이
   변하지 않고 페이지 스크롤이 정상 동작하는지 확인한다.
4. 툴팁이 치지직 기본 버튼 툴팁과 같은 모양으로 볼륨 슬라이더 위에 표시되고,
   약 1초 뒤 사라지는지 확인한다.
5. 0% 로 내리면 음소거되고 툴팁이 `0%` 로 보이며, 다시 위로 굴리면 음소거가
   풀리며 소리가 나는지 확인.
6. Ctrl/Alt/Shift+휠은 음량이 변하지 않고 브라우저 기본 동작을 유지하는지 확인.
7. 전체화면에서도 툴팁이 보이는지, SPA 로 다른 방송·다시보기로 이동한 뒤에도
   볼륨바 위에서 휠이 동작하는지 확인.
8. 옵션을 OFF로 바꾸면 새로고침 없이 휠 음량 조절과 툴팁이 멈추는지 확인.

## 7-6. 화면 정리·공지사항 아이콘 수동 검증

1. 설정 → **화면 정리**에서 `사이드바 단어 필터`를 ON으로 바꾼다.
   기본 키워드 4개가 체크되어 있는지 확인한다.
2. 치지직 새로고침 → 사이드바에서 `인기 카테고리`, `방송 일정`, `파트너`,
   `서비스 바로가기` 섹션이 사라지는지 확인한다. 새로고침 없이도 반영되어야 한다.
3. `기본 메뉴 숨김`에서 2~5개를 선택 → 사이드바 상단 메뉴에서 해당 항목만 사라지는지 확인한다.
   5개를 넘게 선택할 수 없고, 최소 1개는 남는지 확인한다.
4. `헤더 탭 숨김`에서 `게임`, `e스포츠`를 선택 → 상단 주제 탭에서만 사라지는지 확인한다.
   `전체 선택` → 탭 영역이 통째로 사라지고, `전체 해제` → 원래대로 돌아오는지 확인한다.
5. `스튜디오`, `치즈`, `치트키`를 각각 켜고 끄며 해당 버튼만 사라지고 알림 버튼은 남는지 확인한다.
6. `공지사항 아이콘`을 ON → 알림 버튼 오른쪽에 확성기 아이콘이 생기는지 확인한다.
   클릭 → 최근 공지 목록이 드롭다운으로 표시되고, 항목 클릭 시 공지 페이지가 새 탭으로 열린다.
   바깥 클릭·ESC 로 닫히는지, 스크롤·창 크기 변경 시 위치가 따라오는지 확인한다.
7. DevTools → Network 에서 `notice.naver.com` 요청이 200이고 CORS 오류가 없는지 확인한다.
   비행기 모드 등으로 실패를 만들면 `다시 시도` 버튼이 보여야 한다.
8. 홈 → 라이브 → 다시보기로 SPA 이동한 뒤에도 숨김 상태와 공지 아이콘이 중복 없이
   유지되는지 확인한다. 새로고침 후에도 설정이 유지되는지 확인한다.
9. 모든 옵션을 OFF → 새로고침 없이 원래 UI 로 돌아오는지 확인한다.

## 8. Windows

`docs/windows-setup.md` 참고. **권장: 릴리스 zip 설치(빌드 불필요)**

```text
https://github.com/Yeonjaewoo/chzzk-plus-personal/releases/tag/latest
```

GitHub Actions(`Build installable extension`)가 `main` 푸시마다 테스트·빌드 후
`chzzk-plus-extension.zip`을 `latest` 릴리스에 첨부한다. zip을 풀고 `manifest.json`이
보이는 폴더를 `chrome://extensions`에 로드하면 된다.

직접 수정·디버깅할 때만 빌드한다:

```powershell
git clone https://github.com/Yeonjaewoo/chzzk-plus-personal.git
cd chzzk-plus-personal
npx --yes yarn@1.22.22 install --frozen-lockfile
npx --yes yarn@1.22.22 build
# chrome://extensions → 개발자 모드 → dist 폴더 로드
```

## 9. 주의

- 이 저장소는 **private 유지**. 광고 차단·GRID 우회·녹화 코드가 공개되면 약관/DMCA 리스크가 커진다.
- 실제 올인원 빌드는 `reference/`에만 두고 Git에 올리지 않는다. (`.gitignore` 처리됨)
- `dist/`, `node_modules/`는 커밋하지 않는다.
- 라이선스(`LICENSE`)와 원작자 표기는 유지한다.
