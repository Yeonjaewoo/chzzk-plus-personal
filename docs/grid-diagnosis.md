# Windows GRID 팝업·광고 진단

Windows에서 1080p를 선택하면 "그리드 프로그램 설치" 팝업이 뜨고 재생이 멈추거나,
광고가 계속 나오는 문제를 정확히 고치기 위한 자료 수집 절차.

## 왜 필요한가

예전 올인원 1.5.1은 Vue 플레이어의 `$store.dispatch("selectVideoTrack")`로 GRID 트랙을
건너뛰었다. 그런데 현재 치지직 플레이어는 React 기반으로 바뀌어 `__vue__`가 존재하지 않는다.
따라서 지금은 **어떤 요청/응답이 GRID와 광고를 결정하는지** 실제 데이터를 봐야 한다.

v2.1.0 기준으로는 다음을 자동으로 처리한다.

- `livePlaybackJson` / `service/t` 응답의 `p2pPath.cdn_url`을 직접 CDN 주소로 변환
- `p2pQuality`, `dab`, P2P 전용 트랙, `max-bitrate`, 화질 제한 상태 제거
- 암호화된 `service/t` 응답(`gfp-tunnel-response-v1`)을 복호화 직후 재작성
- IMA/보조 광고 영상 음소거·16배속·끝으로 이동·`ui_ad_skip` 콜백 호출

## 준비

1. Windows에 최신 `main` 브랜치를 받아 빌드하거나, 최신 릴리스 zip을 설치한다.
   (`docs/windows-setup.md` 참고)
2. `chrome://extensions`에서 확장을 새로고침하고, 치지직 탭도 완전히 새로고침한다.
3. 설정 → **광고·화질**에서 **광고 차단**이 켜져 있는지 확인한다.
4. Console에서 아래를 실행해 MAIN world 스크립트가 설치됐는지 확인한다.

   ```js
   typeof window.__czpAdSkip === 'object';
   ```

   `true`가 아니면 `ad-skip.js`가 주입되지 않은 것이다. 확장 새로고침 +
   `Ctrl+Shift+R` 후 다시 확인한다.

## 수집 절차

1. GRID 팝업이 뜨는 방송에 접속한다.
2. 1080p를 선택해 **팝업이 뜨는 순간까지** 진행한다.
3. `F12` → **Console** 탭을 연다.
4. 아래를 입력하고 Enter.

   ```js
   copy(__czpDiagnose());
   ```

   클립보드에 JSON이 복사된다.

5. 팝업이 뜬 상태에서 한 번 더 실행한다. (팝업 DOM 포함)
6. 복사한 JSON을 그대로 전달한다.

광고가 계속 나오는 경우에는 광고가 **재생되는 동안** 같은 명령을 실행한다.
`adSkip.stats.adVideos` / `adSkips`가 0이면 광고 영상 컨테이너를 찾지 못한 것이고,
`networkRewrites` / `tunnelRewrites`가 0이면 응답 재작성이 일어나지 않은 것이다.

## JSON에 들어가는 것

| 키                                | 내용                                                                |
| --------------------------------- | ------------------------------------------------------------------- |
| `platform`, `userAgent`, `uaData` | OS 판별에 쓰이는 값                                                 |
| `video`                           | 실제 재생 해상도·소스                                               |
| `adSkip.enabled`, `rules`         | 광고 차단 상태와 설치된 7개 규칙 이름                               |
| `adSkip.hits`                     | 광고 차단이 잡은 요청 기록 (최근 80개, 규칙 이름·URL·시각)          |
| `adSkip.stats`                    | 재작성·우회 동작 횟수 (아래 표 참고)                                |
| `captured`                        | `service/t`, `live-detail`, `live-status` 응답 **원본** (최근 3개)  |
| `grid.lines`, `grid.nodes`        | 화면에 뜬 "그리드" 문구·관련 DOM                                    |
| `resources`                       | m3u8 / p2p / grid / playback / service\/t 관련 요청 URL (최근 40개) |

### `adSkip.stats` 필드

| 필드              | 의미                                                 |
| ----------------- | ---------------------------------------------------- |
| `networkRewrites` | fetch/XHR 응답을 재작성하거나 스텁한 횟수            |
| `jsonRewrites`    | `JSON.parse` / `Response.json` 경유로 재작성한 횟수  |
| `tunnelDecrypts`  | `gfp-tunnel-response-v1` 형식으로 감지한 복호화 횟수 |
| `tunnelRewrites`  | 복호화 평문을 재작성한 횟수                          |
| `directTracks`    | `p2pPath`에서 직접 CDN 주소를 복원한 트랙 수         |
| `droppedTracks`   | 직접 CDN도 `path`도 없어 버린 P2P 전용 트랙 수       |
| `restrictions`    | `PLAYABLE_LOW_RESOLUTION` 등을 `PLAYABLE`로 푼 횟수  |
| `adVideos`        | 감지한 보조 광고 영상 수                             |
| `adSkips`         | `ui_ad_skip` 콜백을 호출해 광고를 넘긴 횟수          |
| `baitQueries`     | 광고 차단 감지용 `getComputedStyle` 베이트 응답 횟수 |

`captured`는 **재작성 전 원본**을 복사해 둔 것이다. 실제로 어떤 필드가 GRID를
결정하는지, 새 필드가 추가됐는지 확인할 때 쓴다.

## 추가 확인 명령

```js
// 규칙별 적중 횟수와 최근 기록
__czpAdSkip.hits();

// 재작성 통계만 보기
__czpAdSkip.stats();

// 디버그 로그 켜기 (새로고침 후 적용)
window.__czpAdSkipDebug = true;
```

## 받은 뒤 할 일

1. `captured`에서 GRID/P2P 트랙 필드 확인 (`p2pPath`, `cdn_url`, `service/t`, `media`,
   `encodingTrack`, `livePollingStatus`)
2. `adSkip.stats`에서 어느 단계가 0인지 확인
   - `directTracks=0` → `p2pPath`/`cdn_url` 형식이 바뀌었을 가능성
   - `tunnelRewrites=0`인데 `service/t`가 암호화 → AAD/label/IV 형식 변경 가능성
   - `tunnelDecrypts>0`인데 `tunnelRewrites=0` → 복호화는 됐지만 JSON/재작성 조건 불일치
   - `adVideos=0`인데 광고가 재생됨 → 광고 컨테이너 selector 변경 가능성
3. `ad-skip.js`의 응답 재작성 규칙 또는 광고 컨테이너 selector 보강
4. Windows에서 재검증
