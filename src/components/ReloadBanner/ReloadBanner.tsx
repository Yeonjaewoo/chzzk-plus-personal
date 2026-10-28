import { useEffect, useState } from 'react';

import './ReloadBanner.css';

interface ReloadBannerProps {
  watchKeys: string[];
}

function isPopupContext() {
  return window.location.protocol === 'chrome-extension:';
}

function ReloadBanner({ watchKeys }: ReloadBannerProps) {
  const [needsReload, setNeedsReload] = useState(false);

  useEffect(() => {
    const watchSet = new Set(watchKeys);

    const handleChanged = (changes: { [key: string]: chrome.storage.StorageChange }, areaName: string) => {
      if (areaName !== 'local') return;

      const hasRelevantChange = Object.keys(changes).some(key => watchSet.has(key));
      if (hasRelevantChange) {
        setNeedsReload(true);
      }
    };

    chrome.storage.onChanged.addListener(handleChanged);
    return () => chrome.storage.onChanged.removeListener(handleChanged);
  }, [watchKeys]);

  if (!needsReload) return null;

  const handleReload = () => {
    if (isPopupContext()) {
      // 팝업: 확장 프로그램이 동작 중인 활성 탭을 새로고침
      chrome.tabs.query({ active: true, currentWindow: true }, tabs => {
        const tabId = tabs[0]?.id;
        if (tabId !== undefined) {
          chrome.tabs.reload(tabId);
        }
        window.close();
      });
    } else {
      // 모달: 사이트에 직접 주입된 상태이므로 현재 페이지를 새로고침
      window.location.reload();
    }
  };

  return (
    <button type="button" className="czp-reload-banner" onClick={handleReload}>
      <span className="czp-reload-banner-text">변경한 설정을 적용하려면 새로고침이 필요합니다</span>
      <span className="czp-reload-banner-action">새로고침</span>
    </button>
  );
}

export default ReloadBanner;
