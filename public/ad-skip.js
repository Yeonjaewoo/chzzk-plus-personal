/**
 * 광고 차단 — MAIN world(document_start) 스크립트.
 *
 * 치지직 페이지가 스스로 호출하는 fetch / XMLHttpRequest 를 후킹해서
 * 광고 관련 응답을 "차단 / 스텁 / 재작성" 한다. 확장 권한(host permission)이나
 * declarativeNetRequest 없이 페이지 컨텍스트에서만 동작하므로 사이트 CSP·권한
 * 영향이 작다.
 *
 * 구조는 기존 치지직 올인원 1.5.1 의 ad-skip.js 와 동일한 규칙을 따른다.
 * (배너/Beta OPTIONS 차단, ad-polling·display-status 스텁, service/t·live-detail·
 *  live-status·my-info 재작성)
 *
 * 설정 토글은 ISOLATED world 의 adSkipLoader 가 postMessage 로 전달한다.
 * 기본값은 켜짐이며, 스크립트가 준비되기 전 요청도 놓치지 않기 위함이다.
 */
(function () {
  'use strict';

  if (window.__czpAdSkipInstalled) return;
  window.__czpAdSkipInstalled = true;

  const state = {
    enabled: true,
    hits: [],
  };
  const MAX_HITS = 50;

  /** 광고 응답으로 판별하는 규칙들. 위에서부터 먼저 일치하는 하나만 적용된다. */
  const RULES = createRules();

  function createRules() {
    const BANNER_RE =
      /^https:\/\/nng-phinf\.pstatic\.net\/[A-Za-z]+\/[A-Za-z0-9._-]+\/Banner_[A-Za-z0-9_-]+\.[A-Za-z]+$/;
    const VETA_RE = /veta\.naver\.com\/(?:vas|gfp|call)/;

    return [
      {
        label: '배너 이미지 차단',
        action: 'block',
        match: url => BANNER_RE.test(url),
      },
      {
        label: 'Veta OPTIONS 차단',
        action: 'block',
        match: (url, method) => method === 'OPTIONS' && VETA_RE.test(url),
      },
      {
        label: 'ad-polling 차단',
        action: 'stub',
        match: url => url.includes('ad-polling'),
        body: () => ({ code: 200, message: null, content: null }),
      },
      {
        label: 'chzzk/t 광고 스케줄 제거',
        action: 'rewrite',
        match: url => url.includes('service/t') || url.includes('/t/'),
        mutate: pruneAdSchedule,
      },
      {
        label: 'live-detail/live-status 광고 비활성화',
        action: 'rewrite',
        match: url => url.includes('live-detail') || url.includes('live-status'),
        mutate: disablePreRollAd,
      },
      {
        label: 'display-status 광고 비활성화',
        action: 'stub',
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
        match: url => url.includes('my-info'),
        mutate: prunePlayerAdFlag,
      },
    ];
  }

  // ── 응답 재작성 ────────────────────────────────────────────────

  function pruneAdSchedule(body) {
    if (!body || typeof body !== 'object' || !body.content || typeof body.content !== 'object') return body;
    delete body.content.videoAdScheduleId;
    if (Array.isArray(body.content.adBreaks)) body.content.adBreaks = [];
    if (Array.isArray(body.content.ads)) body.content.ads = [];
    return body;
  }

  function disablePreRollAd(body) {
    if (!body || typeof body !== 'object' || !body.content || typeof body.content !== 'object') return body;
    body.content.skipPreRollAd = true;
    body.content.dab = false;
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

  // ── 공용 ───────────────────────────────────────────────────────

  function trace(label, url) {
    state.hits.push({ label: label, url: url, at: Date.now() });
    if (state.hits.length > MAX_HITS) state.hits.shift();
    if (window.__czpAdSkipDebug) console.debug('[czp:ad-skip]', label, url);
  }

  function findRule(url, method) {
    if (!url) return null;
    for (let i = 0; i < RULES.length; i++) {
      try {
        if (RULES[i].match(url, method)) return RULES[i];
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
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  function stubBody(rule) {
    return rule.body ? rule.body() : { code: 200, message: null, content: null };
  }

  // ── fetch 후킹 ─────────────────────────────────────────────────

  const rewriteResponse = async (response, rule) => {
    try {
      if (!response || typeof response.clone !== 'function') return response;
      const data = await response.clone().json();
      const next = rule.mutate ? rule.mutate(data) : data;

      // 본문을 다시 만들면 원본 content-length / content-encoding 은 더 이상 맞지 않는다.
      const headers = new Headers(response.headers);
      headers.delete('content-length');
      headers.delete('content-encoding');
      headers.set('content-type', 'application/json; charset=utf-8');

      const out = new Response(JSON.stringify(next), {
        status: response.status,
        statusText: response.statusText,
        headers: headers,
      });
      Object.defineProperty(out, 'url', { value: response.url });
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
        const rule = state.enabled ? findRule(url, method) : null;
        if (!rule) return Reflect.apply(target, thisArg, args);

        trace(rule.label, url);

        if (rule.action === 'block') {
          return Promise.reject(new TypeError('Failed to fetch (czp-ad-skip)'));
        }
        if (rule.action === 'stub') {
          return Promise.resolve(
            new Response(JSON.stringify(stubBody(rule)), {
              status: 200,
              statusText: 'OK',
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        return Reflect.apply(target, thisArg, args).then(response => rewriteResponse(response, rule));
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
        const rule = state.enabled && info ? findRule(info.url, info.method) : null;
        if (!rule) return Reflect.apply(target, thisArg, args);

        trace(rule.label, info.url);

        if (rule.action === 'block') {
          dispatchBlocked(thisArg);
          return undefined;
        }

        const xhr = thisArg;
        // responseType 이 text/json 계열이 아니면 본문을 해석할 수 없으므로 건너뛴다.
        const type = xhr.responseType;
        const canRewrite = type === '' || type === 'text' || type === 'json';
        if (!canRewrite) return Reflect.apply(target, thisArg, args);

        Object.defineProperty(xhr, 'response', {
          configurable: true,
          get() {
            const entry = patched.get(this);
            if (!entry || !entry.done) return nativeResponse.call(this);
            return this.responseType === 'json' ? entry.json : entry.text;
          },
        });
        Object.defineProperty(xhr, 'responseText', {
          configurable: true,
          get() {
            const entry = patched.get(this);
            if (!entry || !entry.done) return nativeResponseText.call(this);
            return entry.text;
          },
        });

        xhr.addEventListener('readystatechange', function () {
          if (xhr.readyState !== 4) return;
          try {
            const raw = type === 'json' ? nativeResponse.call(xhr) : nativeResponseText.call(xhr);
            const parsed = typeof raw === 'string' ? safeJson(raw) : raw;
            const next = rule.action === 'stub' ? stubBody(rule) : rule.mutate ? rule.mutate(parsed) : parsed;
            patched.set(xhr, { done: true, json: next, text: JSON.stringify(next) });
          } catch {
            /* 해석 실패 시 원본 응답 유지 */
          }
        });

        return Reflect.apply(target, thisArg, args);
      },
    });
  }

  // ── 설정 토글 ─────────────────────────────────────────────────

  window.addEventListener('message', event => {
    // 같은 창에서 온 메시지만 처리한다. (jsdom 등 일부 환경은 source 를 null 로 준다)
    if (event.source && event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== 'czp-ad-skip') return;
    state.enabled = data.enabled !== false;
  });

  window.__czpAdSkip = {
    setEnabled(value) {
      state.enabled = value !== false;
    },
    isEnabled() {
      return state.enabled;
    },
    hits() {
      return state.hits.slice();
    },
    rules() {
      return RULES.map(rule => rule.label);
    },
  };

  installFetchHook();
  installXhrHook();
})();
