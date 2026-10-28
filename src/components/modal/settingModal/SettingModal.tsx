import { useCallback, useEffect, useState } from 'react';

import { SETTING_MODAL } from '../../../constants/storage';
import App from '../../../App';
import CloseButton from '../../button/CloseButton/CloseButton';
import './SettingModal.css';

export default function SettingModal() {
  const [open, setOpen] = useState<boolean>(false);

  const close = useCallback(() => {
    chrome.storage.local.set({ [SETTING_MODAL]: false });
  }, []);

  useEffect(() => {
    const handleChange = (changes: { [key: string]: chrome.storage.StorageChange }) => {
      if (SETTING_MODAL in changes) {
        setOpen(!!changes[SETTING_MODAL].newValue);
      }
    };

    chrome.storage.onChanged.addListener(handleChange);
    chrome.storage.local.get([SETTING_MODAL], res => {
      if (res[SETTING_MODAL]) {
        setOpen(true);
      }
    });

    return () => chrome.storage.onChanged.removeListener(handleChange);
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [close, open]);

  return (
    <>
      {open && (
        <div className="czp-setting-modal-layer" onMouseDown={close}>
          <div
            className="czp-setting-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="czp-setting-modal-title"
            onMouseDown={event => event.stopPropagation()}
          >
            <div className="czp-setting-modal-head">
              <div className="czp-setting-modal-head-copy">
                <span>CHZZK PLUS</span>
                <h3 id="czp-setting-modal-title">치즈 플러스</h3>
              </div>
              <CloseButton aria-label="설정 닫기" onClick={close} />
            </div>
            <App />
          </div>
        </div>
      )}
    </>
  );
}
