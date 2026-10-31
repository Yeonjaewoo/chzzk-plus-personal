#!/bin/bash
#
# 치즈 플러스 macOS 자동 업데이터
#
# latest 릴리스의 chzzk-plus-extension.zip을 내려받아 Chrome / Edge / Whale에
# 로드된 압축해제 확장 폴더를 새 빌드로 교체한다. Windows용
# update-extension.ps1과 같은 역할을 하며, macOS 기본 도구만 사용한다.

set -eo pipefail
IFS=$'\n\t'

REPO='Yeonjaewoo/chzzk-plus-personal'
ASSET_NAME='chzzk-plus-extension.zip'
BACKUP_ROOT="$HOME/Library/Application Support/CheesePlusUpdater/backups"
TEMP_ROOT=''

EXTENSION_PATH=''
ARCHIVE_PATH=''
TOKEN=''
ALL_PROFILES=0
NO_BACKUP=0
FORCE=0

if [ -t 1 ]; then
    C_CYAN=$'\033[36m'
    C_GREEN=$'\033[32m'
    C_YELLOW=$'\033[33m'
    C_RED=$'\033[31m'
    C_RESET=$'\033[0m'
else
    C_CYAN=''
    C_GREEN=''
    C_YELLOW=''
    C_RED=''
    C_RESET=''
fi

usage() {
    cat <<'EOF'
치즈 플러스 macOS 자동 업데이터

사용법:
  ./update-extension.sh [옵션]

옵션:
  --extension-path PATH  자동 탐지 대신 확장 폴더를 직접 지정
  --archive-path PATH    이미 받아둔 chzzk-plus-extension.zip 사용
  --token TOKEN          GitHub 개인 액세스 토큰 (기본: GH_TOKEN, GITHUB_TOKEN)
  --all-profiles         여러 브라우저 프로필을 모두 업데이트
  --no-backup            백업 없이 빠르게 업데이트 (롤백 불가)
  --force                같은 빌드여도 강제로 다시 덮어쓰기
  -h, --help             이 도움말 표시

예:
  ./update-extension.sh
  ./update-extension.sh --extension-path "$HOME/CheesePlus/dist"
  ./update-extension.sh --archive-path "$HOME/Downloads/chzzk-plus-extension.zip"
  ./update-extension.sh --all-profiles
EOF
}

# 로그는 stderr로 보낸다. 함수가 경로를 stdout으로 반환할 때 command substitution에
# 로그가 섞이지 않게 하기 위함이다.
log_step() {
    printf '%s==> %s%s\n' "$C_CYAN" "$*" "$C_RESET" >&2
}

log_ok() {
    printf '%s[OK] %s%s\n' "$C_GREEN" "$*" "$C_RESET" >&2
}

log_warn() {
    printf '%s[!] %s%s\n' "$C_YELLOW" "$*" "$C_RESET" >&2
}

die() {
    printf '%s[X] %s%s\n' "$C_RED" "$*" "$C_RESET" >&2
    exit 1
}

cleanup() {
    if [ -n "$TEMP_ROOT" ] && [ -d "$TEMP_ROOT" ]; then
        rm -rf "$TEMP_ROOT"
    fi
}

trap cleanup EXIT

require_command() {
    command -v "$1" >/dev/null 2>&1 || die "$1 명령을 찾지 못했습니다."
}

# Preferences / manifest.json / build-info.json 에서 UTF-8 JSON 값을 읽는다.
# macOS에 기본 포함된 osascript(JXA)를 써서 별도 런타임 설치를 요구하지 않는다.
json_get() {
    local file="$1"
    local key="$2"

    osascript -l JavaScript - "$file" "$key" <<'JXA'
ObjC.import('Foundation');

function run(argv) {
  try {
    const text = ObjC.unwrap(
      $.NSString.stringWithContentsOfFileEncodingError(argv[0], $.NSUTF8StringEncoding, null),
    );
    if (!text) return '';

    let value = JSON.parse(String(text).replace(/^\uFEFF/, ''));
    for (const part of String(argv[1]).split('.')) {
      if (value === null || typeof value !== 'object') return '';
      value = value[part];
    }
    if (value === undefined || value === null) return '';
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  } catch (error) {
    return '';
  }
}
JXA
}

