import { VIDEO_LAYOUT_ID, WEBPLAYER_VIDEO } from '../constants/class';

import { log } from '../utils/log';
import { isVideoPage } from '../utils/page';
import { createReactElement, unmountReactElement, waitingElement } from '../utils/dom';

import AudioCompressorButton from '../components/button/AudioCompressorButton/AudioCompressorButton';

import { AUDIO_COMPRESSOR, RECORD_ENABLE, CAPTURE_ENABLE } from '../constants/storage';
import { findPlayerButtonList } from '../utils/playerDom';
import { mountRecordCaptureButtons } from '../feature/recordCapture';

const COMPRESSOR_ROOT_ID = 'chzzk-plus-compr-btns';
let mountingCompressor = false;

const ensureAudioCompressorButton = async (): Promise<void> => {
  if (mountingCompressor) return;
  mountingCompressor = true;

  try {
    const video = await waitingElement(WEBPLAYER_VIDEO, 10000);
    if (!video || !isVideoPage()) return;

    for (let i = 0; i < 20; i++) {
      const $btnList = findPlayerButtonList();
      if ($btnList) {
        const existing = document.getElementById(COMPRESSOR_ROOT_ID);
        if (existing && $btnList.contains(existing)) return;
        unmountReactElement(existing);

        const $AudioCompressorButton = document.createElement('div');
        $AudioCompressorButton.id = COMPRESSOR_ROOT_ID;
        $btnList.prepend($AudioCompressorButton);
        createReactElement($AudioCompressorButton, AudioCompressorButton);
        return;
      }

      await new Promise(resolve => window.setTimeout(resolve, 250));
    }
  } finally {
    mountingCompressor = false;
  }
};

export const editVideoPage = () => {
  if (!isVideoPage()) return;

  // 영상 Layout이 발견이 되었다면 content를 수정할 준비가 되었음.
  const $playerLayout = document.getElementById(VIDEO_LAYOUT_ID);
  if (!$playerLayout && !document.querySelector(WEBPLAYER_VIDEO)) {
    return;
  }

  // if (!document.getElementById("chzzk-plus-video-helper")) {
  //   // Feat: Helper 추가 (즐겨찾기, 녹화, 캡처) =========================================================
  //   const $videoTitle = document.querySelector(
  //     ".video_information_vod_data__rK6z-"
  //   );
  //   if ($videoTitle) {
  //     // const $liveTitle = $infoHeads[0] as HTMLElement;
  //     // $liveTitle.style.justifyContent = "space-between";
  //     const $videoHelper = document.createElement("div");
  //     $videoHelper.id = "chzzk-plus-video-helper";
  //     $videoHelper.style.marginLeft = "1rem";
  //     $videoTitle.appendChild($videoHelper);
  //     createReactElement($videoHelper, VideoHelper);
  //   }
  // }

  /*
    치지직내 PIP 기능 추가되어 제거함
    // // Feat: PIP 실행 버튼 추가 ==================================================================
    // if (!document.getElementById("chzzk-plus-video-btn")) {
    //   const $btn_list = document.querySelector(VIDEO_BUTTONS);
    //   // Feat: PIP 버튼 활성화 =========================================================
    //   const $pipButtonRoot = document.createElement("div");
    //   $pipButtonRoot.id = "chzzk-plus-video-btns";
    //   $btn_list?.prepend($pipButtonRoot);
    //   createReactElement($pipButtonRoot, PipButton);
    // }
  */
  chrome.storage.local.get([AUDIO_COMPRESSOR, RECORD_ENABLE, CAPTURE_ENABLE], res => {
    if (res[AUDIO_COMPRESSOR]) {
      ensureAudioCompressorButton().catch(() => {});
    } else {
      unmountReactElement(document.getElementById(COMPRESSOR_ROOT_ID));
    }

    const $btn_list = findPlayerButtonList();

    // Feat: 녹화, 스크린샷 활성화 ========================================================
    mountRecordCaptureButtons($btn_list, {
      record: Boolean(res[RECORD_ENABLE]),
      capture: Boolean(res[CAPTURE_ENABLE]),
    });
  });

  log('VIDEO PAGE 설정');
};
