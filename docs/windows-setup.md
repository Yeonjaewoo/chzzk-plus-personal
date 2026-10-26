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

### zip 방식으로 업데이트 (수동 폴백)

자동 업데이트(B절)를 쓰면 이 절차는 필요 없다. 스크립트를 쓸 수 없을 때만 사용한다.

1. 위 릴리스 페이지에서 새 `chzzk-plus-extension.zip` 다운로드
2. 기존에 로드한 폴더를 새 파일로 교체 (또는 새 폴더에 풀기)
3. `chrome://extensions`에서 확장 프로그램의 **새로고침(↻)** 클릭
4. 치지직 탭에서 `Ctrl+Shift+R`
5. `chrome://extensions`의 확장 카드에서 버전이 **2.1.0 이상**인지 확인

> 비공개 저장소라서 GitHub 로그인이 필요하다. zip은 코드가 푸시될 때마다 자동으로 갱신된다.
> 릴리스가 아직 없으면 GitHub **Actions** 탭에서 `Build installable extension`을 수동 실행한다.

## B. 자동 업데이트 (v2.1.0+, 권장)

v2.1.0부터는 릴리스 zip을 직접 받아 압축을 풀고 확장을 다시 등록할 필요가 없다.
Windows용 업데이터가 `chrome://extensions`에 로드된 폴더를 찾아 새 빌드로 교체한다.

### B-1. 최초 한 번만 수동 설치

1. A절 절차대로 v2.1.0 이상을 한 번 설치한다.
2. `chrome://extensions`에서 버전이 **2.1.0**인지 확인한다.
3. 치지직 탭을 새로고침해 새 content script까지 적용한다.

이후부터는 업데이터만 실행하면 된다. v2.0.9에서 v2.1.0으로 올리는 첫 업데이트만
`chrome://extensions`의 **새로고침(↻)** 을 한 번 눌러야 한다.

### B-2. 업데이터 내려받기

`latest` 릴리스 Assets에서 아래 두 파일을 같은 폴더에 내려받는다.

```text
https://github.com/Yeonjaewoo/chzzk-plus-personal/releases/download/latest/update-extension.cmd
https://github.com/Yeonjaewoo/chzzk-plus-personal/releases/download/latest/update-extension.ps1
```

예: `C:\Users\<사용자>\CheesePlusUpdater\`에 두 파일을 둔다.
`.cmd`와 `.ps1`은 반드시 같은 폴더에 있어야 한다.

### B-3. GitHub 인증 준비

비공개 저장소의 릴리스 자산을 받으려면 인증이 필요하다. 둘 중 하나를 쓴다.

**GitHub CLI 사용 (권장)**

```powershell
winget install --id GitHub.cli
gh auth login
```

**토큰 환경 변수 사용**

GitHub에서 `Contents: Read` 권한의 fine-grained token을 만든 뒤 현재 PowerShell 세션에 넣는다.

```powershell
$env:GH_TOKEN = "github_pat_..."
```

업데이터는 `-Token` 인자, `GH_TOKEN`, `GITHUB_TOKEN` 순서로 토큰을 찾는다.
토큰을 파일에 저장하지 않는다.

### B-4. 실행

`update-extension.cmd`를 더블클릭한다. 스크립트가 자동으로:

1. Chrome / Edge / Whale 프로필의 `Preferences`에서 압축해제 확장(`location=4`)을 찾고
2. 최신 `chzzk-plus-extension.zip`을 내려받아 임시 폴더에 풀고
3. 기존 확장 폴더를 `%LOCALAPPDATA%\CheesePlusUpdater\backups`에 백업한 뒤
4. 새 빌드로 폴더를 교체하고 `manifest.json` / `build-info.json`을 검증한다.

이미 v2.1.0 이상이 실행 중이면 확장이 1분 이내에 디스크의 `build-info.json` 변화를
감지해 스스로 다시 로드한다. 확장 아이콘에 **↑** 배지가 뜨면 치지직 탭을
`Ctrl+Shift+R`로 새로고침하면 된다. 배지가 1분 넘게 뜨지 않으면
`chrome://extensions`에서 **새로고침(↻)** 을 한 번 누른다.

### B-5. 옵션

```powershell
# 자동 탐지 대신 dist 폴더를 직접 지정
.\update-extension.ps1 -ExtensionPath "C:\CheesePlus\dist"

# 여러 브라우저 프로필에 같은 확장이 있으면 전부 업데이트
.\update-extension.ps1 -AllProfiles

# 이미 받아둔 zip으로 오프라인 업데이트
.\update-extension.ps1 -ArchivePath "C:\Downloads\chzzk-plus-extension.zip"

# 백업 없이 빠르게 (롤백 불가)
.\update-extension.ps1 -NoBackup

# 같은 빌드를 강제로 다시 덮어쓰기
.\update-extension.ps1 -Force
```

- 자동 탐지는 확장 이름이 `치즈 플러스 (Cheese Plus)`인 항목을 우선한다.
  여러 개가 보이면 번호를 고르거나 `-AllProfiles`를 쓴다.
- 소스 저장소 루트(`.git` 또는 `src`가 있는 폴더)는 실수로 지우지 않도록 거부한다.
  반드시 `chrome://extensions`에 로드한 `dist` 폴더를 지정한다.
- 백업은 최근 5개만 남기고 자동 정리한다.
- 파일이 잠겨 복사에 실패하면 브라우저를 닫고 다시 실행한다. 스크립트는 실패 시
  백업에서 자동 복원한다.

## C. 직접 빌드해서 설치 (개발·수정 시)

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
치지직 탭을 새로고침한다. `dist/build-info.json`의 `buildId`가 바뀌면 v2.1.0 이상은
다음 주기(최대 1분)에 자동으로 다시 로드한다.

> 릴리스 zip으로 설치했다면 **B절의 자동 업데이트**를 따른다.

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
- **1080p에서 GRID 설치 팝업**: v2.1.0에도 GRID 우회가 포함되어 있다. 설정 → 광고·화질의
  **시작 화질 고정**을 켜고 1080p로 시험한다. 팝업이 계속 뜨면
  `docs/grid-diagnosis.md` 절차대로 `copy(__czpDiagnose())` 결과를 전달한다.
