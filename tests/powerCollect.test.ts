import { afterEach, describe, expect, it } from 'vitest';
import { findPowerClaimButton, isPowerClaimButton, isPowerPlaybackActive } from '../src/utils/powerDom';

const makeButton = (text = '', attrs: Record<string, string> = {}): HTMLButtonElement => {
  const button = document.createElement('button');
  button.textContent = text;
  for (const [key, value] of Object.entries(attrs)) button.setAttribute(key, value);
  return button;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('통나무 수령 버튼 판별', () => {
  it('통나무 문구와 받기 문구가 함께 있으면 수령 버튼이다', () => {
    expect(isPowerClaimButton(makeButton('통나무 5개 받기'))).toBe(true);
    expect(isPowerClaimButton(makeButton('파워 수령'))).toBe(true);
    expect(isPowerClaimButton(makeButton('', { 'aria-label': '통나무 받기' }))).toBe(true);
  });

  it('문구가 일부만 맞으면 수령 버튼이 아니다', () => {
    expect(isPowerClaimButton(makeButton('통나무 5개'))).toBe(false);
    expect(isPowerClaimButton(makeButton('받기'))).toBe(false);
    expect(isPowerClaimButton(makeButton('일반 채팅 버튼'))).toBe(false);
  });

  it('비활성/접기 버튼은 제외한다', () => {
    const disabled = makeButton('통나무 받기');
    disabled.disabled = true;
    expect(isPowerClaimButton(disabled)).toBe(false);

    expect(isPowerClaimButton(makeButton('통나무 받기', { 'aria-expanded': 'false' }))).toBe(false);
  });

  it('랭킹 영역 안의 버튼은 제외한다', () => {
    const ranking = document.createElement('div');
    ranking.className = '_ranking_list_abc';
    const button = makeButton('통나무 받기');
    ranking.appendChild(button);
    document.body.appendChild(ranking);

    expect(isPowerClaimButton(button)).toBe(false);
    expect(isPowerClaimButton(makeButton('통나무 받기', { class: 'ranking-button' }))).toBe(false);
  });

  it('power_button 클래스는 문구 없이도 인식한다', () => {
    expect(isPowerClaimButton(makeButton('', { class: 'power_button__abc' }))).toBe(true);
  });

  it('컨테이너에서 첫 번째 수령 버튼을 찾는다', () => {
    const container = document.createElement('div');
    const normal = makeButton('일반');
    const claim = makeButton('통나무 받기');
    container.append(normal, claim);
    document.body.appendChild(container);

    expect(findPowerClaimButton(container)).toBe(claim);
    expect(findPowerClaimButton(makeButton('없음'))).toBeNull();
  });
});

describe('통나무 수집 재생 조건', () => {
  it('재생 중이고 데이터가 준비된 영상만 허용한다', () => {
    expect(isPowerPlaybackActive(null)).toBe(false);
    expect(isPowerPlaybackActive({ paused: true, ended: false, readyState: 4 })).toBe(false);
    expect(isPowerPlaybackActive({ paused: false, ended: true, readyState: 4 })).toBe(false);
    expect(isPowerPlaybackActive({ paused: false, ended: false, readyState: 1 })).toBe(false);
    expect(isPowerPlaybackActive({ paused: false, ended: false, readyState: 2 })).toBe(true);
  });
});
