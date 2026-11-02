/**
 * Cheese Plus - MAIN world inject script
 *
 * 이 스크립트는 페이지(MAIN world) 컨텍스트에서 실행된다. content script(ISOLATED world)
 * 에서는 접근할 수 없는 React 내부(__reactFiber$ / __reactProps$)를 읽기 위함이다.
 *
 * 핵심 아이디어:
 *  - DOM attribute 는 ISOLATED/MAIN world 간 공유된다.
 *  - 따라서 여기서 fiber 로 읽은 정보를 chzzk DOM 노드에 data-czp-* 속성으로 "찍어"두면,
 *    content script 는 난독화 클래스명에 의존하지 않고 안정적인 속성으로 채팅을 다룰 수 있다.
 *  - 이 스크립트가 동작하지 않아도(예: chzzk 내부 구조 변경) content script 는 기존
 *    클래스 기반 로직으로 자동 폴백하므로 안전하다.
 *
 * 번들러로 처리하면 안 된다(crxjs 의 content-script 로더는 chrome API 에 의존하는데
 * MAIN world 에는 chrome 이 없다). 그래서 의존성 없는 순수 JS 로 작성하고 public/ 에 둔다.
 */
(function () {
  'use strict';

  if (window.__czpInjected) return;
  window.__czpInjected = true;

  var CHAT_ROOT_SELECTOR = '#aside-chatting';

  function getReactProps(node) {
    for (var key in node) {
      if (key.indexOf('__reactProps$') === 0) return node[key];
    }
    return null;
  }

  function getReactFiber(node) {
    for (var key in node) {
      if (key.indexOf('__reactFiber$') === 0 || key.indexOf('__reactInternalInstance$') === 0) {
        return node[key];
      }
    }
    return null;
  }

  function getChatMessageFromFiber(fiber) {
    if (!fiber) return null;
    var p = fiber.memoizedProps;
    if (p) {
      if (p.chatMessage) return p.chatMessage;
      if (p.message && typeof p.message === 'object' && (p.message.content || p.message.originalContent || p.message.profile || p.message.userIdHash)) return p.message;
      if (p.chat && typeof p.chat === 'object' && (p.chat.content || p.chat.originalContent || p.chat.profile)) return p.chat;
      if (p.item && typeof p.item === 'object' && (p.item.content || p.item.originalContent || p.item.profile)) return p.item;
      if (p.data && typeof p.data === 'object' && (p.data.content || p.data.originalContent || p.data.profile)) return p.data;
    }
    return null;
  }

  // chzzk 의 채팅 메시지 객체를 props / fiber 트리에서 찾는다.
  // DOM 노드(HostComponent)에서 부모 React 컴포넌트(fiber.return)로 상향 탐색하여 props 를 확보한다.
  function findChatMessage(node) {
    var props = getReactProps(node);
    if (props) {
      if (props.chatMessage) return props.chatMessage;
      if (props.message && typeof props.message === 'object') return props.message;
      if (props.children && props.children.props) {
        var cp = props.children.props;
        if (cp.chatMessage) return cp.chatMessage;
        if (cp.message && typeof cp.message === 'object') return cp.message;
      }
    }

    var fiber = getReactFiber(node);
    if (!fiber) return null;

    // 1. 자기 자신
    var msg = getChatMessageFromFiber(fiber);
    if (msg) return msg;

    // 2. 부모 컴포넌트 방향(return) 탐색 (HostComponent -> React 컴포넌트)
    var curr = fiber.return;
    var depth = 0;
    while (curr && depth < 12) {
      msg = getChatMessageFromFiber(curr);
      if (msg) return msg;
      curr = curr.return;
      depth++;
    }

    // 3. 자식 방향(child) 폴백 탐색
    curr = fiber.child;
    depth = 0;
    while (curr && depth < 6) {
      msg = getChatMessageFromFiber(curr);
      if (msg) return msg;
      curr = curr.child;
      depth++;
    }

    return null;
  }

  // chzzk 의 chatMessage.profile 은 JSON 문자열 또는 객체일 수 있어 둘 다 처리한다.
  function extractNickname(chatMessage) {
    if (!chatMessage) return null;
    var profile = chatMessage.profile;
    if (typeof profile === 'string') {
      try {
        profile = JSON.parse(profile);
      } catch (e) {
        profile = null;
      }
    }
    return (
      (profile && profile.nickname) ||
      chatMessage.nickname ||
      (chatMessage.userProfile && chatMessage.userProfile.nickname) ||
      null
    );
  }

  function extractRole(chatMessage) {
    if (!chatMessage) return 'common_user';
    var profile = chatMessage.profile;
    if (typeof profile === 'string') {
      try {
        profile = JSON.parse(profile);
      } catch (e) {
        profile = null;
      }
    }
    var code =
      (profile && (profile.userRoleCode || profile.roleCode || profile.role)) ||
      chatMessage.userRoleCode ||
      chatMessage.roleCode ||
      '';

    var lower = String(code).toLowerCase();
    if (lower.indexOf('streamer') !== -1) return 'streamer';
    if (lower.indexOf('manager') !== -1) return 'manager';

    var badges =
      chatMessage.displayBadgeList ||
      chatMessage.badgeList ||
      chatMessage.userBadges ||
      (profile && (profile.displayBadgeList || profile.badgeList || profile.activityBadges));
    if (Array.isArray(badges)) {
      for (var i = 0; i < badges.length; i++) {
        var b = badges[i];
        var bStr = JSON.stringify(b).toLowerCase();
        if (bStr.indexOf('streamer') !== -1 || bStr.indexOf('스트리머') !== -1) return 'streamer';
        if (
          bStr.indexOf('manager') !== -1 ||
          bStr.indexOf('매니저') !== -1 ||
          bStr.indexOf('관리자') !== -1
        )
          return 'manager';
      }
    }

    return lower || 'common_user';
  }

  function isDonation(chatMessage) {
    if (!chatMessage) return false;
    var extras = chatMessage.extras;
    if (typeof extras === 'string') {
      try {
        extras = JSON.parse(extras);
      } catch (e) {
        extras = null;
      }
    }
    return !!(
      (extras && extras.payAmount) ||
      chatMessage.messageTypeCode === 10 ||
      chatMessage.msgTypeCode === 10 ||
      chatMessage.payAmount
    );
  }

  function extractContentString(content) {
    if (!content) return '';
    if (typeof content === 'string') {
      var trimmed = content.trim();
      if (
        (trimmed.charAt(0) === '{' && trimmed.charAt(trimmed.length - 1) === '}') ||
        (trimmed.charAt(0) === '[' && trimmed.charAt(trimmed.length - 1) === ']')
      ) {
        try {
          var parsed = JSON.parse(trimmed);
          var fromParsed = extractContentString(parsed);
          if (fromParsed) return fromParsed;
        } catch (e) {
          // not json, return trimmed
        }
      }
      return content;
    }
    if (Array.isArray(content)) {
      return content
        .map(function (item) {
          if (!item) return '';
          if (typeof item === 'string') return item;
          if (typeof item === 'object') {
            if (item.type === 'text') return item.value || '';
            if (item.type === 'emoji') return '{' + (item.name || '이모티콘') + '}';
            if (item.value) return item.value;
            if (item.content) return extractContentString(item.content);
            if (item.text) return item.text;
          }
          return '';
        })
        .join('');
    }
    if (typeof content === 'object') {
      if (content.value) return content.value;
      if (content.content) return extractContentString(content.content);
      if (content.text) return content.text;
    }
    return '';
  }

  function extractOriginalContent(chatMessage) {
    if (!chatMessage) return null;
    var raw =
      chatMessage.originalContent ||
      chatMessage.rawContent ||
      chatMessage.unmaskedContent ||
      chatMessage.originContent ||
      (chatMessage.extras && (chatMessage.extras.originalContent || chatMessage.extras.originContent)) ||
      chatMessage.content;
    var text = extractContentString(raw);
    if (!text) return null;
    if (
      text.indexOf('블라인드') !== -1 ||
      text.indexOf('클린봇') !== -1 ||
      text.indexOf('삭제된 메시지') !== -1 ||
      text.indexOf('부적절한 표현') !== -1
    ) {
      return null;
    }
    return text;
  }

  function stampChatItem(el) {
    if (!el || el.nodeType !== 1) return;
    var msg = findChatMessage(el);
    if (!msg) return;

    if (!el.hasAttribute('data-czp-chat-item')) {
      el.setAttribute('data-czp-chat-item', '');
    }
    var nick = extractNickname(msg);
    if (nick != null && !el.hasAttribute('data-czp-nick')) {
      el.setAttribute('data-czp-nick', String(nick));
    }

    var role = extractRole(msg);
    if (role && !el.hasAttribute('data-czp-role')) {
      el.setAttribute('data-czp-role', String(role).toLowerCase());
    }

    if (isDonation(msg) && !el.hasAttribute('data-czp-donation')) {
      el.setAttribute('data-czp-donation', 'true');
    }

    var original = extractOriginalContent(msg);
    if (original && (!el.hasAttribute('data-czp-original-content') || el.getAttribute('data-czp-original-content') !== original)) {
      el.setAttribute('data-czp-original-content', original);
    }

    var msgId = msg.messageId || msg.msgId || (msg.time ? msg.time + '_' + (nick || '') : null);
    if (msgId && !el.hasAttribute('data-czp-msg-id')) {
      el.setAttribute('data-czp-msg-id', String(msgId));
    }
  }

  function processTree(node) {
    if (!node || node.nodeType !== 1) return;
    stampChatItem(node);
    if (node.querySelectorAll) {
      var children = node.querySelectorAll('[class*="item"], [class*="message"], [role="listitem"], li, div');
      for (var k = 0; k < children.length; k++) {
        stampChatItem(children[k]);
      }
    }
  }

  // 채팅 영역 안에서 추가되는 노드 및 속성 변경 처리
  var observer = new MutationObserver(function (mutations) {
    for (var i = 0; i < mutations.length; i++) {
      var m = mutations[i];
      if (m.type === 'childList') {
        var added = m.addedNodes;
        for (var j = 0; j < added.length; j++) {
          var node = added[j];
          if (node.nodeType !== 1) continue;
          if (!node.closest || !node.closest(CHAT_ROOT_SELECTOR)) continue;
          processTree(node);
        }
      } else if (m.type === 'attributes') {
        var target = m.target;
        if (target && target.nodeType === 1 && target.closest && target.closest(CHAT_ROOT_SELECTOR)) {
          stampChatItem(target);
        }
      }
    }
  });

  function start() {
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style'],
    });
    // 이미 그려져 있는 채팅도 한 번 처리
    var root = document.querySelector(CHAT_ROOT_SELECTOR);
    if (root) {
      processTree(root);
    }
  }

  if (document.documentElement) {
    start();
  } else {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  }
})();
