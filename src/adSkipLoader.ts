/**
 * 광고 차단 설정 전달자 (ISOLATED world, document_start).
 *
 * 실제 후킹은 build 마지막에 manifest 에 추가되는 MAIN world content script
 * (ad-skip.js)가 document_start 에 직접 실행한다. 이 로더는 chrome.storage 설정을
 * postMessage 로 넘기고, MAIN 스크립트가 늦게 실행되어 최초 전송을 놓친 경우를
 * 대비해 요청에 응답한다.
 */
import { AD_SKIP_ENABLE, GRID_BYPASS_ENABLE } from './constants/storage';

const MESSAGE_SOURCE = 'czp-ad-skip';

let enabled = true;
let gridBypass = true;

const sendState = () => {
  window.postMessage({ source: MESSAGE_SOURCE, enabled, gridBypass }, '*');
};

// MAIN world 스크립트가 document_start 에 먼저 실행되면 이 로더의 최초 전송을
// 놓칠 수 있다. ad-skip.js 가 준비 직후 보내는 요청에 현재 값을 돌려준다.
window.addEventListener('message', event => {
  if (event.source && event.source !== window) return;
  if (event.data?.source !== 'czp-ad-skip-request') return;
  sendState();
});

chrome.storage.local.get([AD_SKIP_ENABLE, GRID_BYPASS_ENABLE], res => {
  enabled = res[AD_SKIP_ENABLE] !== false;
  gridBypass = res[GRID_BYPASS_ENABLE] !== false;
  sendState();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (!(AD_SKIP_ENABLE in changes) && !(GRID_BYPASS_ENABLE in changes)) return;
  if (AD_SKIP_ENABLE in changes) enabled = changes[AD_SKIP_ENABLE].newValue !== false;
  if (GRID_BYPASS_ENABLE in changes) gridBypass = changes[GRID_BYPASS_ENABLE].newValue !== false;
  sendState();
});
