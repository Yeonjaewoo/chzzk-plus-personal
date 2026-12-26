# 작업 인계 노트 (Handoff)

새 세션이나 새 PC에서 작업할 때 이 파일부터 읽습니다.  
과거 버전(v2.0 ~ v2.7)의 상세 구현 및 아키텍처 기록은 [`docs/history.md`](file:///Users/choiwoojae/Documents/치지직%20올인원/docs/history.md)에 보관되어 있습니다.  
최종 갱신: 2026-11-25

---

## 1. 프로젝트 개요

- **프로젝트**: 치지직 플러스(`cheese-plus`) 개인 포크 (**비배포·개인용**)
- **저장소**: `https://github.com/Yeonjaewoo/chzzk-plus-personal` (private)
- **기준/현재 버전**: 업스트림 v2.0.8 → **현재 v2.10.14** (오디오 압축 자동 활성화 버그 수정 및 명칭 통일)
- **외부 참조**: `reference/` 폴더에 4대 참조군(올인원 1.5.1, 리뉴얼 1.0.0, 라이트 `reference/lite/`, 커스텀 `reference/custom/`) 코드 보관 중 (.gitignore)

---

## 2. 확정 요구사항 진행 현황

| 우선순위   | 기능                                    | 상태 및 비고                                   |
| :--------- | :-------------------------------------- | :--------------------------------------------- |
| 절대 1순위 | 광고 차단 (Veta 전체 차단 + IMA 스킵)   | 구현 완료, Windows 실사용 확인 완료            |
| 절대 1순위 | 그리드 우회 (Windows 1080p CDN 직결)    | 구현 완료, Windows 실사용 확인 완료            |
| 필수       | 자동 통나무 수집 (다중 탭 리더 + 재생 가드)| 구현 완료, 실사이트 검증 대기                  |
| 필수       | 녹화 (WebM)                             | 구현 완료, 실사이트 검증 대기                  |
| 필수       | 스크린샷 (PNG / 클립보드)               | 구현 완료, 실사이트 검증 대기                  |
| 추가 1순위 | 시작 화질 고정 (localStorage 주입)      | 구현 완료, 확장 설치 상태 확인 대기            |
| 추가 1순위 | 마우스 휠 음량 조절 및 볼륨 툴팁        | 구현 완료, Windows 실사용 확인 완료            |
| 추가 1순위 | Chrome 사이드 패널 지원                 | 구현 완료, Windows 실사용 검증 대기            |
| 추가 1순위 | 화면 정리 (사이드바·헤더·홈 추천 숨김)  | 구현 완료 (v2.8.1 보정 완료)                   |
| 추가 1순위 | 공지사항 아이콘 및 드롭다운             | 구현 완료, Windows 실사용 검증 대기            |
| 추가 1순위 | **채팅 모아보기 (분할 패널 + 세션 유지)** | **구현 완료 (v2.9.0)**                         |
| 추가 1순위 | **블라인드 채팅 원문 복구 (호버/상시)** | **구현 완료 (v2.9.0)**                         |
| **예정**   | **채팅 키워드 필터, 사이드바 폴더, 데스크톱 알림** | **다음 순차 구현 예정**                       |

*제외 대상: GC 모니터, 정적 로고 고정, 설정 테마·확대, 초기 가이드, 셀렉터 피커, 실험실 기능.*

---

## 3. 버전별 작업 이력 요약

> v2.0.8 ~ v2.7.0의 기술 상세(암호화 터널 복호화, P2P 우회 규칙, 업데이터 메커니즘 등)는 [`docs/history.md`](file:///Users/choiwoojae/Documents/치지직%20올인원/docs/history.md)를 참고하세요.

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

## 4. 최근 작업 상세 (v2.9.0)

- **채팅 모아보기 (`src/feature/chatCollector.ts`, `src/utils/chatCollectorStore.ts`)**:
  - 올인원 1.5.1의 상단 분할 패널(Split View) UI 계승: 상단에 모아보기 창, 하단에 실시간 전체 채팅 동시 노출.
  - 마우스 드래그 실시간 높이 조절 바(100px~600px) 및 `chrome.storage.local` 저장.
  - 치지직 채팅 헤더에 원클릭 토글 아이콘 주입 및 단축키 `Ctrl+Shift+K` (Mac `Cmd+Shift+K`) 지원.
    - 헤더 아이콘 마운트 보정: `live_chatting_header_container` 및 헤더 버튼 래퍼 동등 형제 레벨 삽입, 28x28px 인라인 크기 강제, React 리렌더링 대비 1초 주기 재부착 가드.
  - `sessionStorage` 기반 채널별 격리 저장(`czp_collected_chats_<channelId>`):
    - 방송인 1 $\rightarrow$ 방송인 2 $\rightarrow$ 방송인 1로 복귀 시 이전 수집 내역 100% 복원.
    - 채널당 최대 200개 FIFO 큐 관리, 탭/브라우저 종료 시 자동 정리되어 브라우저 저장소 누수 방지.
  - 필터 대상: 스트리머(기본 ON), 매니저(기본 ON), 치즈/후원(기본 ON), 지정 시청자 닉네임 태그 목록.
    - 매니저 채팅 수집 보정: Chzzk `userRoleCode`(`channel_manager`, `chat_channel_manager` 등) 및 뱃지 키워드(`manager`, `매니저`, `관리자`) 포괄 감지, DOM 뱃지 이미지(`img[alt*="관리자"]`, `[title*="매니저"]` 등) 폴백 및 속성 변경(`attributes`) 옵저버 추가.
  - `public/inject.js`(MAIN world)에서 React Fiber 메시지 메타데이터(`role`, `donation`, `originalContent`, `msgId`)를 DOM 속성(`data-czp-*`)으로 선행 각인하여 content script 연동 신뢰성 극대화.

- **블라인드 채팅 원문 복구 (`src/feature/blindRestore.ts`)**:
  - 클린봇 또는 매니저/스트리머에 의해 가려진 메시지의 원본 텍스트 복구 기능.
  - React Fiber의 `originalContent` 및 DOM 렌더링 즉시 원문 인메모리 맵(최대 2,000개) 2중 백업.
  - 모드 지원: 마우스 호버 시 툴팁 형태 원문 표시(`hover`, 기본 권장) / 항상 원문 치환 표시(`always`).
  - 복원된 텍스트 앞에 `[원문]` 접두어 및 강조 이탤릭 스타일(`czp-blinded-restored`) 적용.
  - 기존 `czp-blind-remover`(완전 제거) 활성화 시 충돌 방지 가드 탑재.

- **설정 모달 Toss 카드 UI 개편 (`src/components/chatCollector/ChatCollectorSettings.tsx`, `src/App.tsx`)**:
  - '채팅' 탭 상단에 채팅 모아보기 카드(토글, 헤더 아이콘 토글, 수집 역할 3종 스위치, 지정 유저 닉네임 입력/목록) 추가.
  - 블라인드 챗 원문 복구 스위치 및 복구 모드 드롭다운(호버 / 항상) 추가.

- **번들 다이어트 및 코드 리팩토링**:
  - PNG 아이콘 4종 비표준 메타데이터(`caBX`) 제거로 아이콘 용량 92% 감축 (222KB → 18.4KB).
  - 미사용 `favicon.ico`(90KB), `vite.svg`(1.5KB), `vite-plugin-svgr` 의존성 완전 제거.
  - `hls.light.mjs` 적용으로 `vendor-hls` 청크 182KB 감축 (523KB → 341KB) 및 500KB 초과 청크 경고 소멸.
  - `src/page/lives.ts`와 `src/page/category.ts`의 차단 스트리머 필터 중복 로직을 `src/feature/block.ts`로 공통화.
  - `src/constants/class.ts` 내 미사용 레거시 선택자 정리 및 `README/` 내 미참조 고아 이미지(0~5.png, 938KB) 정리.
  - 최종 산출물: `dist` 1.3MB → 852KB (-34.5%), 배포 ZIP 403KB → 256KB (-36.5%).

- **홈 추천 섹션 숨김 (`src/feature/layoutCleanup.ts`)**:
  - 설정 → 화면 정리에 토글 추가 (기본 OFF).
  - `#layout-body` 아래 섹션 중 `추천콘텐츠`·`이런 채널도 마음에 드실 거예요!`(및 `거에요`) 정확 일치 섹션 숨김.
  - v2.8.1 보정: 그림 아트워크 기반 수동 추천 그룹(`isDefaultRecommendGroup()`) 중 기본 이미지(`pc_group_default.png`)를 사용하는 묶음 판별 숨김 처리. (커스텀 대회/이벤트 배너는 보존)
  - `data-czp-layout-hidden="true"` 속성과 전용 인라인 `<style>`로 제어하여 옵저버 루프 방지.

- **릴리스 배포 단일화 (`.github/workflows/build-release.yml`, 업데이터 스크립트)**:
  - 릴리스 목록 중간에 불필요하게 노출되던 `Latest build (태그: latest)` 롤링 릴리스 생성 스텝 제거.
  - Windows/macOS 업데이터(`update-extension.ps1`, `update-extension.sh`)가 GitHub 공식 최신 릴리스 엔드포인트(`releases/latest`)를 직접 참조하도록 표준화.
  - 기존 원격 저장소에 남아있던 `latest` 릴리스 및 태그 삭제 완료.

---

## 5. 다음 예정 작업 (TODO)

1. **채팅 필터 구현**: 키워드 및 정규식 차단, 닉네임 필터 (`reference/`의 채팅 세부 옵션 참고)
2. **사이드바 폴더 (채널 그룹화)**: 올인원 1.5.1의 즐겨찾기 그룹/폴더 기능 이식
3. **데스크톱 방송 알림**: 백그라운드 서비스 워커를 통한 팔로우 방송 시작 알림
4. **미완료 실사이트 검증**:
   - 맥북 PiP 전환 시 메인 화면 트랙패드 스크롤 정상 동작 확인 (`src/feature/scrollRestore.ts`)
   - 자동 통나무 수집(다중 탭 1개 탭 수집, 영상 재생 중 수집 여부)
   - 녹화(WebM 10초) 및 스크린샷 단축키(`Ctrl+Shift+S`)
   - Windows 환경 v2.8.1 홈 추천 콘텐츠 묶음 숨김 시각적 확인

---

## 6. 주요 파일 맵

| 경로 | 역할 |
| :--- | :--- |
| `reference/` | 올인원 리뉴얼("치즈 종합 도구" 1.0.0) 빌드 해제 코드 (코드 분석용) |
| `docs/feature-comparison.md` | 기존 올인원(1.5.1) vs 치지직 플러스 전체 기능 분석표 |
| `public/ad-skip.js` | 광고 차단 + 그리드(P2P) 우회 + 진단 스크립트 (MAIN world) |
| `src/feature/powerCollect.ts` | 자동 통나무 수집 (리더 선출 + 재생 가드) |
| `src/feature/recordCapture.ts` | 녹화 및 스크린샷 툴바 버튼 주입 |
| `src/feature/wheelVolume.ts` | 볼륨 컨트롤 마우스 휠 음량 조절 |
| `src/feature/scrollRestore.ts` | PiP 및 SPA 전환 시 메인 화면 스크롤 자동 복원 |
| `src/feature/layoutCleanup.ts` | 사이드바/헤더/홈 추천 숨김 및 공지사항 아이콘 |
| `src/App.tsx`, `App.css` | Toss 스타일 설정 화면 및 모달 UI |
| `scripts/releaseNotes.ts` | Conventional Commit 기반 릴리스 노트 자동 추출기 |

---

## 7. 빌드 및 검증 명령어

```sh
export PATH="/opt/homebrew/bin:$PATH"
npx --yes yarn@1.22.22 test     # 190개 전체 테스트 통과 확인
npx --yes yarn@1.22.22 lint     # ESLint 무경고 통과 (--max-warnings 0)
npx --yes yarn@1.22.22 build    # dist 및 dist/build-info.json 생성 확인
```

### 릴리스 배포 수칙
- `main` 브랜치에 푸시하면 GitHub Actions가 빌드 후 zip 및 업데이터를 GitHub Releases에 자동 배포합니다.
- 커밋 메시지는 Conventional Commit(`feat:`, `fix:` 등)으로 작성하되, **본문에 상세 bullet(무엇이/왜/어떻게)을 반드시 작성**해야 릴리스 노트에 반영됩니다.
- 본 저장소는 비공개(private)를 유지합니다.
