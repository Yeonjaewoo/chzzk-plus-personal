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

> **확장 폴더(`dist`) 안에 넣지 않는다.** 업데이터는 확장 폴더를 릴리스 내용으로
> 통째로 교체(`robocopy /MIR`)하므로, 그 안에 있던 업데이터 파일이 삭제된다.
> 실행 중인 스크립트가 스스로를 지우는 상황을 막기 위해 확장 폴더 안에서 실행하면
> 스크립트가 거부한다. 확장 폴더와 업데이터 폴더를 분리해서 둔다.
>
> ```text
> C:\Users\<사용자>\CheesePlus\
> ├─ extension\   ← chrome://extensions 에 로드한 폴더
> └─ updater\     ← update-extension.cmd, update-extension.ps1
> ```

### B-3. GitHub 인증 준비

비공개 저장소의 릴리스 자산을 받으려면 인증이 필요하다. 둘 중 하나를 쓴다.

**방법 1. GitHub CLI 사용 (권장)**

```powershell
winget install --id GitHub.cli
```

설치 후 **새 PowerShell 창**을 열고 로그인한다.

```powershell
gh auth login
```

질문에는 아래처럼 답한다.

```text
? What account do you want to log into?          GitHub.com
? What is your preferred protocol ...?           HTTPS
? Authenticate Git with your GitHub credentials? Yes
? How would you like to authenticate?            Login with a web browser
```

표시되는 one-time code를 복사해 브라우저에 붙여넣는다. 이때 브라우저는
`Yeonjaewoo/chzzk-plus-personal` 저장소에 접근할 수 있는 계정으로 로그인되어 있어야 한다.
`gh`는 토큰을 Windows 자격 증명 관리자에 암호화해 저장하므로 파일에 남지 않는다.

인증 확인:

```powershell
gh auth status
gh release download latest -R Yeonjaewoo/chzzk-plus-personal -p update-extension.cmd -D $env:TEMP --clobber
```

두 번째 명령이 파일을 받으면 준비 끝이다.

**방법 2. 토큰 환경 변수 사용**

GitHub → Settings → Developer settings → **Personal access tokens → Fine-grained tokens** →
Generate new token에서 만든다.

- Token name: `cheese-plus-updater`
- Expiration: 원하는 기간 (최대 1년)
- Resource owner: `Yeonjaewoo`
- Repository access: **Only select repositories** → `Yeonjaewoo/chzzk-plus-personal`
- Permissions → Repository permissions → **Contents: Read-only**
  (`Metadata: Read-only`는 자동 포함)

생성 직후 한 번만 보이는 `github_pat_...` 값을 복사한다. 토큰은 다시 볼 수 없고,
파일이나 스크립트에 저장하지 않는다.

현재 PowerShell 창에서만 쓸 때:

```powershell
$env:GH_TOKEN = "github_pat_..."
.\update-extension.ps1
```

계속 쓰려면 사용자 환경 변수로 등록한다.

```powershell
setx GH_TOKEN "github_pat_..."
```

> `setx`는 **새로 만들어지는 프로세스**에만 적용된다. 이미 실행 중인 탐색기(Explorer)는
> 새 값을 모르므로, `.cmd`를 더블클릭할 때 토큰이 전달되지 않을 수 있다.
> 이 경우 로그아웃/로그인하거나, 새 PowerShell 창에서 `.cmd`를 실행하거나,
> `.\update-extension.ps1 -Token "github_pat_..."`처럼 인자로 넘긴다.

업데이터는 `-Token` 인자, `GH_TOKEN`, `GITHUB_TOKEN` 순서로 토큰을 찾는다.
`gh`가 설치되어 있어도 로그인되어 있지 않으면 자동으로 이 토큰 경로로 넘어간다.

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

업데이트 후 무엇이 바뀌었는지는 Releases 페이지에서 버전별로 볼 수 있다.

- 버전 릴리스: `https://github.com/Yeonjaewoo/chzzk-plus-personal/releases/tag/v<version>`
  (예: `v2.1.0`)
- 전체 목록: `https://github.com/Yeonjaewoo/chzzk-plus-personal/releases`
- `latest` 릴리스 본문에는 **이번 빌드 변경 사항**과 **버전 전체 변경 사항**이 함께 표시된다.
- 업데이터 마지막 줄에도 해당 버전 릴리스 주소가 출력된다.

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
- **`CredentialHelperSelector` 창이 뜸**: Git for Windows가 `git clone/pull/push` 때
  어떤 자격 증명 저장소를 쓸지 물어보는 창이다. 확장·업데이터와는 무관하다.
  **Git Credential Manager**를 선택하고 "Always use this from now on"을 체크하면 된다.
  다시 뜨지 않게 하려면 `git config --global credential.helper manager`.
  `store`는 토큰을 평문 파일로 저장하므로 고르지 않는다.
- **빌드 실패**: Node 버전을 확인한다. `node -v`가 20 미만이면 LTS로 교체.
- **확장이 로드되지 않음**: 직접 빌드 방식이면 `dist/manifest.json`이 있는지 확인. `dist`가 아니라
  저장소 루트를 선택하면 실패한다.
- **설정이 안 보임**: 확장 아이콘을 눌러 설정 페이지가 열리는지 확인.
- **광고 차단이 안 됨**: 설정 → 광고·화질에서 **광고 차단**이 켜져 있는지 확인 후
  치지직 탭을 완전히 새로고침(`Ctrl+Shift+R`). Console에서 `typeof __czpAdSkip`이
  `'object'`인지, `__czpAdSkip.stats()`의 `networkRewrites`/`tunnelRewrites`가
  증가하는지 확인한다.
- **1080p에서 GRID 설치 팝업**: 설정 → 광고·화질에서 **GRID 우회**가 켜져 있는지 확인한다.
  v2.7.0부터 광고 차단과 별도 토글이며, Windows에서는 켜 두어야 한다. 이어서
  **시작 화질 고정**을 켜고 1080p로 시험한다. 팝업이 계속 뜨면
  `docs/grid-diagnosis.md` 절차대로 `copy(__czpDiagnose())` 결과를 전달한다.
