import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react-swc';
import { crx } from '@crxjs/vite-plugin';

import manifest from './manifest.json';
import { createBuildInfo, writeBuildInfo } from './scripts/buildInfo';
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

const BUILD_INFO = createBuildInfo();

/**
 * 실행 중인 확장 프로그램이 디스크의 build-info.json 을 주기적으로 읽어
 * 새 빌드가 내려왔는지 확인한다. buildId 는 빌드마다 고유하다.
 */
function buildInfoFile(): Plugin {
  return {
    name: 'czp-build-info-file',
    apply: 'build',
    enforce: 'post',
    closeBundle() {
      writeBuildInfo(resolve(process.cwd(), 'dist/build-info.json'), BUILD_INFO);
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  define: {
    __CZP_BUILD_INFO__: JSON.stringify(BUILD_INFO),
  },
  resolve: {
    alias: {
      'hls.js': 'hls.js/dist/hls.light.mjs',
    },
  },
  plugins: [react(), crx({ manifest }), mainWorldAdSkipManifest(), buildInfoFile()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/hls.js')) {
            return 'vendor-hls';
          }
        },
      },
    },
  },
});
