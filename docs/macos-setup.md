# macOS에서 설치하기

치지직 플러스 개인 포크를 macOS의 Chrome / Edge / Whale에 설치하는 절차.
소스는 GitHub 비공개 저장소(`Yeonjaewoo/chzzk-plus-personal`)에서 받는다.

## A. 릴리스 zip으로 설치 (권장 · 빌드 없음)

코드가 `main` 브랜치에 푸시되면 GitHub Actions가 자동으로 빌드해서 `latest` 릴리스에
`chzzk-plus-extension.zip`을 첨부한다.

1. 아래 주소에서 `chzzk-plus-extension.zip`을 내려받는다.

   ```text
   https://github.com/Yeonjaewoo/chzzk-plus-personal/releases/tag/latest
   ```

2. 압축을 풀면 `manifest.json`이 바로 보이는 폴더가 나온다.
3. Chrome 주소창에 `chrome://extensions` 입력
4. 오른쪽 위 **개발자 모드** 켜기
5. **압축해제된 확장 프로그램을 로드** 클릭 → 2번에서 푼 폴더 선택

## B. 자동 업데이트 (v2.7.0+, 권장)

v2.7.0부터는 릴리스 zip을 직접 교체할 필요 없이 macOS용 업데이터가
`chrome://extensions`에 로드된 폴더를 찾아 새 빌드로 갱신한다.

### B-1. 최초 한 번만 수동 설치

1. A절 절차대로 v2.7.0 이상을 한 번 설치한다.
2. `chrome://extensions`에서 버전이 **2.7.0 이상**인지 확인한다.
3. 치지직 탭을 새로고침해 새 content script까지 적용한다.

이후부터는 업데이터만 실행하면 된다. v2.1.0 이전에서 올리는 첫 업데이트만
`chrome://extensions`의 **새로고침(↻)** 을 한 번 눌러야 한다.

### B-2. 업데이터 내려받기

`latest` 릴리스 Assets에서 **`update-extension-macos.zip`** 을 내려받아 압축을 푼다.

```text
https://github.com/Yeonjaewoo/chzzk-plus-personal/releases/download/latest/update-extension-macos.zip
```

압축을 풀면 아래 두 파일이 나온다. 반드시 같은 폴더에 둔다.

```text
update-extension.command
update-extension.sh
```

예:

```text
~/CheesePlusUpdater/
├─ update-extension.command
└─ update-extension.sh
```

> **확장 폴더(`dist`) 안에 넣지 않는다.** 업데이터는 확장 폴더를 릴리스 내용으로
> 통째로 교체하므로, 그 안에 있던 업데이터 파일이 삭제된다. 실행 중인 스크립트가
> 스스로를 지우는 상황을 막기 위해 확장 폴더 안에서 실행하면 거부한다.
>
> ```text
> ~/CheesePlus/
> ├─ extension/   ← chrome://extensions 에 로드한 폴더
> └─ updater/     ← update-extension.command, update-extension.sh
> ```

### B-3. GitHub 인증 준비

비공개 저장소의 릴리스 자산을 받으려면 인증이 필요하다. 둘 중 하나를 쓴다.

**방법 1. GitHub CLI 사용 (권장)**

