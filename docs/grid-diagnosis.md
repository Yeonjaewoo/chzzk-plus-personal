# Windows GRID 팝업 진단

Windows에서 1080p를 선택하면 "그리드 프로그램 설치" 팝업이 뜨고 재생이 멈추는 문제를
정확히 고치기 위한 1회성 자료 수집 절차.

## 왜 필요한가

예전 올인원 1.5.1은 Vue 플레이어의 `$store.dispatch("selectVideoTrack")`로 GRID 트랙을
건너뛰었다. 그런데 현재 치지직 플레이어는 React 기반으로 바뀌어 `__vue__`가 존재하지 않는다.
따라서 지금은 **어떤 요청/응답이 GRID를 결정하는지** 실제 데이터를 봐야 한다.

## 준비

1. Windows에 최신 `main` 브랜치를 받아 빌드한다. (`docs/windows-setup.md` 참고)
2. `chrome://extensions`에서 확장을 새로고침하고, 치지직 탭도 완전히 새로고침한다.
3. 설정 → **광고·화질**에서 **광고 차단**이 켜져 있는지 확인한다.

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

> `__czpDiagnose()`가 없다면 `ad-skip.js`가 주입되지 않은 것이다.
> 확장 새로고침 + `Ctrl+Shift+R` 후 다시 시도한다.

## JSON에 들어가는 것

| 키                                | 내용                                                           |
| --------------------------------- | -------------------------------------------------------------- |
| `platform`, `userAgent`, `uaData` | OS 판별에 쓰이는 값                                            |
| `video`                           | 실제 재생 해상도·소스                                          |
| `captured`                        | `service/t`, `live-detail`, `live-status` 응답 원본 (최근 3개) |
| `grid.lines`, `grid.nodes`        | 화면에 뜬 "그리드" 문구·관련 DOM                               |
| `resources`                       | m3u8 / p2p / grid 관련 요청 URL                                |
| `adSkip.hits`                     | 광고 차단이 잡은 요청 기록                                     |

`captured`에 재생 트랙·DRM·P2P 정보가 들어 있어 GRID 회피 규칙을 만들 수 있다.

## 받은 뒤 할 일

1. `captured`에서 GRID/P2P 트랙 필드 확인
2. `ad-skip.js`의 응답 재작성 규칙에 GRID 제거 추가
3. 필요하면 HLS 플레이리스트에서 GRID 변형을 숨기는 규칙 추가
4. Windows에서 재검증
