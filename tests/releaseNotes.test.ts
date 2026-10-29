import { describe, expect, it } from 'vitest';

import {
  classifyCommit,
  extractCommitDetails,
  parseGitLog,
  renderLatestNotes,
  renderVersionNotes,
  type CommitEntry,
  type ReleaseNotesInput,
} from '../scripts/releaseNotes';

const commit = (hash: string, subject: string, body?: string): CommitEntry => ({
  hash,
  subject,
  author: 'Yeonjaewoo',
  date: '2026-10-27',
  ...(body ? { body } : {}),
});

const baseInput = (overrides: Partial<ReleaseNotesInput> = {}): ReleaseNotesInput => ({
  version: '2.1.0',
  buildId: '2.1.0+abcdef1.20261027T010203456Z.run1.1',
  commit: 'abcdef1234567890',
  builtAt: '2026-10-27T01:02:03.456Z',
  repo: 'Yeonjaewoo/chzzk-plus-personal',
  previousTag: 'v2.0.9',
  previousBuildCommit: '1111111aaaa',
  versionCommits: [
    commit('1111111aaaa', 'feat(update): 자동 업데이트 추가'),
    commit('2222222bbbb', 'fix: 재로드 루프 방지'),
    commit('3333333cccc', 'perf: 폴링 비용 감소'),
    commit('4444444dddd', 'docs: Windows 절차 갱신'),
    commit('5555555eeee', 'chore: 의존성 정리'),
  ],
  buildCommits: [
    commit('6666666ffff', 'fix: 업데이터 경로 검사 추가'),
    commit('7777777gggg', 'docs: 릴리스 노트 안내 추가'),
  ],
  ...overrides,
});

describe('classifyCommit', () => {
  it('extracts the scope and description from a feature commit', () => {
    expect(classifyCommit('feat(update): 자동 업데이트 추가')).toEqual({
      group: 'feat',
      text: '**update**: 자동 업데이트 추가',
    });
  });

  it('maps hotfix to the fix group', () => {
    expect(classifyCommit('hotfix: 긴급 수정')).toEqual({ group: 'fix', text: '긴급 수정' });
  });

  it('maps docs, perf, and chore commits to their groups', () => {
    expect(classifyCommit('docs: 문서 갱신').group).toBe('docs');
    expect(classifyCommit('perf: 속도 개선').group).toBe('perf');
    expect(classifyCommit('chore: 정리').group).toBe('etc');
    expect(classifyCommit('ci: 워크플로 수정').group).toBe('etc');
  });

  it('keeps unprefixed commits in the etc group', () => {
    expect(classifyCommit('일반 커밋 메시지')).toEqual({ group: 'etc', text: '일반 커밋 메시지' });
  });

  it('marks breaking changes', () => {
    expect(classifyCommit('feat(api)!: 응답 형식 변경').text).toBe('**api**: 응답 형식 변경 ⚠️');
  });
});

describe('parseGitLog', () => {
  it('parses unit-separated git log lines', () => {
    const output =
      'abc123\x1ffeat: 기능 추가\x1f홍길동\x1f2026-10-27\n' + 'def456\x1ffix: 버그 수정\x1f김철수\x1f2026-10-26\n';

    expect(parseGitLog(output)).toEqual([
      { hash: 'abc123', subject: 'feat: 기능 추가', author: '홍길동', date: '2026-10-27' },
      { hash: 'def456', subject: 'fix: 버그 수정', author: '김철수', date: '2026-10-26' },
    ]);
  });

  it('ignores empty lines', () => {
    expect(parseGitLog('\n\n')).toEqual([]);
  });

  it('parses multiline commit bodies separated by record markers', () => {
    const output =
      'abc123\x1ffeat: 기능 추가\x1f홍길동\x1f2026-10-27\x1f- 첫 번째 설명\n- 두 번째 설명\x1e' +
      'def456\x1ffix: 버그 수정\x1f김철수\x1f2026-10-26\x1f\x1e';

    expect(parseGitLog(output)).toEqual([
      {
        hash: 'abc123',
        subject: 'feat: 기능 추가',
        author: '홍길동',
        date: '2026-10-27',
        body: '- 첫 번째 설명\n- 두 번째 설명',
      },
      { hash: 'def456', subject: 'fix: 버그 수정', author: '김철수', date: '2026-10-26' },
    ]);
  });
});

