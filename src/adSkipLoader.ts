/**
 * 광고 차단 설정 전달자 (ISOLATED world, document_start).
 *
 * 실제 fetch / XHR 후킹은 페이지 컨텍스트(MAIN world)에서만 가능하므로
 * public/ad-skip.js 를 <script src> 로 주입한다. chrome.* API 는 ISOLATED world 에서만
 * 쓸 수 있으므로, 저장된 설정을 postMessage 로 넘겨주는 역할만 담당한다.
 *
 * 스크립트는 기본값(켜짐)으로 즉시 동작하고, 로드가 끝난 뒤 설정을 다시 보내
 * "꺼짐" 상태와의 경합을 없앤다.
 */
import { AD_SKIP_ENABLE } from './constants/storage';

const SCRIPT_ID = 'czp-ad-skip-script';
const MESSAGE_SOURCE = 'czp-ad-skip';

let enabled = true;

const sendState = () => {
  window.postMessage({ source: MESSAGE_SOURCE, enabled }, '*');
};

const inject = () => {
  if (document.getElementById(SCRIPT_ID)) return;

  const script = document.createElement('script');
  script.id = SCRIPT_ID;
  script.src = chrome.runtime.getURL('ad-skip.js');
  script.addEventListener('load', () => {
    // 스크립트가 설치된 뒤 최신 설정을 한 번 더 전달한다.
    sendState();
    script.remove();
  });

  const root = document.head || document.documentElement;
  if (root) {
    root.appendChild(script);
  } else {
    document.addEventListener('DOMContentLoaded', inject, { once: true });
  }
};

inject();

chrome.storage.local.get([AD_SKIP_ENABLE], res => {
  enabled = res[AD_SKIP_ENABLE] !== false;
  sendState();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !(AD_SKIP_ENABLE in changes)) return;
  enabled = changes[AD_SKIP_ENABLE].newValue !== false;
  sendState();
});
