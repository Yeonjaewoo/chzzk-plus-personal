/**
 * 광고 차단·GRID(P2P) 우회 — MAIN world(document_start) 스크립트.
 *
 * 치지직 페이지가 스스로 호출하는 fetch / XMLHttpRequest / JSON.parse /
 * WebCrypto.subtle.decrypt 를 후킹해서 광고 응답과 재생 정보를 "차단 / 스텁 /
 * 재작성" 한다. 확장 권한(host permission)이나 declarativeNetRequest 없이 페이지
 * 컨텍스트에서만 동작하므로 사이트 CSP·권한 영향이 작다.
 *
 * GRID 우회와 암호화된 service/t 처리, 광고 재생 건너뛰기 규칙 일부는
 * Chzzk P2P Bypass v2.1.3.261012.1 (NoCompromise, MIT,
 * https://greasyfork.org/scripts/565645-chzzk-p2p-bypass) 를 참고해 이식했다.
 * 원본 아이디어와 규칙을 만든 원작자에게 감사한다.
 *
 * 설정 토글은 ISOLATED world 의 adSkipLoader 가 postMessage 로 전달한다.
 * 기본값은 켜짐이며, 스크립트가 준비되기 전 요청도 놓치지 않기 위함이다.
 */
(function () {
  'use strict';

  if (window.__czpAdSkipInstalled) return;
  window.__czpAdSkipInstalled = true;

  // 페이지가 훅을 덮어쓰기 전에 원본 함수를 잡아 둔다.
  const nativeJsonParse = JSON.parse;
  const nativeJsonStringify = JSON.stringify;
  const nativeAtob = typeof window.atob === 'function' ? window.atob.bind(window) : null;
  const utf8Decoder = typeof TextDecoder === 'function' ? new TextDecoder('utf-8', { fatal: true }) : null;
  const utf8Encoder = typeof TextEncoder === 'function' ? new TextEncoder() : null;
  const enqueueMicrotask =
    typeof queueMicrotask === 'function' ? queueMicrotask.bind(window) : callback => Promise.resolve().then(callback);

  const state = {
    enabled: true,
    gridBypass: true,
    hits: [],
  };
  const stats = {
    networkRewrites: 0,
    jsonRewrites: 0,
    tunnelDecrypts: 0,
    tunnelRewrites: 0,
    directTracks: 0,
    droppedTracks: 0,
    restrictions: 0,
    adVideos: 0,
    adSkips: 0,
    baitQueries: 0,
    chunklistRewrites: 0,
  };
  const MAX_HITS = 80;

  /** 재생 정보(playback) 응답을 진단용으로 보관한다. Windows GRID 문제 분석에 쓴다. */
  const CAPTURE_LIMIT = 3;
  const CAPTURE_MAX_BYTES = 300_000;
  const PLAYBACK_HINTS = [/service\/t/, /live-detail/, /live-status/, /live-playback-json-meta/, /playback/i];
  const captured = [];

  const PLAYBACK_FIELDS = [
    'livePlaybackJson',
    'liveRewindPlaybackJson',
    'radioModePlaybackJson',
    'previewPlaybackJson',
    'playbackJson',
  ];
  const PLAYBACK_FIELD_SET = new Set(PLAYBACK_FIELDS);
  const PLAYBACK_FIELD_PATTERN = /playbackJson$/i;
  const RESTRICTED_STATUSES = new Set(['PLAYABLE_LOW_RESOLUTION', 'FORCE_LOW_RESOLUTION']);
  const TRUSTED_CDN_SUFFIXES = ['pstatic.net', 'navercdn.com'];
  const P2P_METADATA_KEYS = new Set(['p2p', 'p2ppath', 'p2ppathurlencoding', 'p2pquality']);
  const TUNNEL_LABEL = 'gfp-tunnel-response-v1';
  const TUNNEL_LABEL_BYTES = utf8Encoder ? utf8Encoder.encode(TUNNEL_LABEL) : null;
  const MAX_TUNNEL_JSON_BYTES = 4 * 1024 * 1024;

  const AUXILIARY_VIDEO_SELECTORS = [
    "[data-role='adVideoContainerEl']",
    "[data-role='imaAdContainerEl']",
    "[data-role='gvAdContainerEl']",
    '#midAdVideoContainer',
    '#midAdPlayerWrapper',
  ];
  const AUXILIARY_UI_SELECTORS = [
    "[data-role='adPlayerInterface']",
    "[data-role='adControlEl']",
    "[data-role='adBtnControlEl']",
    "[data-role='countDownEl']",
    "[data-role='countDownTxt']",
    "[data-role='skipBtn']",
    "[data-role='skipInfo']",
    "[data-role='adLink']",
    "[data-role='providerArea']",
    "[data-role='smrPostrollNoticeArea']",
    "[data-role='smrPostrollNoticeAreaTxt']",
    "[data-role='smrRemindBannerArea']",
    "[data-role='smrRemindBannerBtnClose']",
    "[data-role='smrRemindBannerLink']",
    "[data-role='smrRemindTextArea']",
    "[data-role='smrRemindTextBtnClose']",
    "[data-role='smrRemindTextBtnUnfold']",
    "[data-role='smrRemindTextItem']",
    "[data-role='smrRemindTextLink']",
    'pzp-ad-break-indicator',
    '.pzp-ad-break-indicator',
    'pzp-midroll-dimmed',
    '.pzp-midroll-dimmed',
    'pzp-ad-click-through-button',
    '.webplayer-internal-core-ad-ui',
    '.advertisement_guide',
  ];
  const AUXILIARY_VIDEO_SELECTOR = AUXILIARY_VIDEO_SELECTORS.join(',');
  const AUXILIARY_UI_SELECTOR = AUXILIARY_UI_SELECTORS.join(',');
  const AD_SIGNAL_REJECTION = 'AD_NOT_DISPLAYED';
  const AD_SIGNAL_ADVANCE = 'ui_ad_skip';

  // CHZZK의 광고 차단 감지기는 아래 클래스가 실제로 보이는지 getComputedStyle 로
  // 검사한다. 정확히 일치하는 요소에만 보이는 것처럼 응답한다.
  const AD_BAIT_CLASSES = new Set([
    'banner_ad_wrapper',
    'TopAdBox',
    'ad--dart',
    'ad-container-side',
    'ad-tag__wrapper',
    'ad_regular1',
    'ad_slot_inread',
    'adguru-modal-popup',
    'ads_box_headline',
    'adsmedrect',
    'advert-loader',
    'advertisementContainer',
    'advertising-top-box',
    'artnet-ads-ad',
    'dianomi_context',
    'divAdright',
    'footer__ads--content',
    'header-article-ads',
    'header-bannerad',
    'incontentAd',
    'js-anchor-ad',
    'module-box-ads',
    'moduletable_advertisement',
    'news-ad-square-a',
    'nfy-ad-wrapper',
    'rekl_left',
    'sidebar-advert',
    'slideshow-ad-wrapper',
    'widget--local-ads',
    'zaf-adhesion-container',
    'zerg-widget',
  ]);
  const adBaitCache = new WeakMap();

  let playbackAdvanceListeners = null;
  const auxiliaryVideoState = new WeakMap();

  /** 광고 응답으로 판별하는 규칙들. 위에서부터 먼저 일치하는 하나만 적용된다. */
  const RULES = createRules();

  function createRules() {
    const BANNER_RE =
      /^https:\/\/nng-phinf\.pstatic\.net\/[A-Za-z]+\/[A-Za-z0-9._-]+\/Banner_[A-Za-z0-9_-]+\.[A-Za-z]+$/;
    // nam.veta.naver.com, siape.veta.naver.com 등 Veta 광고 도메인의 모든 요청을 막는다.
    const VETA_RE = /veta\.naver\.com\//;
    const isServiceT = url => url.includes('/service/t/') || url.includes('/chzzk/t/');

    return [
      {
        label: '배너 이미지 차단',
        action: 'block',
        scope: 'ad',
        match: url => BANNER_RE.test(url),
      },
      {
        label: 'Veta 광고 차단',
        action: 'block',
        scope: 'ad',
        match: url => VETA_RE.test(url),
      },
      {
        label: 'ad-polling 차단',
        action: 'stub',
        scope: 'ad',
        match: url => url.includes('ad-polling'),
        body: () => ({ code: 200, message: null, content: null }),
      },
      {
        label: 'service/t 광고 스케줄·GRID 재작성',
        action: 'rewrite',
        scope: 'both',
        match: url => isServiceT(url),
        mutate: rewriteServicePayload,
      },
      {
        label: 'live-detail/live-status 광고·GRID 재작성',
        action: 'rewrite',
        scope: 'both',
        match: url =>
          url.includes('live-detail') ||
          url.includes('live-status') ||
          url.includes('live-playback-json-meta'),
        mutate: rewriteLiveDetail,
      },
      {
        label: 'display-status 광고 비활성화',
        action: 'stub',
        scope: 'ad',
        match: url => url.includes('display-status'),
        body: () => ({
          code: 200,
          message: null,
          content: { playerAdDisplayResponse: { preRoll: false, midRoll: false } },
        }),
      },
      {
        label: 'my-info 광고 플래그 제거',
        action: 'rewrite',
        scope: 'ad',
        match: url => url.includes('my-info'),
        mutate: prunePlayerAdFlag,
      },
    ];
  }

  // ── 공용 ───────────────────────────────────────────────────────

  const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

  function trace(label, url) {
    state.hits.push({ label: label, url: url, at: Date.now() });
    if (state.hits.length > MAX_HITS) state.hits.shift();
    if (window.__czpAdSkipDebug) console.debug('[czp:ad-skip]', label, url);
  }

  function capture(url, data) {
    try {
      const target = String(url || '');
      if (!PLAYBACK_HINTS.some(re => re.test(target))) return;
      const text = nativeJsonStringify(data);
      if (!text || text.length > CAPTURE_MAX_BYTES) return;
      // 이후 재작성으로 원본이 바뀌지 않도록 복사본을 보관한다.
      const snapshot = typeof data === 'string' ? data : nativeJsonParse(text);
      captured.push({ url: target.slice(0, 300), at: Date.now(), body: snapshot });
      if (captured.length > CAPTURE_LIMIT) captured.shift();
    } catch {
      /* 진단 캡처 실패는 무시 */
    }
  }

  function isRuleActive(rule) {
    if (rule.scope === 'ad') return state.enabled;
    if (rule.scope === 'grid') return state.gridBypass;
    return state.enabled || state.gridBypass;
  }

  function findRule(url, method) {
    if (!url) return null;
    for (let i = 0; i < RULES.length; i++) {
      try {
        if (RULES[i].match(url, method) && isRuleActive(RULES[i])) return RULES[i];
      } catch {
        /* 규칙 오류는 무시하고 다음 규칙 검사 */
      }
    }
    return null;
  }

  function extractUrl(input) {
    if (typeof input === 'string') return input;
    if (input instanceof URL) return input.href;
    if (input && typeof input.url === 'string') return input.url;
    return '';
  }

  function safeJson(text) {
    if (typeof text !== 'string' || !text.trim()) return text;
    const jsonText = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
    try {
      return nativeJsonParse(jsonText);
    } catch {
      return text;
    }
  }

  function stubBody(rule) {
    return rule.body ? rule.body() : { code: 200, message: null, content: null };
  }

  function isJsonLike(response) {
    try {
      const headers = response && response.headers;
      const type = headers && typeof headers.get === 'function' ? String(headers.get('content-type') || '') : '';
      // content-type 이 없으면 테스트/구형 응답으로 보고 시도한다.
      return !type || /json|text\/plain/i.test(type);
    } catch {
      return true;
    }
  }

  // ── 응답 재작성 ────────────────────────────────────────────────

  function pruneAdSchedule(body) {
    if (!isRecord(body)) return false;
    let changed = false;
    const targets = [body];
    if (isRecord(body.content)) targets.push(body.content);
    for (const target of targets) {
      if (hasOwn(target, 'videoAdScheduleId')) {
        delete target.videoAdScheduleId;
        changed = true;
      }
      for (const key of ['adBreaks', 'ads']) {
        if (Array.isArray(target[key]) && target[key].length) {
          target[key] = [];
          changed = true;
        }
      }
    }
    return changed;
  }

  function rewriteServicePayload(body) {
    if (!isRecord(body)) return body;
    if (state.enabled) pruneAdSchedule(body);
    if (state.gridBypass) rewritePayload(body);
    return body;
  }

  function rewriteLiveDetail(body) {
    if (!isRecord(body)) return body;
    if (state.enabled) {
      if (hasOwn(body, 'dab')) body.dab = false;
      const content = body.content;
      if (isRecord(content)) {
        content.skipPreRollAd = true;
        content.dab = false;
        if (hasOwn(content, 'tmp') || hasOwn(content, 'playbackJson')) {
          content.tmp = true;
        }
      }
      pruneAdSchedule(body);
    }
    if (state.gridBypass) rewritePayload(body);
    return body;
  }

  function prunePlayerAdFlag(body) {
    const flag = body && body.content && body.content.playerAdFlag;
    if (flag && typeof flag === 'object') {
      delete flag.preRoll;
      delete flag.midRoll;
      delete flag.postRoll;
    }
    return body;
  }

  // ── GRID/P2P 재작성 ────────────────────────────────────────────

  function trustedCdnUrl(candidate) {
    if (typeof candidate !== 'string' || !candidate) return null;
    try {
      const url = new URL(candidate);
      const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
      const trusted = TRUSTED_CDN_SUFFIXES.some(suffix => hostname === suffix || hostname.endsWith('.' + suffix));
      if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || !trusted) {
        return null;
      }

      let bitrateLimitsRemoved = 0;
      if (/\.m3u8$/i.test(url.pathname)) {
        const restrictedKeys = [
          ...new Set([...url.searchParams.keys()].filter(key => key.toLowerCase() === 'max-bitrate')),
        ];
        for (const key of restrictedKeys) {
          bitrateLimitsRemoved += url.searchParams.getAll(key).length;
          url.searchParams.delete(key);
        }
      }
      return { href: url.href, bitrateLimitsRemoved: bitrateLimitsRemoved };
    } catch {
      return null;
    }
  }

  function directUrlFromP2pPath(p2pPath) {
    if (typeof p2pPath !== 'string' || !p2pPath || !nativeAtob || !utf8Decoder) return null;
    try {
      const encoded = new URL(p2pPath, 'https://chzzk.naver.com/').searchParams.get('cdn_url');
      if (!encoded) return null;

      // URL-safe base64 를 표준 base64 로 바꾼 뒤 UTF-8 URL 로 해석한다.
      const base64 = encoded
        .replace(/ /g, '+')
        .replace(/-/g, '+')
        .replace(/_/g, '/')
        .padEnd(Math.ceil(encoded.length / 4) * 4, '=');
      const binary = nativeAtob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
      const decoded = utf8Decoder.decode(bytes);
      return trustedCdnUrl(decoded);
    } catch {
      return null;
    }
  }

  function prepareTrackPath(record) {
    if (!isRecord(record) || typeof record.path !== 'string') return false;
    const normalized = trustedCdnUrl(record.path);
    if (!normalized || !normalized.bitrateLimitsRemoved) return false;
    record.path = normalized.href;
    return true;
  }

  function removeP2pMetadata(record) {
    if (!isRecord(record)) return false;
    let changed = false;
    for (const key of Object.keys(record)) {
      const normalizedKey = key.toLowerCase();
      if (!P2P_METADATA_KEYS.has(normalizedKey)) continue;
      if (normalizedKey === 'p2p' && typeof record[key] === 'boolean') {
        if (record[key] !== false) {
          record[key] = false;
          changed = true;
        }
        continue;
      }
      delete record[key];
      changed = true;
    }
    return changed;
  }

  function rewriteTrack(track) {
    if (!isRecord(track)) return { keep: true, changed: false };

    let changed = false;
    if (typeof track.p2pPath === 'string') {
      const direct = directUrlFromP2pPath(track.p2pPath);
      if (direct) {
        track.path = direct.href;
        stats.directTracks++;
        changed = true;
      } else if (typeof track.path !== 'string' || !track.path) {
        // 직접 CDN 주소가 없고 기존 path 도 없으면 재생할 수 없는 P2P 전용 트랙이다.
        stats.droppedTracks++;
        return { keep: false, changed: true };
      }
    }

    if (prepareTrackPath(track)) changed = true;
    if (removeP2pMetadata(track)) changed = true;
    return { keep: true, changed: changed };
  }

  function rewriteMedia(media) {
    if (!isRecord(media)) return false;
    let changed = false;

    if (typeof media.p2pPath === 'string') {
      const direct = directUrlFromP2pPath(media.p2pPath);
      if (direct) {
        media.path = direct.href;
        stats.directTracks++;
        changed = true;
      }
    }
    if (prepareTrackPath(media)) changed = true;
    if (removeP2pMetadata(media)) changed = true;

    if (!Array.isArray(media.encodingTrack)) return changed;
    const tracks = [];
    for (const track of media.encodingTrack) {
      const result = rewriteTrack(track);
      if (result.changed) changed = true;
      if (result.keep) tracks.push(track);
    }
    if (tracks.length !== media.encodingTrack.length) {
      media.encodingTrack = tracks;
      changed = true;
    }
    return changed;
  }

  function rewritePlayback(playback) {
    if (!isRecord(playback) || (!Array.isArray(playback.media) && !isRecord(playback.live))) return false;

    let changed = removeP2pMetadata(playback);
    if (isRecord(playback.meta)) {
      if (removeP2pMetadata(playback.meta)) changed = true;
      if (playback.meta.p2p !== false) {
        playback.meta.p2p = false;
        changed = true;
      }
    }

    if (Array.isArray(playback.media)) {
      for (const media of playback.media) if (rewriteMedia(media)) changed = true;
    }
    if (isRecord(playback.live)) {
      if (rewriteMedia(playback.live)) changed = true;
      if (playback.live.timeMachine !== true) {
        playback.live.timeMachine = true;
        changed = true;
      }
    }

    if (Array.isArray(playback.api)) {
      const filtered = playback.api.filter(entry => {
        if (!isRecord(entry)) return true;
        const name = String(entry.name || '').toLowerCase();
        const path = String(entry.path || '').toLowerCase();
        return !name.includes('p2p') && !path.includes('/p2p/');
      });
      if (filtered.length !== playback.api.length) {
        playback.api = filtered;
        changed = true;
      }
    }
    return changed;
  }

  function clearPlaybackRestriction(value) {
    if (value === null || typeof value !== 'object') return false;

    let changed = false;
    const stack = [value];
    const visited = new WeakSet();
    while (stack.length) {
      const current = stack.pop();
      if (current === null || typeof current !== 'object' || visited.has(current)) continue;
      visited.add(current);

      if (!Array.isArray(current)) {
        for (const key of ['playableStatus', 'status']) {
          if (RESTRICTED_STATUSES.has(current[key])) {
            current[key] = 'PLAYABLE';
            if (hasOwn(current, 'trafficThrottling')) current.trafficThrottling = -1;
            stats.restrictions++;
            changed = true;
          }
        }
      }

      for (const child of Array.isArray(current) ? current : Object.values(current)) {
        if (child !== null && typeof child === 'object') stack.push(child);
      }
    }
    return changed;
  }

  function rewriteIntegrityProbe(value) {
    if (
      !isRecord(value) ||
      Array.isArray(value.media) ||
      (!hasOwn(value, 'liveId') && !hasOwn(value, 'chatChannelId'))
    ) {
      return false;
    }
    let changed = false;
    for (const key of ['liveId', 'chatChannelId']) {
      if (hasOwn(value, key) && typeof value[key] === 'boolean' && value[key]) {
        value[key] = false;
        changed = true;
      }
    }
    return changed;
  }

  function rewritePlaybackValue(value) {
    const playbackChanged = rewritePlayback(value);
    return rewriteIntegrityProbe(value) || playbackChanged;
  }

  function rewriteJsonString(record, key, rewrite) {
    const source = record[key];
    if (typeof source !== 'string' || !source.trimStart().startsWith('{')) return false;

    let value;
    try {
      value = nativeJsonParse(source.charCodeAt(0) === 0xfeff ? source.slice(1) : source);
    } catch {
      return false;
    }
    if (!rewrite(value)) return false;
    record[key] = nativeJsonStringify(value);
    return true;
  }

  function rewriteLiveContent(content) {
    if (!isRecord(content)) return false;

    const playbackFields = Object.keys(content).filter(
      key => PLAYBACK_FIELD_SET.has(key) || PLAYBACK_FIELD_PATTERN.test(key),
    );
    const isLivePayload =
      playbackFields.length > 0 ||
      hasOwn(content, 'p2pQuality') ||
      hasOwn(content, 'dab') ||
      hasOwn(content, 'tmp') ||
      hasOwn(content, 'livePollingStatus') ||
      hasOwn(content, 'livePollingStatusData') ||
      hasOwn(content, 'livePollingStatusJson') ||
      hasOwn(content, 'timeMachineActive') ||
      (hasOwn(content, 'status') && hasOwn(content, 'liveTitle'));
    if (!isLivePayload) return false;

    let changed = false;
    if (hasOwn(content, 'timeMachineActive')) {
      if (content.timeMachineActive !== true) {
        content.timeMachineActive = true;
        changed = true;
      }
    } else if (hasOwn(content, 'status') && hasOwn(content, 'liveTitle')) {
      content.timeMachineActive = true;
      changed = true;
    }
    if (hasOwn(content, 'tmp')) {
      if (content.tmp !== true) {
        content.tmp = true;
        changed = true;
      }
    } else if (hasOwn(content, 'playbackJson')) {
      content.tmp = true;
      changed = true;
    }
    const hadP2pQuality = hasOwn(content, 'p2pQuality');
    if (removeP2pMetadata(content)) changed = true;

    if (hasOwn(content, 'dab') && content.dab !== false) {
      content.dab = false;
      changed = true;
    }
    if (hadP2pQuality && (!Array.isArray(content.p2pQuality) || content.p2pQuality.length > 0)) {
      content.p2pQuality = [];
      changed = true;
    }

    for (const key of playbackFields) {
      if (isRecord(content[key])) {
        if (rewritePlaybackValue(content[key])) changed = true;
      } else if (rewriteJsonString(content, key, rewritePlaybackValue)) {
        changed = true;
      }
    }

    for (const key of ['livePollingStatus', 'livePollingStatusData']) {
      if (isRecord(content[key]) && clearPlaybackRestriction(content[key])) changed = true;
    }
    if (
      hasOwn(content, 'livePollingStatusJson') &&
      rewriteJsonString(content, 'livePollingStatusJson', clearPlaybackRestriction)
    ) {
      changed = true;
    }
    return changed;
  }

  function rewritePayload(payload) {
    if (!isRecord(payload)) return false;
    let changed = rewritePlayback(payload);
    if (rewriteLiveContent(payload)) changed = true;
    if (isRecord(payload.content) && rewriteLiveContent(payload.content)) changed = true;
    return changed;
  }

  function hasLiveContent(value) {
    if (!isRecord(value)) return false;
    return (
      PLAYBACK_FIELDS.some(key => key in value) ||
      Object.keys(value).some(key => !PLAYBACK_FIELD_SET.has(key) && PLAYBACK_FIELD_PATTERN.test(key)) ||
      'p2pQuality' in value ||
      'dab' in value ||
      'livePollingStatus' in value ||
      'livePollingStatusData' in value ||
      'livePollingStatusJson' in value
    );
  }

  // ── HLS 청크 누적 (타임머신 재생) ────────────────────────────

  const chunklistStores = new Map();
  const MAX_CHUNKLIST_STREAMS = 5;

  function isChunklistUrl(url) {
    if (!state.enabled && !state.gridBypass) return false;
    if (typeof url !== 'string' || !url) return false;
    return url.includes('.m3u8') && url.includes('chunklist');
  }

  function getStreamKey(url) {
    if (!url || typeof url !== 'string') return '';
    try {
      return new URL(url, 'https://chzzk.naver.com').pathname;
    } catch {
      return url.split('?')[0];
    }
  }

  function parseChunklist(text) {
    const rawLines = text.split(/\r?\n/);
    let mediaSeq = 0;
    let firstExtinfIndex = -1;
    let lastUriIndex = -1;

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i].trim();
      if (line.startsWith('#EXT-X-MEDIA-SEQUENCE:')) {
        const parsed = parseInt(line.split(':')[1], 10);
        if (Number.isFinite(parsed)) mediaSeq = parsed;
      }
      if (line.startsWith('#EXTINF:') && firstExtinfIndex === -1) {
        firstExtinfIndex = i;
      }
      if (line && !line.startsWith('#')) {
        lastUriIndex = i;
      }
    }

    if (firstExtinfIndex === -1 || lastUriIndex === -1 || lastUriIndex < firstExtinfIndex) return null;

    let segStartIndex = firstExtinfIndex;
    while (
      segStartIndex > 0 &&
      (rawLines[segStartIndex - 1].startsWith('#EXT-X-PROGRAM-DATE-TIME:') ||
        rawLines[segStartIndex - 1].startsWith('#EXT-X-DISCONTINUITY') ||
        rawLines[segStartIndex - 1].startsWith('#EXT-X-PART:'))
    ) {
      segStartIndex--;
    }

    const headerLines = rawLines.slice(0, segStartIndex);
    const footerLines = rawLines.slice(lastUriIndex + 1);
    const segments = new Map();
    let currentSeq = mediaSeq;
    let currentSegLines = [];

    for (let i = segStartIndex; i <= lastUriIndex; i++) {
      const line = rawLines[i];
      const trimmed = line.trim();
      if (!trimmed) continue;

      currentSegLines.push(line);
      if (!trimmed.startsWith('#')) {
        segments.set(currentSeq, currentSegLines);
        currentSeq++;
        currentSegLines = [];
      }
    }

    return {
      startSeq: mediaSeq,
      headerLines: headerLines,
      segments: segments,
      footerLines: footerLines,
    };
  }

  function accumulateChunklist(text, url) {
    if (!text || !text.includes('#EXTM3U') || !text.includes('#EXTINF')) return text;
    if (text.includes('#EXT-X-ENDLIST')) return text;

    const parsed = parseChunklist(text);
    if (!parsed || parsed.segments.size === 0) return text;

    const key = getStreamKey(url);
    let store = chunklistStores.get(key);

    // 연속적인 청크(parsed.startSeq <= store.latestSeq + 1)일 때만 안전하게 누적한다.
    // 1개 이상의 청크 누락(gap)이 발생했거나 시퀀스가 역전된 경우(새 방송 진입, 다른 페이지 다녀옴 등)에는
    // M3U8 시퀀스 불연속 결함 및 지연시간 왜곡(0초대 버퍼링 루프)을 방지하기 위해 깨끗하게 초기화한다.
    if (!store || parsed.startSeq < store.startSeq || parsed.startSeq > store.latestSeq + 1) {
      if (chunklistStores.size >= MAX_CHUNKLIST_STREAMS) {
        chunklistStores.delete(chunklistStores.keys().next().value);
      }
      store = {
        startSeq: parsed.startSeq,
        latestSeq: parsed.startSeq + parsed.segments.size - 1,
        segments: new Map(parsed.segments),
      };
      chunklistStores.set(key, store);
      return text;
    }

    for (const [seq, lines] of parsed.segments) {
      store.segments.set(seq, lines);
      if (seq > store.latestSeq) store.latestSeq = seq;
    }

    stats.chunklistRewrites++;

    const rebuiltHeaders = [];
    for (const hl of parsed.headerLines) {
      if (hl.trim().startsWith('#EXT-X-MEDIA-SEQUENCE:')) {
        rebuiltHeaders.push('#EXT-X-MEDIA-SEQUENCE:' + store.startSeq);
      } else {
        rebuiltHeaders.push(hl);
      }
    }

    const rebuiltSegments = [];
    for (let seq = store.startSeq; seq <= store.latestSeq; seq++) {
      const segLines = store.segments.get(seq);
      if (segLines) {
        for (const line of segLines) rebuiltSegments.push(line);
      }
    }

    const allLines = rebuiltHeaders.concat(rebuiltSegments, parsed.footerLines);
    return allLines.join('\n');
  }

  const rewriteM3u8Response = async (response, requestUrl) => {
    try {
      if (!response || typeof response.clone !== 'function' || !response.ok) {
        return response;
      }
      const copy = response.clone();
      const text = await copy.text();
      if (!text || !text.includes('#EXTM3U') || !text.includes('#EXTINF')) {
        return response;
      }
      const rewritten = accumulateChunklist(text, response.url || requestUrl);
      if (!rewritten || rewritten === text) return response;

      const headers = new Headers(response.headers);
      headers.delete('content-length');
      headers.delete('content-encoding');

      const out = new Response(rewritten, {
        status: response.status,
        statusText: response.statusText,
        headers: headers,
      });
      Object.defineProperty(out, 'url', { value: response.url || requestUrl });
      return out;
    } catch {
      return response;
    }
  };

  // ── fetch 후킹 ─────────────────────────────────────────────────

  const rewriteResponse = async (response, rule, requestUrl) => {
    try {
      if (
        !response ||
        typeof response.clone !== 'function' ||
        response.status === 204 ||
        response.status === 205 ||
        response.status === 304
      ) {
        return response;
      }
      if (!isJsonLike(response)) return response;

      const copy = response.clone();
      let data;
      if (typeof copy.text === 'function') {
        const text = await copy.text();
        if (!text || !text.trim()) return response;
        data = safeJson(text);
      } else if (typeof copy.json === 'function') {
        data = await copy.json();
      } else {
        return response;
      }
      if (!data || typeof data !== 'object') return response;

      capture(response.url || requestUrl, data);

      let next;
      try {
        next = rule.mutate ? rule.mutate(data) : data;
      } catch {
        return response;
      }
      if (!next || typeof next !== 'object') return response;

      // 본문을 다시 만들면 원본 content-length / content-encoding 은 더 이상 맞지 않는다.
      const headers = new Headers(response.headers);
      headers.delete('content-length');
      headers.delete('content-encoding');
      headers.set('content-type', 'application/json; charset=utf-8');

      const out = new Response(nativeJsonStringify(next), {
        status: response.status,
        statusText: response.statusText,
        headers: headers,
      });
      Object.defineProperty(out, 'url', { value: response.url || requestUrl });
      stats.networkRewrites++;
      return out;
    } catch {
      // JSON 이 아니거나 opaque 응답이면 손대지 않는다.
      return response;
    }
  };

  function installFetchHook() {
    if (typeof window.fetch !== 'function') return;

    window.fetch = new Proxy(window.fetch, {
      apply(target, thisArg, args) {
        const url = extractUrl(args[0]);
        const option = args[1];
        const method = String((option && option.method) || 'GET').toUpperCase();

        if (isChunklistUrl(url)) {
          return Reflect.apply(target, thisArg, args).then(response => rewriteM3u8Response(response, url));
        }

        const rule = findRule(url, method);
        if (!rule) return Reflect.apply(target, thisArg, args);

        trace(rule.label, url);

        if (rule.action === 'block') {
          return Promise.reject(new TypeError('Failed to fetch (czp-ad-skip)'));
        }
        if (rule.action === 'stub') {
          return Promise.resolve(
            new Response(nativeJsonStringify(stubBody(rule)), {
              status: 200,
              statusText: 'OK',
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        return Reflect.apply(target, thisArg, args).then(response => rewriteResponse(response, rule, url));
      },
    });
  }

  // ── XHR 후킹 ──────────────────────────────────────────────────

  function installXhrHook() {
    if (typeof XMLHttpRequest === 'undefined') return;

    const responseDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'response');
    const responseTextDesc = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, 'responseText');
    const meta = new WeakMap();
    const patched = new WeakMap();

    const nativeResponse = function () {
      return responseDesc ? responseDesc.get.call(this) : undefined;
    };
    const nativeResponseText = function () {
      return responseTextDesc ? responseTextDesc.get.call(this) : undefined;
    };

    XMLHttpRequest.prototype.open = new Proxy(XMLHttpRequest.prototype.open, {
      apply(target, thisArg, args) {
        try {
          meta.set(thisArg, {
            method: String(args[0] || 'GET').toUpperCase(),
            url: extractUrl(args[1]),
          });
        } catch {
          /* noop */
        }
        return Reflect.apply(target, thisArg, args);
      },
    });

    const dispatchBlocked = xhr => {
      queueMicrotask(() => {
        xhr.dispatchEvent(new Event('error'));
        xhr.dispatchEvent(new Event('loadend'));
      });
    };

    XMLHttpRequest.prototype.send = new Proxy(XMLHttpRequest.prototype.send, {
      apply(target, thisArg, args) {
        const info = meta.get(thisArg);
        const url = info ? info.url : '';
        const method = info ? info.method : 'GET';
        const isChunklist = isChunklistUrl(url);
        const rule = isChunklist ? null : (info ? findRule(info.url, info.method) : null);
        if (!rule && !isChunklist) return Reflect.apply(target, thisArg, args);

        if (rule) trace(rule.label, info.url);

        if (rule && rule.action === 'block') {
          dispatchBlocked(thisArg);
          return undefined;
        }

        const xhr = thisArg;
        // responseType 이 text/json 계열이 아니면 본문을 해석할 수 없으므로 건너뛴다.
        const type = xhr.responseType;
        const canRewrite = type === '' || type === 'text' || (!isChunklist && type === 'json');
        if (!canRewrite) return Reflect.apply(target, thisArg, args);

        const ensurePatched = xhrInstance => {
          let entry = patched.get(xhrInstance);
          if (entry && entry.done) return entry;
          if (xhrInstance.readyState !== 4) return null;

          try {
            if (isChunklist) {
              const raw = nativeResponseText.call(xhrInstance);
              if (typeof raw === 'string' && raw.includes('#EXTM3U') && raw.includes('#EXTINF')) {
                const rewritten = accumulateChunklist(raw, info.url);
                entry = { done: true, json: rewritten, text: rewritten };
                patched.set(xhrInstance, entry);
                return entry;
              }
              return null;
            }

            if (rule && rule.action === 'stub') {
              const stub = stubBody(rule);
              entry = { done: true, json: stub, text: nativeJsonStringify(stub) };
              patched.set(xhrInstance, entry);
              stats.networkRewrites++;
              return entry;
            }

            const contentType =
              typeof xhrInstance.getResponseHeader === 'function' ? xhrInstance.getResponseHeader('content-type') : '';
            if (contentType && !/json|text\/plain/i.test(contentType)) return null;

            const raw = xhrInstance.responseType === 'json' ? nativeResponse.call(xhrInstance) : nativeResponseText.call(xhrInstance);
            const parsed = typeof raw === 'string' ? safeJson(raw) : raw;
            if (!parsed || typeof parsed !== 'object') return null;
            capture(info.url, parsed);

            const next = rule && rule.mutate ? rule.mutate(parsed) : parsed;
            if (!next || typeof next !== 'object') return null;
            entry = { done: true, json: next, text: nativeJsonStringify(next) };
            patched.set(xhrInstance, entry);
            stats.networkRewrites++;
            return entry;
          } catch {
            return null;
          }
        };

        Object.defineProperty(xhr, 'response', {
          configurable: true,
          get() {
            const entry = ensurePatched(this);
            if (!entry || !entry.done) return nativeResponse.call(this);
            return this.responseType === 'json' ? entry.json : entry.text;
          },
        });
        Object.defineProperty(xhr, 'responseText', {
          configurable: true,
          get() {
            const entry = ensurePatched(this);
            if (!entry || !entry.done) return nativeResponseText.call(this);
            return entry.text;
          },
        });

        xhr.addEventListener('readystatechange', function () {
          if (xhr.readyState === 4) {
            ensurePatched(xhr);
          }
        });

        return Reflect.apply(target, thisArg, args);
      },
    });
  }

  // ── JSON.parse / Response.json 후킹 ───────────────────────────

  function installJsonParseHook() {
    const descriptor = Object.getOwnPropertyDescriptor(JSON, 'parse');
    if (!descriptor || typeof descriptor.value !== 'function') return;

    function parse(text, reviver) {
      const result = Reflect.apply(nativeJsonParse, this, arguments);
      if (!state.gridBypass || result === null || typeof result !== 'object') return result;
      if ('content' in result) {
        if (!hasLiveContent(result.content)) return result;
      } else if (!('media' in result) && !('live' in result)) {
        return result;
      }
      try {
        if (rewritePayload(result)) stats.jsonRewrites++;
      } catch {
        /* 재작성 실패 시 원본 유지 */
      }
      return result;
    }

    Object.defineProperty(JSON, 'parse', { ...descriptor, value: parse });
  }

  function installResponseJsonHook() {
    const prototype = typeof Response !== 'undefined' && Response.prototype;
    if (!prototype) return;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'json');
    if (!descriptor || typeof descriptor.value !== 'function') return;
    const nativeResponseJson = descriptor.value;

    function json() {
      const promise = Reflect.apply(nativeResponseJson, this, arguments);
      const url = this && typeof this.url === 'string' ? this.url : '';
      if (url && !/^https:\/\/api\.chzzk\.naver\.com\//i.test(url)) return promise;
      if (!state.gridBypass) return promise;

      return Promise.resolve(promise).then(result => {
        if (result === null || typeof result !== 'object') return result;
        try {
          if (rewritePayload(result)) stats.jsonRewrites++;
        } catch {
          /* 재작성 실패 시 원본 유지 */
        }
        return result;
      });
    }

    Object.defineProperty(prototype, 'json', { ...descriptor, value: json });
  }

  // ── service/t 암호화 터널 후킹 ────────────────────────────────

  function bytesOf(source) {
    if (!source || typeof source !== 'object') return null;
    try {
      if (source instanceof ArrayBuffer) return new Uint8Array(source);
    } catch {
      /* cross-realm ArrayBuffer */
    }
    if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(source)) {
      return new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
    }
    // 다른 realm(iframe/테스트)에서 만든 ArrayBuffer 는 instanceof 가 실패할 수 있다.
    if (typeof source.byteLength === 'number') {
      try {
        return new Uint8Array(source);
      } catch {
        return null;
      }
    }
    return null;
  }

  function bytesMatch(source, expected, offset) {
    if (!source || source.byteLength < offset + expected.byteLength) return false;
    for (let index = 0; index < expected.byteLength; index++) {
      if (source[offset + index] !== expected[index]) return false;
    }
    return true;
  }

  function isTunnelAlgorithm(algorithm) {
    if (!isRecord(algorithm) || !TUNNEL_LABEL_BYTES) return false;
    const aad = bytesOf(algorithm.additionalData);
    if (!aad || aad.byteLength !== 40) return false;
    const labelLength = (aad[0] << 8) | aad[1];
    if (labelLength !== TUNNEL_LABEL_BYTES.byteLength || !bytesMatch(aad, TUNNEL_LABEL_BYTES, 2)) return false;
    const iv = bytesOf(algorithm.iv);
    return (
      String(algorithm.name || '').toUpperCase() === 'AES-GCM' &&
      iv !== null &&
      iv.byteLength === 12 &&
      (algorithm.tagLength === undefined || algorithm.tagLength === 128)
    );
  }

  function findMethodDescriptor(object, key) {
    let current = object;
    while (current) {
      const descriptor = Object.getOwnPropertyDescriptor(current, key);
      if (descriptor) return { owner: current, descriptor: descriptor };
      current = Object.getPrototypeOf(current);
    }
    return null;
  }

  function rewriteTunnelPlaintext(buffer) {
    const bytes = bytesOf(buffer);
    if (!bytes || !bytes.byteLength || bytes.byteLength > MAX_TUNNEL_JSON_BYTES) return buffer;
    if (!utf8Decoder || !utf8Encoder) return buffer;

    try {
      const text = utf8Decoder.decode(bytes);
      const jsonText = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
      if (!/^[\[{]/.test(jsonText.trimStart())) return buffer;

      const payload = nativeJsonParse(jsonText);
      let changed = state.enabled ? pruneAdSchedule(payload) : false;
      if (state.gridBypass && rewritePayload(payload)) changed = true;
      if (!changed) return buffer;
      stats.tunnelRewrites++;
      return utf8Encoder.encode(nativeJsonStringify(payload)).buffer;
    } catch {
      return buffer;
    }
  }

  function installTunnelHook() {
    if (!utf8Decoder || !utf8Encoder) return;
    const subtle = window.crypto && window.crypto.subtle;
    if (!subtle || typeof subtle.decrypt !== 'function') return;

    const found = findMethodDescriptor(subtle, 'decrypt');
    if (!found || typeof found.descriptor.value !== 'function') return;
    const nativeDecrypt = found.descriptor.value;

    function decrypt(algorithm) {
      const targeted = isTunnelAlgorithm(algorithm);
      if (targeted) stats.tunnelDecrypts++;
      const promise = Reflect.apply(nativeDecrypt, this, arguments);
      if (!targeted || (!state.enabled && !state.gridBypass)) return promise;
      return Promise.resolve(promise).then(rewriteTunnelPlaintext);
    }

    Object.defineProperty(found.owner, 'decrypt', { ...found.descriptor, value: decrypt });
  }

  // ── 광고 차단 감지·재생 건너뛰기 ──────────────────────────────

  function defineGlobalSignal(name, setter) {
    if (Object.prototype.hasOwnProperty.call(Object.prototype, name)) return false;
    try {
      Object.defineProperty(Object.prototype, name, {
        configurable: true,
        get() {
          return undefined;
        },
        set(value) {
          setter.call(this, value);
        },
      });
      return true;
    } catch {
      return false;
    }
  }

  function setOwnValue(target, key, value) {
    Object.defineProperty(target, key, {
      value: value,
      configurable: true,
      enumerable: true,
      writable: true,
    });
  }

  function installPlaybackSignalGuards() {
    // 광고 차단으로 Veta 요청이 실패했을 때 플레이어가 src 를 지우는 상태 할당을 막는다.
    defineGlobalSignal(AD_SIGNAL_REJECTION, function (value) {
      if (value === AD_SIGNAL_REJECTION) setOwnValue(this, AD_SIGNAL_REJECTION, value);
    });

    // 플레이어가 등록하는 광고 완료 콜백을 잡아 두었다가 광고 영상을 즉시 넘길 때 쓴다.
    defineGlobalSignal(AD_SIGNAL_ADVANCE, function (value) {
      if (Array.isArray(value)) playbackAdvanceListeners = value;
      setOwnValue(this, AD_SIGNAL_ADVANCE, value);
    });
  }

  function isAdBaitElement(element) {
    const classList = element && element.classList;
    if (!classList) return false;
    const className = element.getAttribute ? element.getAttribute('class') || '' : '';
    const cached = adBaitCache.get(element);
    if (cached && cached.className === className) return cached.matches;

    let matches = false;
    for (const name of classList) {
      if (AD_BAIT_CLASSES.has(name)) {
        matches = true;
        break;
      }
    }
    adBaitCache.set(element, { className: className, matches: matches });
    return matches;
  }

  function visibleStyle(style) {
    return new Proxy(style, {
      get(target, key) {
        if (key === 'display') return 'block';
        if (key === 'visibility') return 'visible';
        if (key === 'opacity') return '1';
        if (key === 'getPropertyValue') {
          return property => {
            if (property === 'display') return 'block';
            if (property === 'visibility') return 'visible';
            if (property === 'opacity') return '1';
            return target.getPropertyValue(property);
          };
        }
        const value = Reflect.get(target, key, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  }

  function installAdBaitHook() {
    const found = findMethodDescriptor(window, 'getComputedStyle');
    if (!found || typeof found.descriptor.value !== 'function') return;
    const nativeGetComputedStyle = found.descriptor.value;

    function getComputedStyle(element) {
      const style = Reflect.apply(nativeGetComputedStyle, this, arguments);
      if (!state.enabled || !isAdBaitElement(element)) return style;
      stats.baitQueries++;
      return visibleStyle(style);
    }

    Object.defineProperty(found.owner, 'getComputedStyle', { ...found.descriptor, value: getComputedStyle });
  }

  function isAuxiliaryVideo(video) {
    return video instanceof HTMLVideoElement && Boolean(video.closest(AUXILIARY_VIDEO_SELECTOR));
  }

  function prepareAdVideo(video) {
    if (!state.enabled || !isAuxiliaryVideo(video)) return;

    let aux = auxiliaryVideoState.get(video);
    if (!aux) {
      aux = { source: '', listenersCalled: false, bound: false };
      auxiliaryVideoState.set(video, aux);
    }
    if (!aux.bound) {
      aux.bound = true;
      video.addEventListener('timeupdate', () => prepareAdVideo(video));
    }

    const source = video.currentSrc || video.src || '';
    if (source && source !== aux.source) {
      aux.source = source;
      aux.listenersCalled = false;
      stats.adVideos++;
    }

    try {
      video.muted = true;
      video.defaultMuted = true;
      video.volume = 0;
    } catch {
      /* noop */
    }
    try {
      video.defaultPlaybackRate = 16;
      video.playbackRate = 16;
    } catch {
      /* noop */
    }

    const duration = Number(video.duration);
    if (Number.isFinite(duration) && duration > 0.1 && duration <= 300) {
      try {
        if (video.currentTime < duration - 0.1) video.currentTime = Math.max(0, duration - 0.05);
      } catch {
        /* noop */
      }
    }

    if (video.paused && video.readyState >= 2) {
      try {
        const promise = video.play();
        if (promise && typeof promise.catch === 'function') promise.catch(() => {});
      } catch {
        /* noop */
      }
    }

    if (
      source &&
      !aux.listenersCalled &&
      Array.isArray(playbackAdvanceListeners) &&
      playbackAdvanceListeners.length > 0
    ) {
      aux.listenersCalled = true;
      const listeners = playbackAdvanceListeners.slice();
      enqueueMicrotask(() => {
        if (!state.enabled || !isAuxiliaryVideo(video)) return;
        for (const listener of listeners) {
          try {
            listener();
          } catch {
            /* noop */
          }
        }
        stats.adSkips++;
      });
    }
  }

  function installAdPlaybackMock() {
    if (typeof document === 'undefined' || typeof HTMLVideoElement === 'undefined') return;

    const handler = event => {
      if (event.target instanceof HTMLVideoElement) prepareAdVideo(event.target);
    };
    for (const type of ['play', 'playing', 'loadedmetadata', 'durationchange']) {
      document.addEventListener(type, handler, true);
    }

    const scan = () => {
      for (const container of document.querySelectorAll(AUXILIARY_VIDEO_SELECTOR)) {
        if (container instanceof HTMLVideoElement) prepareAdVideo(container);
        for (const video of container.querySelectorAll('video')) prepareAdVideo(video);
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', scan, { once: true });
    } else {
      scan();
    }
  }

  function installAdStyle() {
    if (typeof document === 'undefined') return;
    const style = document.createElement('style');
    style.id = 'czp-ad-skip-style';

    const on = 'html[data-czp-ad-skip="on"]';
    const hiddenSelectors = [AUXILIARY_VIDEO_SELECTOR, AUXILIARY_UI_SELECTOR]
      .join(',')
      .split(',')
      .map(selector => on + ' ' + selector.trim())
      .join(',\n');

    style.textContent = `
${hiddenSelectors},
${on} [data-nlog-area="ad_blocking_info_layer"],
${on} [data-nlog-area^="ad_blocking_"] {
  position: fixed !important;
  inset: auto auto 0 0 !important;
  width: 1px !important;
  height: 1px !important;
  min-width: 0 !important;
  min-height: 0 !important;
  opacity: 0 !important;
  visibility: hidden !important;
  pointer-events: none !important;
  clip-path: inset(100%) !important;
  contain: strict !important;
}

${on} #home_banner,
${on} #live_end_banner,
${on} #vod_end_banner,
${on} #live_rs_banner,
${on} #vod_rs_banner {
  display: none !important;
  min-height: 0 !important;
}
`;

    const attach = () => {
      if (style.isConnected) return true;
      const parent = document.head || document.documentElement;
      if (!parent) return false;
      parent.appendChild(style);
      applyRootState();
      return true;
    };
    if (!attach() && typeof MutationObserver === 'function') {
      const observer = new MutationObserver(() => {
        if (attach()) observer.disconnect();
      });
      observer.observe(document, { childList: true });
    }
  }

  function applyRootState() {
    try {
      if (document.documentElement) {
        document.documentElement.setAttribute('data-czp-ad-skip', state.enabled ? 'on' : 'off');
      }
    } catch {
      /* noop */
    }
  }

  // ── 진단 (Windows GRID 문제 분석용) ───────────────────────────

  function collectGridEvidence() {
    const lines = [];
    try {
      const text = document.body ? document.body.innerText : '';
      const rows = text.split('\n');
      for (let i = 0; i < rows.length && lines.length < 20; i++) {
        const line = rows[i].trim();
        if (line && /그리드|grid/i.test(line)) lines.push(line.slice(0, 200));
      }
    } catch {
      /* noop */
    }

    const nodes = [];
    try {
      document.querySelectorAll('[class*="grid" i], [id*="grid" i]').forEach(el => {
        if (nodes.length >= 20) return;
        nodes.push({
          tag: el.tagName,
          id: el.id,
          cls: String(el.className).slice(0, 120),
          text: (el.textContent || '').trim().slice(0, 80),
        });
      });
    } catch {
      /* noop */
    }

    return { lines: lines, nodes: nodes };
  }

  function collectResources() {
    try {
      return performance
        .getEntriesByType('resource')
        .map(entry => entry.name)
        .filter(name => /m3u8|p2p|grid|playback|manifest|service\/t|live-detail/i.test(name))
        .slice(-40)
        .map(name => name.slice(0, 300));
    } catch {
      return [];
    }
  }

  /**
   * 치지직 탭의 개발자 도구 콘솔에서 `copy(__czpDiagnose())` 로 복사한다.
   * 같은 영상이 재생 중일 때 호출해야 재생 정보가 포함된다.
   */
  window.__czpDiagnose = () => {
    const video = document.querySelector('video');
    return JSON.stringify(
      {
        version: 2,
        at: new Date().toISOString(),
        href: location.href,
        platform: navigator.platform,
        userAgent: navigator.userAgent,
        uaData: navigator.userAgentData
          ? { platform: navigator.userAgentData.platform, mobile: navigator.userAgentData.mobile }
          : null,
        video: video
          ? {
              src: video.currentSrc || video.src,
              width: video.videoWidth,
              height: video.videoHeight,
              duration: video.duration,
            }
          : null,
        adSkip: {
          enabled: state.enabled,
          gridBypass: state.gridBypass,
          rules: RULES.map(rule => rule.label),
          hits: state.hits,
          stats: { ...stats },
        },
        captured: captured,
        grid: collectGridEvidence(),
        resources: collectResources(),
      },
      null,
      2,
    );
  };

  // ── 키보드 되감기/빨리감기 단축키 및 시크바 동기화 ──────────

  function isTypingContext(target) {
    if (!target || !(target instanceof HTMLElement)) return false;
    if (target.isContentEditable) return true;
    const tag = target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    return Boolean(target.closest('[contenteditable="true"]'));
  }

  function installLiveTimeMachineSliderSync() {
    try {
      const origDefineProperty = Object.defineProperty;
      Object.defineProperty = function (target, prop, descriptor) {
        if (prop === 'onLive' && descriptor && typeof descriptor.get === 'function') {
          const origGet = descriptor.get;
          descriptor.get = function () {
            const isLive = origGet.call(this);
            if (!isLive) return false;
            const current =
              typeof this.currentTime === 'number'
                ? this.currentTime
                : (this.$store && this.$store.state && typeof this.$store.state.currentTime === 'number'
                    ? this.$store.state.currentTime
                    : NaN);
            const seekable = this.seekable || (this.$store && this.$store.state && this.$store.state.seekable);
            const max =
              Array.isArray(seekable) && Number.isFinite(seekable[1])
                ? seekable[1]
                : Number.isFinite(this.duration)
                  ? this.duration
                  : NaN;
            // 일반 라이브 저지연 버퍼는 2~3.5초에 위치하므로, 5초 이상 실제 되감기된 경우에만 onLive를 false로 전환한다.
            if (Number.isFinite(current) && Number.isFinite(max) && max - current > 5) {
              return false;
            }
            return true;
          };
        }
        if (prop === 'refinedCurrentTime' && descriptor && typeof descriptor.get === 'function') {
          const origGet = descriptor.get;
          descriptor.get = function () {
            if (this._dragging) return origGet.call(this);
            const current =
              typeof this.currentTime === 'number'
                ? this.currentTime
                : (this.$store && this.$store.state && typeof this.$store.state.currentTime === 'number'
                    ? this.$store.state.currentTime
                    : NaN);
            const seekable = this.seekable || (this.$store && this.$store.state && this.$store.state.seekable);
            const max =
              Array.isArray(seekable) && Number.isFinite(seekable[1])
                ? seekable[1]
                : Number.isFinite(this.duration)
                  ? this.duration
                  : NaN;
            if (Number.isFinite(current) && Number.isFinite(max) && max - current > 5) {
              return current;
            }
            return origGet.call(this);
          };
        }
        return origDefineProperty.call(this, target, prop, descriptor);
      };
    } catch {
      /* noop */
    }
  }

  function syncPlayerSliderUi(video, targetTime, minTime, maxTime) {
    try {
      const layout = video.closest('pzp-pc-layout') || document.querySelector('pzp-pc-layout') || document;
      const range = maxTime - minTime;
      if (range <= 0 || !Number.isFinite(range)) return;

      const ratio = Math.max(0, Math.min(1, (targetTime - minTime) / range));
      const ratioStr = ratio.toFixed(4);
      const percentStr = (ratio * 100).toFixed(2) + '%';

      // 볼륨바 등 무관한 슬라이더 요소를 엄격히 제외
      const isVolumeElement = el => {
        if (!el || typeof el.closest !== 'function') return false;
        if (
          el.closest(
            '.pzp-pc__volume-slider, .pzp-pc-volume-slider, [class*="volume-slider"], .pzp-pc__volume-control, .pzp-pc-volume-control, [class*="volume-control"], [class*="volume"]',
          )
        ) {
          return true;
        }
        if (
          el.classList &&
          (el.classList.contains('pzp-ui-slider--volume') || el.classList.contains('pzp-pc__volume-slider'))
        ) {
          return true;
        }
        const aria = el.getAttribute ? el.getAttribute('aria-label') : null;
        if (aria && (aria.includes('볼륨') || aria.includes('음량'))) {
          return true;
        }
        return false;
      };

      // 1. 프로그레스 슬라이더 컨테이너 탐색 (볼륨바 등 타 슬라이더 제외)
      const progressContainer = layout.querySelector(
        '.pzp-pc__progress-slider, .pzp-pc-progress-slider, pzp-pc-progress-slider, pzp-progress-slider, .pzp-progress-slider, [class*="progress-slider"]',
      );
      const searchRoot = progressContainer || layout;

      // 1. 슬라이더 루트 컴포넌트 CSS 핸들 위치 변수 동기화
      const sliders = searchRoot.querySelectorAll('.pzp-ui-slider, pzp-progress-slider, ui-slider');
      for (let i = 0; i < sliders.length; i++) {
        if (!isVolumeElement(sliders[i])) {
          sliders[i].style.setProperty('--pzp-ui-slider__handle-p', ratioStr);
        }
      }

      // 2. 슬라이더 핸들(Thumb) 위치 동기화
      const thumbs = searchRoot.querySelectorAll('.pzp-ui-slider__handler-wrap');
      for (let i = 0; i < thumbs.length; i++) {
        if (!isVolumeElement(thumbs[i])) {
          thumbs[i].style.left = percentStr;
        }
      }

      // 3. 진행된 게이지(Played Bar) 스케일 동기화
      const playedDivs = searchRoot.querySelectorAll(
        '.pzp-ui-progress__played .pzp-ui-progress__div, .pzp-ui-progress__played',
      );
      for (let i = 0; i < playedDivs.length; i++) {
        if (!isVolumeElement(playedDivs[i])) {
          playedDivs[i].style.setProperty('--pzp-ui-progress__scale', ratioStr);
        }
      }

      // 4. 스크린리더용 Range Input 동기화
      const rangeInputs = searchRoot.querySelectorAll('input.pzp-ui-slider__aria-range');
      for (let i = 0; i < rangeInputs.length; i++) {
        if (!isVolumeElement(rangeInputs[i])) {
          rangeInputs[i].value = String(targetTime);
        }
      }
    } catch {
      /* noop */
    }
  }

  function installKeyboardShortcuts() {
    if (typeof window === 'undefined' || !window.addEventListener) return;
    if (window.__czpKeyboardHandler) {
      window.removeEventListener('keydown', window.__czpKeyboardHandler, true);
    }
    const handler = event => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (isTypingContext(event.target)) return;

      const video = document.querySelector('video');
      if (!video || isAuxiliaryVideo(video)) return;

      const delta = event.key === 'ArrowLeft' ? -5 : 5;
      try {
        let minTime = 0;
        let maxTime = Number.isFinite(video.duration) ? video.duration : Infinity;
        if (video.seekable && video.seekable.length > 0) {
          minTime = video.seekable.start(0);
          maxTime = video.seekable.end(video.seekable.length - 1);
        }
        const target = Math.max(minTime, Math.min(maxTime, video.currentTime + delta));
        if (Number.isFinite(target)) {
          video.currentTime = target;
          event.preventDefault();
          if (typeof event.stopPropagation === 'function') {
            event.stopPropagation();
          }
          if (typeof event.stopImmediatePropagation === 'function') {
            event.stopImmediatePropagation();
          }

          // 플레이어 Vuex 스토어 및 리스너에 동기 즉시 전달
          try {
            video.dispatchEvent(new Event('timeupdate'));
            video.dispatchEvent(new Event('seeking'));
          } catch {
            /* noop */
          }

          // 슬라이더 UI (핸들, 진행바, CSS 변수) 즉시 동기화
          syncPlayerSliderUi(video, target, minTime, maxTime);
        }
      } catch {
        /* noop */
      }
    };
    window.__czpKeyboardHandler = handler;
    window.addEventListener('keydown', handler, true);
  }

  function installNavigationCleanup() {
    if (typeof window === 'undefined') return;
    const clear = () => {
      chunklistStores.clear();
    };
    window.addEventListener('popstate', clear);
    window.addEventListener('hashchange', clear);
    if (typeof history !== 'undefined') {
      const origPush = history.pushState;
      if (typeof origPush === 'function') {
        history.pushState = function () {
          clear();
          return origPush.apply(this, arguments);
        };
      }
      const origReplace = history.replaceState;
      if (typeof origReplace === 'function') {
        history.replaceState = function () {
          clear();
          return origReplace.apply(this, arguments);
        };
      }
    }
  }

  // ── 설정 토글 ─────────────────────────────────────────────────

  window.addEventListener('message', event => {
    // 같은 창에서 온 메시지만 처리한다. (jsdom 등 일부 환경은 source 를 null 로 준다)
    if (event.source && event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== 'czp-ad-skip') return;
    state.enabled = data.enabled !== false;
    state.gridBypass = data.gridBypass !== false;
    applyRootState();
  });

  window.__czpAdSkip = {
    setEnabled(value) {
      state.enabled = value !== false;
      applyRootState();
    },
    isEnabled() {
      return state.enabled;
    },
    setGridBypass(value) {
      state.gridBypass = value !== false;
    },
    isGridBypassEnabled() {
      return state.gridBypass;
    },
    hits() {
      return state.hits.slice();
    },
    rules() {
      return RULES.map(rule => rule.label);
    },
    stats() {
      return { ...stats };
    },
    getAccumulatedChunkCount(key) {
      if (key) {
        const store = chunklistStores.get(key);
        return store ? store.segments.size : 0;
      }
      let total = 0;
      for (const s of chunklistStores.values()) total += s.segments.size;
      return total;
    },
    clearChunklistStore() {
      chunklistStores.clear();
    },
  };

  const install = (label, fn) => {
    try {
      fn();
    } catch (error) {
      if (window.__czpAdSkipDebug) console.warn('[czp:ad-skip]', label, error);
    }
  };

  applyRootState();
  install('style', installAdStyle);
  install('playback signal guards', installPlaybackSignalGuards);
  install('json hook', installJsonParseHook);
  install('response hook', installResponseJsonHook);
  install('tunnel hook', installTunnelHook);
  install('fetch hook', installFetchHook);
  install('xhr hook', installXhrHook);
  install('ad bait hook', installAdBaitHook);
  install('ad playback mock', installAdPlaybackMock);
  install('live time machine slider sync', installLiveTimeMachineSliderSync);
  install('keyboard shortcuts', installKeyboardShortcuts);
  install('navigation cleanup', installNavigationCleanup);
  applyRootState();

  // ISOLATED world 로더가 이미 설정을 읽었을 수도 있으므로 현재 값을 한 번 요청한다.
  try {
    window.postMessage({ source: 'czp-ad-skip-request' }, '*');
  } catch {
    /* noop */
  }
})();