describe('extractCommitDetails', () => {
  it('turns bullet lines into details and joins wrapped lines', () => {
    expect(
      extractCommitDetails('- 첫 번째 설명\n  이어지는 설명\n- 두 번째 설명\n\nCo-authored-by: Someone <a@b.c>'),
    ).toEqual(['첫 번째 설명 이어지는 설명', '두 번째 설명']);
  });

  it('keeps a plain paragraph when there are no bullets', () => {
    expect(extractCommitDetails('사용자에게 보이는 변경 설명입니다.')).toEqual(['사용자에게 보이는 변경 설명입니다.']);
  });
});

describe('renderVersionNotes', () => {
  it('renders a cumulative changelog with grouped commits and links', () => {
    const notes = renderVersionNotes(baseInput());

    expect(notes).toContain('## v2.1.0');
    expect(notes).toContain('`v2.0.9` 이후 변경 사항');
    expect(notes).toContain('### ✨ 기능');
    expect(notes).toContain('### 🐛 수정');
    expect(notes).toContain('### ⚡ 성능');
    expect(notes).toContain('### 📝 문서');
    expect(notes).toContain('### 🔧 기타');
    expect(notes).toContain('자동 업데이트 추가');
    expect(notes).toContain('자동 업데이트 (Windows)');
    expect(notes).toContain('자동 업데이트 (macOS)');
    expect(notes).toContain('update-extension-macos.zip');
    expect(notes).toContain('https://github.com/Yeonjaewoo/chzzk-plus-personal/commit/1111111aaaa');
    expect(notes).toContain('https://github.com/Yeonjaewoo/chzzk-plus-personal/compare/v2.0.9...abcdef1234567890');
  });

  it('falls back to a commits URL when there is no previous tag', () => {
    const notes = renderVersionNotes(baseInput({ previousTag: '' }));

    expect(notes).toContain('**최근 변경 사항**');
    expect(notes).toContain('https://github.com/Yeonjaewoo/chzzk-plus-personal/commits/abcdef1234567890');
    expect(notes).not.toContain('compare/');
  });

  it('shows an empty message when there are no commits', () => {
    const notes = renderVersionNotes(baseInput({ versionCommits: [] }));
    expect(notes).toContain('기록된 변경 사항이 없습니다.');
  });

  it('renders commit body bullets as detailed explanations under each change', () => {
    const notes = renderVersionNotes(
      baseInput({
        versionCommits: [
          commit(
            '8888888hhhh',
            'fix(player): 볼륨 조절 범위 수정',
            '- 플레이어 어디에서나 반응하던 문제를 수정했습니다.\n- 이제 왼쪽 아래 볼륨바 위에서만 5%씩 조절됩니다.',
          ),
        ],
      }),
    );

    expect(notes).toContain('- **player**: 볼륨 조절 범위 수정');
    expect(notes).toContain('  - 플레이어 어디에서나 반응하던 문제를 수정했습니다.');
    expect(notes).toContain('  - 이제 왼쪽 아래 볼륨바 위에서만 5%씩 조절됩니다.');
  });
});

describe('renderLatestNotes', () => {
  it('separates this build from the whole version', () => {
    const notes = renderLatestNotes(baseInput());

    expect(notes).toContain('## 최신 빌드 v2.1.0');
    expect(notes).toContain('### 이번 빌드 변경 사항');
    expect(notes).toContain('업데이터 경로 검사 추가');
    expect(notes).toContain('### v2.1.0 전체 변경 사항');
    expect(notes).toContain('자동 업데이트 추가');
    expect(notes).toContain('https://github.com/Yeonjaewoo/chzzk-plus-personal/releases/tag/v2.1.0');
  });

  it('does not duplicate sections when the build covers the whole version', () => {
    const input = baseInput();
    const notes = renderLatestNotes(baseInput({ buildCommits: input.versionCommits }));

    expect(notes.match(/### ✨ 기능/g)).toHaveLength(1);
    expect(notes).not.toContain('### 이번 빌드 변경 사항');
    expect(notes).not.toContain('### v2.1.0 전체 변경 사항');
  });

  it('explains a rebuild with no code changes', () => {
    const notes = renderLatestNotes(baseInput({ buildCommits: [] }));

    expect(notes).toContain('이번 빌드는 코드 변경 없이 다시 빌드되었습니다.');
    expect(notes).toContain('### v2.1.0 전체 변경 사항');
  });
});
