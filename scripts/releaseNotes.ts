import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export type CommitEntry = {
  hash: string;
  subject: string;
  author: string;
  date: string;
  /** 커밋 본문. 릴리스 노트에서는 사용자에게 보이는 상세 설명으로 렌더링한다. */
  body?: string;
};

export type CommitGroup = 'feat' | 'fix' | 'perf' | 'docs' | 'etc';

export type ReleaseNotesInput = {
  version: string;
  buildId: string;
  commit: string;
  builtAt: string;
  repo: string;
  previousTag: string;
  previousBuildCommit: string;
  versionCommits: CommitEntry[];
  buildCommits: CommitEntry[];
};

const GROUP_TITLES: Record<CommitGroup, string> = {
  feat: '✨ 기능',
  fix: '🐛 수정',
  perf: '⚡ 성능',
  docs: '📝 문서',
  etc: '🔧 기타',
};

const GROUP_ORDER: CommitGroup[] = ['feat', 'fix', 'perf', 'docs', 'etc'];

const shortSha = (hash: string): string => hash.slice(0, 7);

const commitUrl = (repo: string, hash: string): string => `https://github.com/${repo}/commit/${hash}`;

const compareUrl = (repo: string, from: string, to: string): string =>
  `https://github.com/${repo}/compare/${from}...${to}`;

