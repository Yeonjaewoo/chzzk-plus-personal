/**
 * 설정 화면을 Chrome 사이드 패널에서 열기 위한 도우미.
 *
 * sidePanel.open() 은 반드시 사용자 클릭과 같은 동기 흐름에서 호출해야 한다.
 * 그래서 창 ID 는 미리 읽어 두고, 클릭 핸들러에서는 저장된 ID 로 바로 연다.
 */
export function canOpenSidePanel(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    typeof chrome.sidePanel?.open === 'function' &&
    typeof chrome.windows?.getCurrent === 'function'
  );
}

export function getCurrentWindowId(): Promise<number | undefined> {
  return new Promise(resolve => {
    try {
      chrome.windows.getCurrent(window => resolve(window.id));
    } catch {
      resolve(undefined);
    }
  });
}

export function openSettingsSidePanel(windowId: number): Promise<void> {
  return chrome.sidePanel.open({ windowId });
}

/**
 * side_panel 을 선언하면 툴바 아이콘이 기본적으로 사이드 패널을 연다.
 * default_popup 설정 팝업이 계속 열리도록 그 동작을 끈다.
 */
export function disableSidePanelActionClick(): void {
  if (typeof chrome === 'undefined' || typeof chrome.sidePanel?.setPanelBehavior !== 'function') return;

  try {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => {
      // 사이드 패널 동작을 바꿀 수 없는 브라우저에서는 무시한다.
    });
  } catch {
    // 콜백 전용 구현 등 promise 를 돌려주지 않는 환경도 무시한다.
  }
}