asset_url_from_release_json() {
    local file="$1"
    local asset_name="$2"

    osascript -l JavaScript - "$file" "$asset_name" <<'JXA'
ObjC.import('Foundation');

function run(argv) {
  try {
    const text = ObjC.unwrap(
      $.NSString.stringWithContentsOfFileEncodingError(argv[0], $.NSUTF8StringEncoding, null),
    );
    if (!text) return '';

    const release = JSON.parse(String(text).replace(/^\uFEFF/, ''));
    const asset = (release.assets || []).find(item => item.name === argv[1]);
    // 비공개 저장소에서는 browser_download_url(웹 링크)이 curl 인증 요청에 404를
    // 돌려주므로, Accept: application/octet-stream 으로 받을 수 있는 API URL을 쓴다.
    if (!asset) return '';
    return asset.url || asset.browser_download_url || '';
  } catch (error) {
    return '';
  }
}
JXA
}

# Chrome 계열 Preferences에서 location=4(압축해제) 확장을 TSV로 뽑는다.
scan_preferences() {
    local prefs="$1"
    local browser="$2"
    local profile="$3"

    osascript -l JavaScript - "$prefs" "$browser" "$profile" <<'JXA'
ObjC.import('Foundation');

function run(argv) {
  try {
    const text = ObjC.unwrap(
      $.NSString.stringWithContentsOfFileEncodingError(argv[0], $.NSUTF8StringEncoding, null),
    );
    if (!text) return '';

    const preferences = JSON.parse(String(text).replace(/^\uFEFF/, ''));
    const settings = preferences && preferences.extensions && preferences.extensions.settings;
    if (!settings) return '';

    const rows = [];
    for (const id of Object.keys(settings)) {
      const setting = settings[id];
      if (!setting || Number(setting.location) !== 4) continue;

      const path = typeof setting.path === 'string' ? setting.path.trim() : '';
      if (!path) continue;

      const manifest = setting.manifest || {};
      rows.push(
        [argv[1], argv[2], id, String(manifest.name || ''), String(manifest.version || ''), path]
          .map(value => String(value).replace(/[\t\r\n]/g, ' '))
          .join('\t'),
      );
    }
    return rows.join('\n');
  } catch (error) {
    return '';
  }
}
JXA
}

scan_installations() {
    local output="$1"
    local roots=(
        "Chrome|$HOME/Library/Application Support/Google/Chrome"
        "Chrome Beta|$HOME/Library/Application Support/Google/Chrome Beta"
        "Chrome Canary|$HOME/Library/Application Support/Google/Chrome Canary"
        "Edge|$HOME/Library/Application Support/Microsoft Edge"
        "Edge Beta|$HOME/Library/Application Support/Microsoft Edge Beta"
        "Whale|$HOME/Library/Application Support/Naver/Naver Whale"
    )
    local entry browser root prefs profile

    : > "$output"

    for entry in "${roots[@]}"; do
        browser="${entry%%|*}"
        root="${entry#*|}"
        [ -d "$root" ] || continue

        for prefs in "$root"/*/Preferences "$root"/*/"Secure Preferences"; do
            [ -f "$prefs" ] || continue
            profile="$(basename "$(dirname "$prefs")")"
            scan_preferences "$prefs" "$browser" "$profile" >> "$output" || true
        done
    done

    # Preferences와 Secure Preferences에 같은 경로가 있을 수 있으므로 경로 기준으로 합친다.
    awk -F '\t' 'NF >= 6 && !seen[tolower($6)]++' "$output" > "$output.unique"
    mv "$output.unique" "$output"
}

resolve_dir() {
    local value="${1/#\~/$HOME}"
    (cd "$value" 2>/dev/null && pwd -P)
}

resolve_file() {
    local value="${1/#\~/$HOME}"
    [ -f "$value" ] || return 1
    (cd "$(dirname "$value")" && printf '%s/%s\n' "$(pwd -P)" "$(basename "$value")")
}

