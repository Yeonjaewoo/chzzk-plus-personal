import { defineConfig, type Plugin } from 'vite';
import svgr from 'vite-plugin-svgr';
import react from '@vitejs/plugin-react-swc';
import { crx } from '@crxjs/vite-plugin';

import manifest from './manifest.json';
import { addMainWorldAdSkipContentScript } from './scripts/mainWorldContentScript';

/**
 * CRXJS 가 만드는 MAIN world 로더는 chrome.runtime.getURL 을 사용하므로 페이지
 * 컨텍스트에서 동작하지 않는다. build 마지막에 정적 public/ad-skip.js 를 직접
 * 가리키는 content script 항목을 manifest 에 넣는다.
 */
function mainWorldAdSkipManifest(): Plugin {
  return {
    name: 'czp-main-world-ad-skip-manifest',
    apply: 'build',
    enforce: 'post',
    closeBundle() {
      addMainWorldAdSkipContentScript();
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [svgr(), react(), crx({ manifest }), mainWorldAdSkipManifest()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-hls': ['hls.js'],
        },
      },
    },
  },
});
