import { describe, it, expect, beforeEach } from 'vitest';
import {
  isBlindedText,
  findTextElement,
  isBlindItem,
  cacheOriginalMessage,
  extractOriginalText,
  processBlindItem,
  messageTextCache,
} from '../src/feature/blindRestore';

describe('Blind Chat Restore', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    messageTextCache.clear();
  });

  it('detects cleanbot and moderator blinded text patterns', () => {
    expect(isBlindedText('클린봇이 부적절한 표현을 감지한 메시지입니다.')).toBe(true);
    expect(isBlindedText('스트리머 또는 관리자에 의해 블라인드 처리된 메시지입니다.')).toBe(true);
    expect(isBlindedText('메시지가 블라인드 처리되었습니다.')).toBe(true);
    expect(isBlindedText('운영원칙에 따라 삭제된 메시지입니다.')).toBe(true);
    expect(isBlindedText('가려진 메시지입니다.')).toBe(true);
    expect(isBlindedText('안녕하세요 반갑습니다!')).toBe(false);
  });

  it('correctly distinguishes message text from nickname span with similar classes', () => {
    const item = document.createElement('div');
    item.className = 'live_chatting_list_item__abc _item_sg7hy_7';

    // 닉네임 요소 (치지직 css-module: _text_dtc6c_2)
    const nickBtn = document.createElement('button');
    nickBtn.className = 'live_chatting_username_button__abc';
    const nickSpan = document.createElement('span');
    nickSpan.className = 'live_chatting_username_nickname__abc _text_dtc6c_2';
    nickSpan.textContent = '침착맨';
    nickBtn.appendChild(nickSpan);
    item.appendChild(nickBtn);

    // 메시지 본문 요소 (치지직 css-module: _text_1s877_1)
    const contentSpan = document.createElement('span');
    contentSpan.className = 'live_chatting_message_text__abc _text_1s877_1';
    contentSpan.textContent = '클린봇이 부적절한 표현을 감지했습니다.';
    item.appendChild(contentSpan);

    const found = findTextElement(item);
    expect(found).not.toBeNull();
    expect(found).toBe(contentSpan);
    expect(found?.textContent).toBe('클린봇이 부적절한 표현을 감지했습니다.');
    expect(isBlindItem(item)).toBe(true);
  });

  it('caches original text before message is blinded', () => {
    const item = document.createElement('div');
    item.setAttribute('data-czp-msg-id', 'msg_101');
    const textSpan = document.createElement('span');
    textSpan.className = 'live_chatting_message_text__abc';
    textSpan.textContent = '이것은 원본 메시지입니다';
    item.appendChild(textSpan);

    cacheOriginalMessage(item);

    expect(item.getAttribute('data-czp-cached-text')).toBe('이것은 원본 메시지입니다');
    expect(messageTextCache.get('msg_101')).toBe('이것은 원본 메시지입니다');
    expect(extractOriginalText(item)).toBe('이것은 원본 메시지입니다');
  });

  it('prioritizes data-czp-original-content from MAIN world if present', () => {
    const item = document.createElement('div');
    item.setAttribute('data-czp-original-content', '파이버에서 추출한 진짜 원본');

    const textSpan = document.createElement('span');
    textSpan.className = 'live_chatting_message_text__abc';
    textSpan.textContent = '클린봇이 부적절한 표현을 감지한 메시지입니다.';
    item.appendChild(textSpan);

    cacheOriginalMessage(item);

    expect(extractOriginalText(item)).toBe('파이버에서 추출한 진짜 원본');
  });

  it('restores text when blinded item is processed', () => {
    const item = document.createElement('div');
    item.setAttribute('data-czp-original-content', '되살릴 원본 내용');

    const textSpan = document.createElement('span');
    textSpan.className = 'live_chatting_message_text__abc';
    textSpan.textContent = '클린봇이 부적절한 표현을 감지한 메시지입니다.';
    item.appendChild(textSpan);

    // Initial cache and restore check
    cacheOriginalMessage(item);
    expect(extractOriginalText(item)).toBe('되살릴 원본 내용');

    // Test processBlindItem execution safety
    processBlindItem(item);
    expect(item.getAttribute('data-czp-cached-text')).toBe('되살릴 원본 내용');
  });

  it('prevents infinite attribute mutation loop by checking existing cached attribute', () => {
    const item = document.createElement('div');
    item.setAttribute('data-czp-cached-text', '이미 캐시된 내용');

    item.setAttribute = (name: string, val: string) => {
      if (name === 'data-czp-cached-text') {
        throw new Error('Infinite mutation loop: attempted to set data-czp-cached-text again!');
      }
      Element.prototype.setAttribute.call(item, name, val);
    };

    // Should return immediately without re-setting attribute
    expect(() => cacheOriginalMessage(item)).not.toThrow();
  });
});
