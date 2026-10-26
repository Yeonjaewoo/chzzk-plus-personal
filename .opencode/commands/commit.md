---
description: 변경사항을 검토하고 커밋합니다
---

현재 변경사항을 검토하고 커밋해 주세요.

변경 내용:

!`git status --short && git diff --stat`

규칙:
- Conventional Commits 형식으로 커밋 메시지를 작성한다 (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`)
- 관련 없는 변경을 억지로 하나의 커밋에 넣지 않는다
- `.env`, 비밀 키, 인증 정보가 포함되어 있으면 커밋하지 말고 알려준다
- 커밋 후 `git log --oneline -3`으로 결과를 보여준다
