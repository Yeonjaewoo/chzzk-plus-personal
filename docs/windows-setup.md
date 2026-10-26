# Windows에서 설치하기

치지직 플러스 개인 포크를 Windows PC에 설치하는 절차.
소스는 GitHub 비공개 저장소(`Yeonjaewoo/chzzk-plus-personal`)에서 받는다.

## A. 릴리스 zip으로 설치 (권장 · 빌드 없음)

코드가 `main` 브랜치에 푸시되면 GitHub Actions가 자동으로 빌드해서 `latest` 릴리스에
`chzzk-plus-extension.zip`을 첨부한다. Windows에서는 이 zip만 받으면 된다.

1. GitHub에 로그인한 브라우저에서 아래 주소를 연다.

   ```text
   https://github.com/Yeonjaewoo/chzzk-plus-personal/releases/tag/latest
   ```

   바로 다운로드:

   ```text
   https://github.com/Yeonjaewoo/chzzk-plus-personal/releases/download/latest/chzzk-plus-extension.zip
   ```

2. Assets에서 **`chzzk-plus-extension.zip`** 다운로드
3. 압축을 푼다. `manifest.json`이 바로 보이는 폴더가 나온다.
4. Chrome 주소창에 `chrome://extensions` 입력
5. 오른쪽 위 **개발자 모드** 켜기
6. **압축해제된 확장 프로그램을 로드** 클릭 → 3번에서 푼 폴더 선택

### zip 방식으로 업데이트

1. 위 릴리스 페이지에서 새 `chzzk-plus-extension.zip` 다운로드
2. 기존에 로드한 폴더를 새 파일로 교체 (또는 새 폴더에 풀기)
3. `chrome://extensions`에서 확장 프로그램의 **새로고침(↻)** 클릭
4. 치지직 탭에서 `Ctrl+Shift+R`
5. `chrome://extensions`의 확장 카드에서 버전이 **2.0.9 이상**인지 확인

> 비공개 저장소라서 GitHub 로그인이 필요하다. zip은 코드가 푸시될 때마다 자동으로 갱신된다.
> 릴리스가 아직 없으면 GitHub **Actions** 탭에서 `Build installable extension`을 수동 실행한다.

## B. 직접 빌드해서 설치 (개발·수정 시)

아래 1~6 절차를 따른다.

## 1. 준비물

- [Git for Windows](https://git-scm.com/download/win)
- [Node.js LTS](https://nodejs.org/) (20 이상. 22/24도 무방)
- Chrome 또는 네이버 웨일

## 2. 저장소 받기

비공개 저장소이므로 GitHub 로그인이 필요하다. GitHub Desktop을 쓰면 로그인 후
`File → Clone repository`에서 `Yeonjaewoo/chzzk-plus-personal`을 선택하면 된다.

터미널로 받을 경우:

```powershell
git clone https://github.com/Yeonjaewoo/chzzk-plus-personal.git
cd chzzk-plus-personal
```

## 3. 의존성 설치와 빌드

이 프로젝트는 yarn 1 락파일(`yarn.lock`)을 쓴다. yarn이 없으면 `npx`로 같은 버전을 실행한다.

```powershell
npx --yes yarn@1.22.22 install --frozen-lockfile
npx --yes yarn@1.22.22 build
```

성공하면 `dist` 폴더가 생긴다.

> 빌드 산출물(`dist`)은 Git에 올라가지 않는다. Windows에서 직접 빌드하는 방식이다.

## 4. Chrome에 로드

1. 주소창에 `chrome://extensions` 입력
2. 오른쪽 위 **개발자 모드** 켜기
3. **압축해제된 확장 프로그램을 로드** 클릭
4. 위에서 만든 `dist` 폴더 선택

웨일은 `whale://extensions`에서 동일하게 진행한다.

## 5. 직접 빌드 방식의 업데이트

Mac에서 수정 후 푸시하면 Windows에서:

```powershell
git pull
npx --yes yarn@1.22.22 build
```

그다음 `chrome://extensions`에서 확장 프로그램의 **새로고침(↻)** 버튼을 누르고,
치지직 탭을 새로고침한다.

> zip 방식으로 설치했다면 이 절차 대신 **A절의 zip 업데이트**를 따른다.

## 6. 문제가 생기면

- **릴리스 zip이 안 보임**: GitHub에 저장소 접근 권한이 있는 계정으로 로그인했는지 확인.
  그래도 없으면 **Actions** 탭에서 `Build installable extension`을 수동 실행한다.
- **zip을 풀었는데 `manifest.json`이 없음**: zip 안의 폴더가 아니라 상위 폴더를 선택한 경우다.
  `manifest.json`이 있는 폴더를 확장 로드 대상으로 선택한다.
- **빌드 실패**: Node 버전을 확인한다. `node -v`가 20 미만이면 LTS로 교체.
- **확장이 로드되지 않음**: 직접 빌드 방식이면 `dist/manifest.json`이 있는지 확인. `dist`가 아니라
  저장소 루트를 선택하면 실패한다.
- **설정이 안 보임**: 확장 아이콘을 눌러 설정 페이지가 열리는지 확인.
- **광고 차단이 안 됨**: 설정 → 광고·화질에서 **광고 차단**이 켜져 있는지 확인 후
  치지직 탭을 완전히 새로고침(`Ctrl+Shift+R`). Console에서 `typeof __czpAdSkip`이
  `'object'`인지, `__czpAdSkip.stats()`의 `networkRewrites`/`tunnelRewrites`가
  증가하는지 확인한다.
- **1080p에서 GRID 설치 팝업**: v2.0.9부터 GRID 우회가 포함됐다. 설정 → 광고·화질의
  **시작 화질 고정**을 켜고 1080p로 시험한다. 팝업이 계속 뜨면
  `docs/grid-diagnosis.md` 절차대로 `copy(__czpDiagnose())` 결과를 전달한다.