```bash
brew install gh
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
`gh`는 토큰을 macOS 키체인에 저장하므로 파일에 남지 않는다.

인증 확인:

```bash
gh auth status
gh release download latest -R Yeonjaewoo/chzzk-plus-personal -p update-extension-macos.zip -D /tmp --clobber
```

**방법 2. 토큰 환경 변수 사용**

GitHub → Settings → Developer settings → **Personal access tokens → Fine-grained tokens** →
Generate new token에서 만든다.

- Token name: `cheese-plus-updater`
- Repository access: **Only select repositories** → `Yeonjaewoo/chzzk-plus-personal`
- Permissions → Repository permissions → **Contents: Read-only**

현재 터미널에서만 쓸 때:

```bash
export GH_TOKEN="github_pat_..."
./update-extension.sh
```

계속 쓰려면 `~/.zshrc`에 `export GH_TOKEN="..."`를 추가한다. 토큰을 스크립트나
저장소 안에 직접 적지 않는다.

### B-4. 실행

Finder에서 `update-extension.command`를 더블클릭한다. 터미널에서 실행할 때는:

```bash
./update-extension.command
# 또는
./update-extension.sh
```

> 처음 내려받은 파일은 실행 권한이 없을 수 있다. 그럴 때는 한 번만 실행한다.
>
> ```bash
> chmod +x update-extension.command update-extension.sh
> ```
>
> macOS가 “확인되지 않은 개발자” 경고를 띄우면 파일을 오른쪽 클릭 → **열기**를 선택하거나,
> **시스템 설정 → 개인정보 보호 및 보안**에서 실행을 허용한다.

스크립트가 자동으로:

1. Chrome / Chrome Beta / Chrome Canary / Edge / Edge Beta / Whale 프로필의
   `Preferences`에서 압축해제 확장(`location=4`)을 찾고
2. 최신 `chzzk-plus-extension.zip`을 내려받아 임시 폴더에 풀고
3. 기존 확장 폴더를 `~/Library/Application Support/CheesePlusUpdater/backups`에 백업한 뒤
4. 새 빌드로 폴더를 교체하고 `manifest.json` / `build-info.json`을 검증한다.

이미 v2.1.0 이상이 실행 중이면 확장이 1분 이내에 디스크의 `build-info.json` 변화를
감지해 스스로 다시 로드한다. 확장 아이콘에 **↑** 배지가 뜨면 치지직 탭을
`Cmd+Shift+R`로 새로고침하면 된다. 배지가 1분 넘게 뜨지 않으면
`chrome://extensions`에서 **새로고침(↻)** 을 한 번 누른다.

업데이트 후 무엇이 바뀌었는지는 Releases 페이지에서 버전별로 볼 수 있다.

- 버전 릴리스: `https://github.com/Yeonjaewoo/chzzk-plus-personal/releases/tag/v<version>`
- 전체 목록: `https://github.com/Yeonjaewoo/chzzk-plus-personal/releases`
- `latest` 릴리스 본문에는 **이번 빌드 변경 사항**과 **버전 전체 변경 사항**이 함께 표시된다.

### B-5. 옵션

```bash
# 자동 탐지 대신 확장 폴더를 직접 지정
./update-extension.sh --extension-path "$HOME/CheesePlus/extension"

# 여러 브라우저 프로필에 같은 확장이 있으면 전부 업데이트
./update-extension.sh --all-profiles

# 이미 받아둔 zip으로 오프라인 업데이트
./update-extension.sh --archive-path "$HOME/Downloads/chzzk-plus-extension.zip"

# 백업 없이 빠르게 (롤백 불가)
./update-extension.sh --no-backup

# 같은 빌드를 강제로 다시 덮어쓰기
./update-extension.sh --force
```

- 자동 탐지는 확장 이름이 `치즈 플러스 (Cheese Plus)`인 항목을 우선한다.
  여러 개가 보이면 번호를 고르거나 `--all-profiles`를 쓴다.
- 소스 저장소 루트(`.git` 또는 `src`가 있는 폴더)는 실수로 지우지 않도록 거부한다.
- 백업은 최근 5개만 남기고 자동 정리한다.
- 파일 복사에 실패하면 백업에서 자동 복원한다.

## C. 문제가 생기면

- **`Permission denied`**: `chmod +x update-extension.command update-extension.sh`
- **`update-extension.sh를 찾지 못했습니다`**: 두 파일을 같은 폴더에 둔다.
- **확장을 찾지 못함**: `--extension-path`로 `chrome://extensions`에 로드한 폴더를 직접 지정한다.
- **GitHub 인증 오류**: `gh auth status`를 확인하거나 `GH_TOKEN`을 설정한다.
- **“확인되지 않은 개발자” 경고**: 파일을 오른쪽 클릭 → **열기**.
- **업데이트 후 기능이 안 보임**: `chrome://extensions`에서 새로고침(↻) 후 치지직 탭을
  `Cmd+Shift+R`로 새로고침한다.
- **GRID 우회가 필요 없음**: 설정 → **광고·화질**에서 **GRID 우회**를 끈다.
  광고 차단은 그대로 유지된다.