const formatBuiltAt = (iso: string): string => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;

  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(
    date.getUTCHours(),
  )}:${pad(date.getUTCMinutes())} UTC`;
};

/**
 * Conventional Commit 접두사를 릴리스 노트 그룹으로 바꾼다.
 * 접두사가 없거나 알 수 없는 타입이면 기타로 분류한다.
 */
export function classifyCommit(subject: string): { group: CommitGroup; text: string } {
  const trimmed = subject.trim();
  const match = /^([a-zA-Z]+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/u.exec(trimmed);

  if (!match) {
    return { group: 'etc', text: trimmed };
  }

  const type = match[1].toLowerCase();
  const scope = match[2]?.trim();
  const breaking = match[3] === '!';
  const description = match[4].trim();

  let group: CommitGroup;
  switch (type) {
    case 'feat':
    case 'feature':
      group = 'feat';
      break;
    case 'fix':
    case 'hotfix':
      group = 'fix';
      break;
    case 'perf':
      group = 'perf';
      break;
    case 'docs':
    case 'doc':
      group = 'docs';
      break;
    default:
      group = 'etc';
  }

  const scopeText = scope ? `**${scope}**: ` : '';
  const breakingText = breaking ? ' ⚠️' : '';
  return { group, text: `${scopeText}${description}${breakingText}` };
}

const FIELD_SEPARATOR = '\x1f';
const RECORD_SEPARATOR = '\x1e';
const LOG_FORMAT = `%H${FIELD_SEPARATOR}%s${FIELD_SEPARATOR}%an${FIELD_SEPARATOR}%ad${FIELD_SEPARATOR}%b${RECORD_SEPARATOR}`;

const parseRecord = (record: string): CommitEntry | null => {
  const fields = record.trim().split(FIELD_SEPARATOR);
  const [hash, subject, author, date, ...bodyParts] = fields;
  if (!hash?.trim() || !subject?.trim()) return null;

  const body = bodyParts.join(FIELD_SEPARATOR).trim();
  return {
    hash: hash.trim(),
    subject: subject.trim(),
    author: (author ?? '').trim(),
    date: (date ?? '').trim(),
    ...(body ? { body } : {}),
  };
};

/**
 * `git log --pretty=format:...%b` 출력을 파싱한다.
 * 본문은 여러 줄일 수 있으므로 레코드 구분자(\x1e)를 사용하고, 예전 형식
 * (`%H%x1f%s%x1f%an%x1f%ad` 한 줄)도 계속 읽을 수 있게 처리한다.
 */
export function parseGitLog(output: string): CommitEntry[] {
  if (output.includes(RECORD_SEPARATOR)) {
    return output
      .split(RECORD_SEPARATOR)
      .map(parseRecord)
      .filter((entry): entry is CommitEntry => entry !== null);
  }

  return output
    .split('\n')
    .filter(Boolean)
    .map(parseRecord)
    .filter((entry): entry is CommitEntry => entry !== null);
}

/**
 * git 로그를 읽는다. from 이 비어 있으면 전체 히스토리를 쏟아내지 않도록
 * 최근 50개만 사용한다.
 */
export function readCommits(from: string, to = 'HEAD'): CommitEntry[] {
  const args = from
    ? ['log', `${from}..${to}`, '--no-merges', `--pretty=format:${LOG_FORMAT}`, '--date=short']
    : ['log', to, '--max-count=50', '--no-merges', `--pretty=format:${LOG_FORMAT}`, '--date=short'];

  const output = execFileSync('git', args, { encoding: 'utf8' });
  return parseGitLog(output);
}

const DETAIL_TRAILER = /^(?:co-authored-by|signed-off-by|reviewed-by|refs|see also):/iu;
const DETAIL_BULLET = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/u;

/**
 * 커밋 본문의 bullet 목록을 릴리스 노트용 상세 설명으로 바꾼다.
 * 줄바꿈으로 이어진 설명은 직전 bullet 에 합치고, Co-authored-by 같은
 * Git trailer 는 릴리스 노트에서 제외한다.
 */
export function extractCommitDetails(body?: string): string[] {
  if (!body) return [];

  const details: string[] = [];
  for (const rawLine of body.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || DETAIL_TRAILER.test(line)) continue;

    const bullet = DETAIL_BULLET.exec(line);
    if (bullet) {
      details.push(bullet[1].trim());
      continue;
    }

    if (details.length > 0) {
      details[details.length - 1] = `${details[details.length - 1]} ${line}`;
    } else {
      details.push(line);
    }
  }

  return details;
}

const renderGroups = (commits: CommitEntry[], repo: string, level: 3 | 4): string[] => {
  const groups = new Map<CommitGroup, string[]>();

  for (const commit of commits) {
    const { group, text } = classifyCommit(commit.subject);
    const list = groups.get(group) ?? [];
    list.push(`- ${text} ([${shortSha(commit.hash)}](${commitUrl(repo, commit.hash)}))`);

    for (const detail of extractCommitDetails(commit.body)) {
      list.push(`  - ${detail}`);
    }

    groups.set(group, list);
  }

  const lines: string[] = [];
  for (const group of GROUP_ORDER) {
    const entries = groups.get(group);
    if (!entries || entries.length === 0) continue;

    lines.push(`${'#'.repeat(level)} ${GROUP_TITLES[group]}`, '', ...entries, '');
  }

  return lines;
};

const renderBuildMeta = (input: ReleaseNotesInput): string[] => [
  `> 빌드 \`${input.buildId}\` · 커밋 [\`${shortSha(input.commit)}\`](${commitUrl(input.repo, input.commit)}) · ${formatBuiltAt(input.builtAt)}`,
  '',
];

const renderFooter = (input: ReleaseNotesInput): string[] => {
  const changesUrl = input.previousTag
    ? compareUrl(input.repo, input.previousTag, input.commit)
    : `https://github.com/${input.repo}/commits/${input.commit}`;

  return [
    '---',
    '',
    `**전체 변경**: ${changesUrl}`,
    '',
    '**자동 업데이트 (Windows)**: `update-extension.cmd` 실행 → 1분 내 자동 재로드 → 치지직 탭 새로고침',
    '',
    '**자동 업데이트 (macOS)**: `update-extension-macos.zip` 압축 해제 후 `update-extension.command` 실행',
    '',
    '**수동 설치**: `chzzk-plus-extension.zip` 압축 해제 후 `chrome://extensions` 에 로드',
    '',
  ];
};

const sameCommits = (left: CommitEntry[], right: CommitEntry[]): boolean =>
  left.length === right.length && left.every((commit, index) => commit.hash === right[index].hash);