select_targets() {
    local source="$1"
    local exact=()
    local named=()
    local fallback=()
    local browser profile id name version path

    while IFS=$'\t' read -r browser profile id name version path; do
        [ -n "$path" ] || continue
        [ -d "$path" ] || continue
        [ -f "$path/manifest.json" ] || continue

        case "$name" in
            "치즈 플러스 (Cheese Plus)")
                exact+=("$path")
                ;;
            *"치즈 플러스"*|*"Cheese Plus"*)
                named+=("$path")
                ;;
            *)
                case "$path" in
                    *chzzk-plus*|*cheese-plus*) fallback+=("$path") ;;
                esac
                ;;
        esac
    done < "$source"

    local candidates=()
    if [ ${#exact[@]} -gt 0 ]; then
        candidates=("${exact[@]}")
    elif [ ${#named[@]} -gt 0 ]; then
        candidates=("${named[@]}")
    elif [ ${#fallback[@]} -gt 0 ]; then
        candidates=("${fallback[@]}")
    fi

    if [ ${#candidates[@]} -eq 0 ]; then
        log_warn '브라우저 설정 파일 접근 권한(macOS 개인정보 보호) 등으로 인해 자동 경로 탐색이 제한되었습니다.'
        log_step '일반 설치 폴더에서 치즈 플러스 검색 중...'

        local caller_dir
        caller_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
        local probe_dirs=(
            "$caller_dir/../chzzk-plus-extension"
            "$caller_dir/chzzk-plus-extension"
            "$HOME/Downloads/chzzk-plus-extension"
            "$HOME/Documents/chzzk-plus-extension"
            "$HOME/CheesePlus/dist"
            "$HOME/CheesePlus"
        )
        local probe
        for probe in "${probe_dirs[@]}"; do
            [ -d "$probe" ] || continue
            [ -f "$probe/manifest.json" ] || continue
            local probe_name
            probe_name="$(json_get "$probe/manifest.json" name)"
            case "$probe_name" in
                *"치즈 플러스"*|*"Cheese Plus"*)
                    local real_probe
                    real_probe="$(cd "$probe" 2>/dev/null && pwd -P)"
                    if [ -n "$real_probe" ]; then
                        local already_in=0
                        local c
                        for c in "${candidates[@]}"; do
                            [ "$c" = "$real_probe" ] && already_in=1 && break
                        done
                        [ "$already_in" -eq 0 ] && candidates+=("$real_probe")
                    fi
                    ;;
            esac
        done
    fi

    if [ ${#candidates[@]} -eq 0 ]; then
        if [ -t 0 ]; then
            printf '\n치즈 플러스 확장 폴더를 자동으로 찾지 못했습니다.\n' >&2
            printf 'chrome://extensions 에 로드한 폴더 경로를 입력하세요: ' >&2
            local manual_path=''
            read -r manual_path || manual_path=''
            if [ -n "$manual_path" ]; then
                manual_path="${manual_path/#\~/$HOME}"
                if [ -d "$manual_path" ] && [ -f "$manual_path/manifest.json" ]; then
                    candidates+=("$(cd "$manual_path" && pwd -P)")
                fi
            fi
        fi
    fi

    if [ ${#candidates[@]} -eq 0 ]; then
        die "설치된 치즈 플러스를 찾지 못했습니다. chrome://extensions에 로드한 폴더를 --extension-path로 지정하세요."
    fi

    if [ "$ALL_PROFILES" -eq 1 ] || [ ${#candidates[@]} -eq 1 ]; then
        printf '%s\n' "${candidates[@]}"
        return 0
    fi

    printf '여러 프로필에서 치즈 플러스를 찾았습니다.\n' >&2
    local index=1
    for path in "${candidates[@]}"; do
        printf '  [%d] %s\n' "$index" "$path" >&2
        index=$((index + 1))
    done

    local answer=''
    if [ -t 0 ]; then
        printf '업데이트할 번호를 입력하세요 (기본 1, 전체는 A): ' >&2
        read -r answer || answer=''
    else
        answer='1'
    fi

    if [ -z "$answer" ]; then
        answer='1'
    fi
    if [ "$answer" = 'a' ] || [ "$answer" = 'A' ]; then
        printf '%s\n' "${candidates[@]}"
        return 0
    fi
    case "$answer" in
        ''|*[!0-9]*)
            die "잘못된 선택입니다: $answer"
            ;;
    esac
    if [ "$answer" -lt 1 ] || [ "$answer" -gt ${#candidates[@]} ]; then
        die "잘못된 선택입니다: $answer"
    fi
    printf '%s\n' "${candidates[$((answer - 1))]}"
}

download_release_archive() {
    local destination="$1"
    local asset_path="$destination/$ASSET_NAME"
    mkdir -p "$destination"

    if command -v gh >/dev/null 2>&1; then
        log_step 'GitHub CLI로 최신 릴리스 다운로드'
        if gh release download -R "$REPO" -p "$ASSET_NAME" -D "$destination" --clobber >/dev/null 2>&1 \
            && [ -f "$asset_path" ]; then
            printf '%s\n' "$asset_path"
            return 0
        fi
        log_warn 'gh 다운로드에 실패해 GitHub API로 재시도합니다.'
    fi

    local auth_token="${TOKEN:-${GH_TOKEN:-${GITHUB_TOKEN:-}}}"
    if [ -z "$auth_token" ]; then
        die "GitHub 인증이 필요합니다. 'gh auth login'을 실행하거나 GH_TOKEN 환경 변수를 설정하세요."
    fi

    local release_json="$destination/release.json"
    log_step 'GitHub API로 최신 릴리스 조회'
    if ! curl -fsSL \
        -H "Authorization: Bearer $auth_token" \
        -H 'Accept: application/vnd.github+json' \
        -H 'User-Agent: cheese-plus-updater' \
        -o "$release_json" \
        "https://api.github.com/repos/$REPO/releases/latest"; then
        die '최신 릴리스 조회에 실패했습니다.'
    fi

    local download_url
    download_url="$(asset_url_from_release_json "$release_json" "$ASSET_NAME")"
    [ -n "$download_url" ] || die "릴리스에서 ${ASSET_NAME}을 찾지 못했습니다."

    log_step '릴리스 zip 다운로드'
    if ! curl -fsSL \
        -H "Authorization: Bearer $auth_token" \
        -H 'Accept: application/octet-stream' \
        -H 'User-Agent: cheese-plus-updater' \
        -o "$asset_path" \
        "$download_url"; then
        die 'zip 다운로드에 실패했습니다.'
    fi

    [ -f "$asset_path" ] || die 'zip 다운로드 결과가 없습니다.'
    printf '%s\n' "$asset_path"
}

extract_release_archive() {
    local archive="$1"
    local destination="$2"

    rm -rf "$destination"
    mkdir -p "$destination"
    if ! unzip -q "$archive" -d "$destination"; then
        die "zip 압축 해제에 실패했습니다: $archive"
    fi

    if [ -f "$destination/manifest.json" ]; then
        printf '%s\n' "$destination"
        return 0
    fi

    local directories=()
    local entry
    for entry in "$destination"/*; do
        [ -d "$entry" ] || continue
        [ "$(basename "$entry")" = '__MACOSX' ] && continue
        directories+=("$entry")
    done

    if [ ${#directories[@]} -eq 1 ] && [ -f "${directories[0]}/manifest.json" ]; then
        printf '%s\n' "${directories[0]}"
        return 0
    fi

    die 'zip 안에 manifest.json이 없습니다.'
}

assert_extension_target() {
    local target="$1"
    local manifest="$target/manifest.json"
    local name

    [ -d "$target" ] || die "확장 폴더를 찾을 수 없습니다: $target"
    [ -f "$manifest" ] || die "manifest.json이 없습니다: $target"

    name="$(json_get "$manifest" name)"
    case "$name" in
        *"치즈 플러스"*|*"Cheese Plus"*) ;;
        *) die "치즈 플러스 확장 폴더가 아닙니다: $target (name=$name)" ;;
    esac

    if [ -d "$target/.git" ] || [ -d "$target/src" ]; then
        die "소스 저장소 폴더로 보입니다. chrome://extensions에 로드한 dist 폴더를 --extension-path로 지정하세요: $target"
    fi
}

assert_updater_outside_target() {
    local target="$1"
    local script_dir
    local target_real

    script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
    target_real="$(cd "$target" && pwd -P)"

    case "$script_dir/" in
        "$target_real/"*)
            die "업데이터 스크립트가 확장 폴더 안에 있습니다. update-extension.sh/.command를 다른 폴더로 옮긴 뒤 실행하세요: $script_dir"
            ;;
    esac
}

restore_backup() {
    local backup="$1"
    local target="$2"

    [ -d "$backup" ] || return 1
    log_warn '업데이트 실패. 백업에서 복원합니다...'
    if rsync -a --delete "$backup/" "$target/"; then
        log_warn '복원 완료.'
    else
        log_warn "복원도 실패했습니다. 백업을 직접 복사하세요: $backup"
    fi
}

install_release() {
    local staging="$1"
    local target="$2"
    local backup_directory="$3"
    local skip_backup="$4"
    local expected_build_id="$5"
    local expected_version="$6"
    local backup_path=''

    if [ "$skip_backup" -eq 0 ]; then
        local stamp
        local suffix
        stamp="$(date +%Y%m%d-%H%M%S)"
        suffix="$(printf '%06d' "$RANDOM")"
        backup_path="$backup_directory/$stamp-$suffix"

        mkdir -p "$backup_path" || die "백업 폴더를 만들지 못했습니다: $backup_path"
        log_step "기존 빌드 백업: $backup_path"
        if ! rsync -a "$target/" "$backup_path/"; then
            die '백업 실패'
        fi
    fi

    log_step "새 빌드 파일 복사: $target"
    if ! rsync -a --delete "$staging/" "$target/"; then
        restore_backup "$backup_path" "$target" || true
        die '파일 복사 실패'
    fi

    local installed_build_id
    local installed_manifest_version
    installed_build_id="$(json_get "$target/build-info.json" buildId)"
    installed_manifest_version="$(json_get "$target/manifest.json" version)"

    if [ "$installed_build_id" != "$expected_build_id" ] || [ "$installed_manifest_version" != "$expected_version" ]; then
        restore_backup "$backup_path" "$target" || true
        die "설치 검증에 실패했습니다. (buildId=$installed_build_id, version=$installed_manifest_version)"
    fi

    log_ok "설치 검증 완료: v$expected_version / $expected_build_id"
}

cleanup_old_backups() {
    local root="$1"
    local keep=5
    local count=0
    local entry

    [ -d "$root" ] || return 0
    for entry in "$root"/*; do
        [ -d "$entry" ] || continue
        count=$((count + 1))
    done
    [ "$count" -gt "$keep" ] || return 0

    local index=0
    while IFS= read -r entry; do
        [ -n "$entry" ] || continue
        index=$((index + 1))
        [ "$index" -le "$keep" ] && continue
        rm -rf "$entry"
    done < <(ls -1dt "$root"/* 2>/dev/null)
}

parse_args() {
    while [ $# -gt 0 ]; do
        case "$1" in
            --extension-path)
                [ $# -ge 2 ] || die '--extension-path 값이 필요합니다.'
                EXTENSION_PATH="$2"
                shift 2
                ;;
            --extension-path=*)
                EXTENSION_PATH="${1#*=}"
                shift
                ;;
            --archive-path)
                [ $# -ge 2 ] || die '--archive-path 값이 필요합니다.'
                ARCHIVE_PATH="$2"
                shift 2
                ;;
            --archive-path=*)
                ARCHIVE_PATH="${1#*=}"
                shift
                ;;
            --token)
                [ $# -ge 2 ] || die '--token 값이 필요합니다.'
                TOKEN="$2"
                shift 2
                ;;
            --token=*)
                TOKEN="${1#*=}"
                shift
                ;;
            --all-profiles)
                ALL_PROFILES=1
                shift
                ;;
            --no-backup)
                NO_BACKUP=1
                shift
                ;;
            --force)
                FORCE=1
                shift
                ;;
            -h|--help)
                usage
                exit 0
                ;;
            *)
                die "알 수 없는 옵션입니다: $1 (도움말: --help)"
                ;;
        esac
    done
}

main() {
    parse_args "$@"

    require_command osascript
    require_command curl
    require_command unzip
    require_command rsync

    TEMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/cheese-plus-update.XXXXXX")" || die '임시 폴더를 만들지 못했습니다.'

    printf '\n치즈 플러스 macOS 자동 업데이터\n\n'

    local archive
    if [ -z "$ARCHIVE_PATH" ]; then
        archive="$(download_release_archive "$TEMP_ROOT/download")" || exit 1
    else
        archive="$(resolve_file "$ARCHIVE_PATH")" || die "지정한 zip 파일이 없습니다: $ARCHIVE_PATH"
    fi

    local staging
    staging="$(extract_release_archive "$archive" "$TEMP_ROOT/staging")" || exit 1

    local release_manifest_name
    local release_version
    local release_build_version
    local release_build_id
    release_manifest_name="$(json_get "$staging/manifest.json" name)"
    release_version="$(json_get "$staging/manifest.json" version)"
    release_build_version="$(json_get "$staging/build-info.json" version)"
    release_build_id="$(json_get "$staging/build-info.json" buildId)"

    case "$release_manifest_name" in
        *"치즈 플러스"*|*"Cheese Plus"*) ;;
        *) die "릴리스 manifest 이름이 다릅니다: $release_manifest_name" ;;
    esac
    [ -f "$staging/build-info.json" ] || die '릴리스에 build-info.json이 없습니다. 2.1.0 이상 릴리스인지 확인하세요.'
    [ -n "$release_build_id" ] || die '릴리스 build-info.json에 buildId가 없습니다.'
    [ "$release_version" = "$release_build_version" ] \
        || die "릴리스 버전이 맞지 않습니다: manifest=$release_version, build-info=$release_build_version"

    log_ok "릴리스 확인: v$release_version / $release_build_id"

    local targets=()
    local target
    if [ -n "$EXTENSION_PATH" ]; then
        local explicit_target
        explicit_target="$(resolve_dir "$EXTENSION_PATH")" || die "확장 폴더를 찾을 수 없습니다: $EXTENSION_PATH"
        targets+=("$explicit_target")
    else
        log_step '브라우저 프로필에서 설치된 확장 검색'
        local installations="$TEMP_ROOT/installations.tsv"
        scan_installations "$installations"

        local selected
        selected="$(select_targets "$installations")" || exit 1
        while IFS= read -r target; do
            [ -n "$target" ] && targets+=("$target")
        done <<< "$selected"

        log_ok "${#targets[@]}개 설치 경로를 찾았습니다."
    fi

    [ ${#targets[@]} -gt 0 ] || die '업데이트할 확장 폴더가 없습니다.'

    local updated=0
    local skipped=0
    local first_automatic_update=0
    local current_version
    local current_build_id

    for target in "${targets[@]}"; do
        assert_extension_target "$target"
        assert_updater_outside_target "$target"

        current_version="$(json_get "$target/manifest.json" version)"
        current_build_id=''
        if [ -f "$target/build-info.json" ]; then
            current_build_id="$(json_get "$target/build-info.json" buildId)"
        fi

        if [ "$current_build_id" = "$release_build_id" ] \
            && [ "$current_version" = "$release_version" ] \
            && [ "$FORCE" -eq 0 ]; then
            log_ok "이미 최신 빌드입니다: $target"
            skipped=$((skipped + 1))
            continue
        fi

        if [ -z "$current_build_id" ]; then
            first_automatic_update=1
        fi

        printf '\n'
        log_step "업데이트 대상: $target"
        printf '  현재 v%s\n' "$current_version"

        install_release "$staging" "$target" "$BACKUP_ROOT" "$NO_BACKUP" "$release_build_id" "$release_version"
        updated=$((updated + 1))
    done

    cleanup_old_backups "$BACKUP_ROOT"

    printf '\n  변경 사항: https://github.com/%s/releases/tag/v%s\n' "$REPO" "$release_version"
    if [ "$updated" -eq 0 ]; then
        log_ok '모든 대상이 이미 최신 빌드입니다.'
    else
        log_ok "업데이트 파일 적용 완료 (${updated}개 대상)"
        if [ "$first_automatic_update" -eq 1 ]; then
            log_warn '2.1.0 자동 업데이트의 첫 적용입니다.'
            printf '  chrome://extensions에서 치즈 플러스 카드의 새로고침(↻)을 한 번 눌러 주세요.\n'
            printf '  그다음 치지직 탭을 새로고침(Cmd+Shift+R)하세요.\n'
        else
            printf '  실행 중인 확장이 1분 이내에 새 빌드를 감지해 스스로 다시 로드합니다.\n'
            printf '  확장 아이콘에 ↑ 배지가 뜨면 치지직 탭을 새로고침(Cmd+Shift+R)하세요.\n'
            printf '  배지가 1분 넘게 뜨지 않으면 chrome://extensions에서 새로고침(↻)을 눌러 주세요.\n'
        fi
        if [ "$NO_BACKUP" -eq 0 ]; then
            printf '\n  백업 위치: %s\n' "$BACKUP_ROOT"
        else
            printf '\n  백업 없이 적용했습니다 (--no-backup).\n'
        fi
    fi
}

main "$@"
