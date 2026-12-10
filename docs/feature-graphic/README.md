# 스토어 대표 이미지 (feature graphic, 1024×500) — 2026-12-10

- `sumgyeol-feature-ko.png` — 한국어 등록정보용 ("숨결 / 호흡 훈련 트레이너")
- `sumgyeol-feature-en.png` — 영어(기본) 등록정보용 ("Sumgyeol / Breathing Trainer")

## 만든 방법
1. 배경(`bg-A.png`, 흰 바탕에 공 4개): Codex 이미지 생성. 부탁 글은 `prompt_A.txt`.
   명령: `codex exec --skip-git-repo-check --sandbox workspace-write -C <영문 폴더> - < prompt_A.txt`
   (작업 폴더 저장은 실패하고 `~/.codex/generated_images/` 에 원본이 생겼다 → 복사해서 씀.)
2. 글자와 앱 아이콘(`icons/icon-512.png`)은 `ko.html`·`en.html` 로 얹고
   `node ~/.claude/tools/shot.mjs ko.html out.png --width=1024 --height=500` 로 캡처.

배경과 아이콘이 AI 생성이므로 Play 콘솔에서 "AI로 생성 또는 수정"으로 선언했다.
