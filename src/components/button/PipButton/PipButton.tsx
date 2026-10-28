// import "./PipButton.css";

import React from 'react';
import { VIDEO_PIP_BTN } from '../../../constants/class';
import { isTypingTarget } from '../../../utils/dom';

export default function PipButton() {
  React.useEffect(() => {
    const operatePIP = () => {
      const video = document.getElementsByTagName('video')[0];
      if (!video) return;

      const $pip_btn = document.querySelector(VIDEO_PIP_BTN) as HTMLButtonElement;
      $pip_btn?.click();
    };

    const captureEvent = (event: KeyboardEvent) => {
      const { target } = event;
      if (target instanceof HTMLElement)
        if (!isTypingTarget(target) && !event.ctrlKey) {
          // ]: 빨리 감기
          if (event.key === 'q' || event.key === 'Q') {
            operatePIP();
          }
        }
    };

    // Feat: 플레이커 키 단축키 활성화 =========================================================
    document.addEventListener('keydown', captureEvent);
    return () => {
      document.removeEventListener('keydown', captureEvent);
    };
  }, []);

  return <></>;
}