/** 버전별 릴리스(v2.1.0)에 넣을 누적 변경 사항. */
export function renderVersionNotes(input: ReleaseNotesInput): string {
  const lines: string[] = [`## v${input.version}`, '', ...renderBuildMeta(input)];

  if (input.previousTag) {
    lines.push(`**\`${input.previousTag}\` 이후 변경 사항**`, '');
  } else {
    lines.push('**최근 변경 사항**', '');
  }

  if (input.versionCommits.length === 0) {
    lines.push('기록된 변경 사항이 없습니다.', '');
  } else {
    lines.push(...renderGroups(input.versionCommits, input.repo, 3));
  }

  lines.push(...renderFooter(input));
  return `${lines.join('\n').trim()}\n`;
}

/**
 * latest 롤링 릴리스에 넣을 노트. 이번 빌드의 변경과 버전 전체 변경을
 * 함께 보여 주어 업데이트 직후 무엇이 바뀌었는지 바로 알 수 있게 한다.
 */
export function renderLatestNotes(input: ReleaseNotesInput): string {
  const lines: string[] = [
    `## 최신 빌드 v${input.version}`,
    '',
    ...renderBuildMeta(input),
    `**버전 릴리스**: [v${input.version}](https://github.com/${input.repo}/releases/tag/v${input.version})`,
    '',
  ];

  if (sameCommits(input.buildCommits, input.versionCommits)) {
    lines.push(...renderGroups(input.versionCommits, input.repo, 3));
  } else {
    lines.push('### 이번 빌드 변경 사항', '');
    if (input.buildCommits.length === 0) {
      lines.push('이번 빌드는 코드 변경 없이 다시 빌드되었습니다.', '');
    } else {
      lines.push(...renderGroups(input.buildCommits, input.repo, 4));
    }

    lines.push(`### v${input.version} 전체 변경 사항`, '');
    if (input.versionCommits.length === 0) {
      lines.push('기록된 변경 사항이 없습니다.', '');
    } else {
      lines.push(...renderGroups(input.versionCommits, input.repo, 4));
    }
  }

  lines.push(...renderFooter(input));
  return `${lines.join('\n').trim()}\n`;
}

type ParsedArgs = Record<string, string>;

const parseArgs = (argv: string[]): ParsedArgs => {
  const result: ParsedArgs = {};

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (!arg.startsWith('--')) continue;

    const key = arg.slice(2);
    const next = argv[index + 1];
    if (next === undefined || next.startsWith('--')) {
      result[key] = '';
      continue;
    }

    result[key] = next;
    index += 1;
  }

  return result;
};

const requireArg = (args: ParsedArgs, key: string): string => {
  const value = args[key];
  if (value === undefined) {
    throw new Error(`--${key} 값이 필요합니다.`);
  }
  return value;
};

function main(): void {
  const args = parseArgs(process.argv.slice(2));

  const to = args.to || 'HEAD';

  const input: ReleaseNotesInput = {
    version: requireArg(args, 'version'),
    buildId: requireArg(args, 'build-id'),
    commit: requireArg(args, 'commit'),
    builtAt: requireArg(args, 'built-at'),
    repo: requireArg(args, 'repo'),
    previousTag: args['previous-tag'] ?? '',
    previousBuildCommit: args['previous-build-commit'] ?? '',
    versionCommits: [],
    buildCommits: [],
  };

  input.versionCommits = readCommits(input.previousTag, to);
  input.buildCommits = input.previousBuildCommit ? readCommits(input.previousBuildCommit, to) : input.versionCommits;

  const versionNotes = renderVersionNotes(input);
  const latestNotes = renderLatestNotes(input);

  writeFileSync(requireArg(args, 'version-output'), versionNotes);
  writeFileSync(requireArg(args, 'latest-output'), latestNotes);

  console.log(
    `release notes generated: version=${input.versionCommits.length} commits, build=${input.buildCommits.length} commits`,
  );
}

const isDirectRun = process.argv[1] ? import.meta.url === pathToFileURL(process.argv[1]).href : false;
if (isDirectRun) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
