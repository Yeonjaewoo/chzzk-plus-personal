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

  it('caches original DOM text and restores when later blinded by moderator', () => {
    const item = document.createElement('div');
    item.setAttribute('data-czp-msg-id', 'msg_mod_1');

    const textSpan = document.createElement('span');
    textSpan.className = 'live_chatting_message_text__abc _text_1s877_1';
    textSpan.textContent = '매니저에게 제재받기 전 작성한 원래 채팅';
    item.appendChild(textSpan);

    // 채팅이 처음 도착했을 때 DOM 텍스트 캐싱
    cacheOriginalMessage(item);
    expect(extractOriginalText(item)).toBe('매니저에게 제재받기 전 작성한 원래 채팅');

    // 이후 매니저에 의해 블라인드 처리됨 (텍스트 변경 및 클래스 부착)
    textSpan.textContent = '블라인드 처리된 메시지입니다.';
    item.className += ' live_chatting_message_is_hidden__abc';

    processBlindItem(item);
    expect(extractOriginalText(item)).toBe('매니저에게 제재받기 전 작성한 원래 채팅');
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

  it('치즈 후원(치트 후원) 메시지에 네이버 a11y 숨김 태그(.blind)가 있어도 블라인드로 오인식하지 않는다', () => {
    const donationItem = document.createElement('div');
    donationItem.className = 'live_chatting_list_item__abc _item_sg7hy_7 live_chatting_donation_item__xyz';
    donationItem.setAttribute('data-czp-donation', 'true');

    // 닉네임 버튼
    const nickBtn = document.createElement('button');
    nickBtn.className = 'live_chatting_username_button__abc';
    nickBtn.textContent = '후원자';
    donationItem.appendChild(nickBtn);

    // 치즈 아이콘 및 금액 (네이버 스크린리더 .blind 태그 포함)
    const cheeseSpan = document.createElement('span');
    cheeseSpan.className = 'live_chatting_donation_cheese__xyz';
    cheeseSpan.innerHTML = '<span class="blind">치즈</span> 1,000개';
    donationItem.appendChild(cheeseSpan);

    // 후원자가 보낸 정상 메시지
    const contentSpan = document.createElement('span');
    contentSpan.className = 'live_chatting_message_text__abc _text_1s877_1';
    contentSpan.textContent = '치트 후원 1,000개 갑니다! 방송 파이팅!';
    donationItem.appendChild(contentSpan);

    // 1. 텍스트 추출 시 .blind 치즈 라벨이 아닌 실제 후원 메시지 본문 추출
    const foundTextEl = findTextElement(donationItem);
    expect(foundTextEl).toBe(contentSpan);
    expect(foundTextEl?.textContent).toBe('치트 후원 1,000개 갑니다! 방송 파이팅!');

    // 2. .blind 태그가 존재함에도 정상 후원 메시지이므로 블라인드로 판정하지 않음
    expect(isBlindItem(donationItem)).toBe(false);

    // 3. processBlindItem 호출 시 복구 클래스/타이틀 미부착 확인
    processBlindItem(donationItem);
    expect(donationItem.hasAttribute('data-czp-blind-applied')).toBe(false);
    expect(donationItem.classList.contains('czp-blinded-target')).toBe(false);
    expect(contentSpan.classList.contains('czp-blinded-restored')).toBe(false);
  });

  it('메시지가 없는 단순 치즈 후원(익명/금액만 후원)도 블라인드로 오인식하지 않는다', () => {
    const silentDonation = document.createElement('div');
    silentDonation.className = 'live_chatting_list_item__abc _item_sg7hy_7 live_chatting_donation_item__xyz';
    silentDonation.setAttribute('data-czp-donation', 'true');

    const cheeseSpan = document.createElement('span');
    cheeseSpan.className = 'live_chatting_donation_cheese__xyz';
    cheeseSpan.innerHTML = '<span class="blind">치즈</span> 5,000개';
    silentDonation.appendChild(cheeseSpan);

    expect(findTextElement(silentDonation)).toBeNull();
    expect(isBlindItem(silentDonation)).toBe(false);
  });

  it('치즈 후원이 매니저에 의해 실제로 블라인드된 경우에는 원문을 정상 복구한다', () => {
    const donationItem = document.createElement('div');
    donationItem.className = 'live_chatting_list_item__abc _item_sg7hy_7 live_chatting_donation_item__xyz';
    donationItem.setAttribute('data-czp-donation', 'true');
    donationItem.setAttribute('data-czp-msg-id', 'donation_bad_1');

    const cheeseSpan = document.createElement('span');
    cheeseSpan.className = 'live_chatting_donation_cheese__xyz';
    cheeseSpan.innerHTML = '<span class="blind">치즈</span> 100개';
    donationItem.appendChild(cheeseSpan);

    const contentSpan = document.createElement('span');
    contentSpan.className = 'live_chatting_message_text__abc _text_1s877_1';
    contentSpan.textContent = '원래 작성된 후원 메시지입니다';
    donationItem.appendChild(contentSpan);

    // 도착 시 원문 캐싱
    cacheOriginalMessage(donationItem);
    expect(isBlindItem(donationItem)).toBe(false);

    // 사후 매니저 블라인드 처리
    contentSpan.textContent = '스트리머 또는 관리자에 의해 블라인드 처리된 메시지입니다.';
    donationItem.className += ' live_chatting_message_is_hidden__abc';

    expect(isBlindItem(donationItem)).toBe(true);
    expect(extractOriginalText(donationItem)).toBe('원래 작성된 후원 메시지입니다');
  });

  it('일반 대화 중 클린봇이나 블라인드 단어가 일상적으로 언급되어도 오인식하지 않는다', () => {
    expect(isBlindedText('클린봇 성능 좋네요')).toBe(false);
    expect(isBlindedText('이거 왜 블라인드임?')).toBe(false);
    expect(isBlindedText('블라인드 기준 알려주세요')).toBe(false);
    expect(isBlindedText('삭제하고 다시 씁니다')).toBe(false);
  });
});
