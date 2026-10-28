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
