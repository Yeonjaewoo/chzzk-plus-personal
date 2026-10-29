#!/bin/bash
#
# macOS Finder에서 더블클릭할 수 있는 업데이터 래퍼.
# 실제 동작은 같은 폴더의 update-extension.sh가 담당한다.

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd -P)"
SCRIPT="$SCRIPT_DIR/update-extension.sh"

if [ ! -f "$SCRIPT" ]; then
    printf '[X] update-extension.sh를 찾지 못했습니다.\n'
    printf '    update-extension.command와 update-extension.sh를 같은 폴더에 두세요.\n'
    printf '\n계속하려면 Enter 키를 누르세요...'
    read -r _
    exit 1
fi

bash "$SCRIPT" "$@"
STATUS=$?

printf '\n'
if [ "$STATUS" -ne 0 ]; then
    printf '[X] 업데이트에 실패했습니다. 위의 메시지를 확인하세요.\n'
else
    printf '[OK] 업데이터가 끝났습니다.\n'
fi

if [ -t 0 ]; then
    printf '\n계속하려면 Enter 키를 누르세요...'
    read -r _
fi

exit "$STATUS"
