# Windows에서 빌드·설치하기

치지직 플러스 개인 포크를 Windows PC에서 빌드해 Chrome/Whale에 로드하는 절차.
소스는 GitHub 비공개 저장소(`Yeonjaewoo/chzzk-plus-personal`)에서 받는다.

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

## 5. 업데이트

Mac에서 수정 후 푸시하면 Windows에서:

```powershell
git pull
npx --yes yarn@1.22.22 build
```

그다음 `chrome://extensions`에서 확장 프로그램의 **새로고침(↻)** 버튼을 누르고,
치지직 탭을 새로고침한다.

## 6. 문제가 생기면

- **빌드 실패**: Node 버전을 확인한다. `node -v`가 20 미만이면 LTS로 교체.
- **확장이 로드되지 않음**: `dist/manifest.json`이 있는지 확인. `dist`가 아니라
  저장소 루트를 선택하면 실패한다.
- **설정이 안 보임**: 확장 아이콘을 눌러 설정 페이지가 열리는지 확인.
- **광고 차단이 안 됨**: 설정 → 광고·화질에서 **광고 차단**이 켜져 있는지 확인 후
  치지직 탭을 완전히 새로고침(`Ctrl+Shift+R`).
- **1080p에서 GRID 설치 팝업**: 설정 → 광고·화질의 **시작 화질 고정**이 켜져 있고
  선호 화질이 1080p이면 Windows에서 GRID 팝업이 뜰 수 있다. GRID 우회가 준비되기 전까지는
  720p를 권장한다. 팝업이 반복되면 시작 화질 고정을 OFF로 되돌린다.
