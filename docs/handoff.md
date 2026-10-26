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
| 필수       | 자동 통나무 수집                                   | 기존 구현 유지, 고도화 예정   |
| 필수       | 녹화                                               | 비활성 코드 재활성화 예정     |
| 필수       | 스크린샷                                           | 비활성 코드 재활성화 예정     |
| 추가 1순위 | 화질 고정, 채팅 필터, 사이드바 폴더, 데스크톱 알림 | 예정                          |

버릴 것: GC 모니터, 정적 로고 고정, 설정 테마·확대, 초기 가이드, 셀렉터 피커, 실험실 기능.

## 3. 완료된 작업

| 커밋      | 내용                                      |
| --------- | ----------------------------------------- |
| `b63e850` | 포크 기준선 + 개인 문서                   |
| `d041ba3` | 광고 차단 모듈 + Windows 설치 문서        |
| `f8763cf` | Veta 전체 차단 + Windows GRID 진단 수집기 |

### 광고 차단 (`public/ad-skip.js`)

- MAIN world, `document_start`, `all_frames`. `src/adSkipLoader.ts`가 주입 + 설정 전달.
- fetch / XHR 후킹. 7개 규칙: 배너, Veta(`gfp|call|vas|openrtb` 전체 메서드), `ad-polling` 스텁,
  `service/t` 광고 스케줄 제거, `live-detail`/`live-status`(`skipPreRollAd`, `dab`),
  `display-status` 스텁, `my-info` 광고 플래그 제거.
- 설정 키 `czp-ad-skip` (기본 ON). 설정 UI → **광고·화질**.
- 진단: `window.__czpDiagnose()` → JSON 문자열. 최근 재생 응답 3개 캡처 포함.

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
4. **자동 통나무 고도화** — `src/feature/powerCollect.ts` 유지 + 본방 우선/통계.
5. **녹화·스크린샷 재활성화** — `RecordButton.tsx`, `CaptureButton.tsx` (현재 deprecated/주석 처리).
   녹화 코드는 WebM으로 저장하면서 파일명을 `.mp4`로 붙이는 버그가 있음.
6. 채팅 필터 → 사이드바 폴더 → 데스크톱 알림.

## 6. 주요 파일

| 경로                                                    | 역할                                      |
| ------------------------------------------------------- | ----------------------------------------- |
| `public/ad-skip.js`                                     | 광고 차단 + GRID 진단 수집기 (MAIN world) |
| `src/adSkipLoader.ts`                                   | 광고 차단 설정 전달 (document_start)      |
| `src/constants/storage.ts`                              | 설정 키 (`AD_SKIP_ENABLE` 등)             |
| `src/background.ts`                                     | 기본값 등록                               |
| `src/App.tsx`                                           | 설정 UI. `section-ads` = 광고·화질        |
| `src/feature/powerCollect.ts`                           | 자동 통나무                               |
| `src/components/button/RecordButton/RecordButton.tsx`   | 녹화 (deprecated)                         |
| `src/components/button/CaptureButton/CaptureButton.tsx` | 스크린샷 (deprecated)                     |
| `src/page/live.ts`, `src/page/video.ts`                 | 녹화/캡처 마운트 지점 (주석 처리됨)       |
| `public/inject.js`                                      | MAIN world 주입 (현재 fiber로 채팅 처리)  |
| `tests/adSkip.test.ts`                                  | 광고 차단 회귀 테스트 12개                |

## 7. 검증

```sh
npx --yes yarn@1.22.22 install --frozen-lockfile
npx --yes yarn@1.22.22 test     # 19/19 통과
npx --yes yarn@1.22.22 build    # 성공
npx --yes yarn@1.22.22 lint     # 실패: src/utils/trace.ts 의 기존 오류 1건 (업스트림 원본 문제)
```

`lint` 오류는 우리 변경과 무관한 **기존 업스트림 문제**다. 고칠 때는 별도 커밋으로 분리한다.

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
