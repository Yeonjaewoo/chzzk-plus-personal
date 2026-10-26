# 작업 인계 노트 (Handoff)

새 세션/새 PC에서 이어서 작업할 때 이 파일부터 읽는다.
최종 갱신: 2026-10-26

## 1. 프로젝트

- 치지직 플러스(`cheese-plus`) 개인 포크. **비배포·개인용**.
- 저장소: `https://github.com/Yeonjaewoo/chzzk-plus-personal` (**private**)
- `origin` = 내 저장소, `upstream` = `kyechan99/chzzk-plus` (MIT, 원작자 표기 유지)
- 기준 버전: 업스트림 v2.0.8 (`fb3f219`)

## 2. 확정 요구사항

| 우선순위   | 기능                                               | 상태                          |
| ---------- | -------------------------------------------------- | ----------------------------- |
| 절대 1순위 | 광고 차단                                          | 구현 완료, 실사이트 검증 대기 |
| 절대 1순위 | 그리드 우회 (Windows 1080p)                        | 진단 대기                     |
| 필수       | 자동 통나무 수집                                   | 구현 완료, 실사이트 검증 대기 |
| 필수       | 녹화                                               | 구현 완료, 실사이트 검증 대기 |
| 필수       | 스크린샷                                           | 구현 완료, 실사이트 검증 대기 |
| 추가 1순위 | 화질 고정, 채팅 필터, 사이드바 폴더, 데스크톱 알림 | 예정                          |

버릴 것: GC 모니터, 정적 로고 고정, 설정 테마·확대, 초기 가이드, 셀렉터 피커, 실험실 기능.

## 3. 완료된 작업

| 커밋      | 내용                                      |
| --------- | ----------------------------------------- |
| `b63e850` | 포크 기준선 + 개인 문서                   |
| `d041ba3` | 광고 차단 모듈 + Windows 설치 문서        |
| `f8763cf` | Veta 전체 차단 + Windows GRID 진단 수집기 |
| `bf2776a` | 녹화·스크린샷 버튼 재활성화               |
| `39eebdd` | 자동 통나무 다중 탭 리더·재생 조건 적용   |

### 광고 차단 (`public/ad-skip.js`)

- MAIN world, `document_start`, `all_frames`. `src/adSkipLoader.ts`가 주입 + 설정 전달.
- fetch / XHR 후킹. 7개 규칙: 배너, Veta(`gfp|call|vas|openrtb` 전체 메서드), `ad-polling` 스텁,
  `service/t` 광고 스케줄 제거, `live-detail`/`live-status`(`skipPreRollAd`, `dab`),
  `display-status` 스텁, `my-info` 광고 플래그 제거.
- 설정 키 `czp-ad-skip` (기본 ON). 설정 UI → **광고·화질**.
- 진단: `window.__czpDiagnose()` → JSON 문자열. 최근 재생 응답 3개 캡처 포함.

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

## 4. 실측 조사 결과 (2026-10-26, macOS 크롬)

- 현재 치지직 플레이어는 **React + MSE(HLS)**. 페이지 전체에 `__vue__` 없음.
  → 기존 1.5.1의 `$store.dispatch("selectVideoTrack")` 방식은 **사용 불가**.
- 라이브 스트림: `livecloud.pstatic.net` HLS. `1080p/720p/480p/360p` 변형 제공.
- 플레이어 설정 메뉴에 1080p(원본) 60fps가 정상 노출됨.
- 광고: `nam.veta.naver.com`(gfp/call/vas), `siape.veta.naver.com/openrtb`,
  **Google IMA**(`imasdk.googleapis.com`, `s0.2mdn.net`)도 로드됨. IMA는 아직 차단하지 않음(관찰 단계).
- Windows에서는 1080p 선택 시 **GRID 프로그램 설치 팝업**이 뜨고 재생이 멈춘다고 함.
  macOS에서는 재현되지 않음 → OS 기반 분기로 추정.

## 5. 다음 작업

1. **Windows GRID 진단 수집** — `docs/grid-diagnosis.md` 절차대로 `copy(__czpDiagnose())` 실행 후 JSON 확보.
2. 받은 JSON의 `captured`에서 GRID/P2P 필드 확인 → `ad-skip.js`에 제거 규칙 추가.
3. **화질 고정** — 플레이어 설정 메뉴 클릭 기반 고정 + 주기적 재적용.
4. **녹화·스크린샷·자동 통나무 실사이트 검증** — 아래 7-1, 7-2 절차.
5. 채팅 필터 → 사이드바 폴더 → 데스크톱 알림.

## 6. 주요 파일

| 경로                                                    | 역할                                           |
| ------------------------------------------------------- | ---------------------------------------------- |
| `public/ad-skip.js`                                     | 광고 차단 + GRID 진단 수집기 (MAIN world)      |
| `src/adSkipLoader.ts`                                   | 광고 차단 설정 전달 (document_start)           |
| `src/constants/storage.ts`                              | 설정 키 (`AD_SKIP_ENABLE` 등)                  |
| `src/background.ts`                                     | 기본값 등록                                    |
| `src/App.tsx`                                           | 설정 UI. `section-ads` = 광고·화질             |
| `src/feature/powerCollect.ts`                           | 자동 통나무 (API + 버튼 + 리더)                |
| `src/utils/powerDom.ts`                                 | 통나무 버튼 판별, 재생 상태 확인               |
| `src/feature/recordCapture.ts`                          | 녹화·스크린샷 버튼 마운트                      |
| `src/utils/capture.ts`                                  | 메인 영상 선택, 파일명/MIME, 다운로드/클립보드 |
| `src/components/button/RecordButton/RecordButton.tsx`   | 녹화                                           |
| `src/components/button/CaptureButton/CaptureButton.tsx` | 스크린샷                                       |
| `src/page/live.ts`, `src/page/video.ts`                 | 녹화/스크린샷 마운트 지점                      |
| `public/inject.js`                                      | MAIN world 주입 (현재 fiber로 채팅 처리)       |
| `tests/adSkip.test.ts`                                  | 광고 차단 회귀 테스트 12개                     |
| `tests/capture.test.ts`                                 | 녹화·스크린샷 회귀 테스트 6개                  |
| `tests/powerCollect.test.ts`                            | 통나무 버튼·재생 조건 회귀 테스트 7개          |

## 7. 검증

```sh
npx --yes yarn@1.22.22 install --frozen-lockfile
npx --yes yarn@1.22.22 test     # 32/32 통과
npx --yes yarn@1.22.22 build    # 성공
npx --yes yarn@1.22.22 lint     # 실패: src/utils/trace.ts 의 기존 오류 1건 (업스트림 원본 문제)
```

`lint` 오류는 우리 변경과 무관한 **기존 업스트림 문제**다. 고칠 때는 별도 커밋으로 분리한다.
변경 파일만 대상으로 한 ESLint 검사는 통과한다.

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

## 8. Windows

`docs/windows-setup.md` 참고.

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
