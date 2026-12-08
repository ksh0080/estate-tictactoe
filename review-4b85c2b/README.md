# PR #35 독립 재검토 근거

검토 head `4b85c2bb0219a65b9be21e5aa26a13149ecc3b7c`. 이전 head `e9ed3a10e61d030f29d9be115d5f1c341546d793`.

게임 준비 페이지에 “플레이어 한 명이 AI 라이벌과 번갈아 진행합니다.”를 추가했다. 승인된 표지 소개 문구는 유지했다. 기존 브라우저 테스트가 일반·개발자 × 세로·가로·PC에서 목차를 통해 이 문장이 표시되는지 검증한다. 공개 배포와 실기기는 미검증이다.

| 모드 | 390×844 | 844×390 | 1366×768 |
| --- | --- | --- | --- |
| 일반 | [빠른 시작](views/normal-portrait.png) · [게임 준비](views/normal-portrait-turns.png) | [빠른 시작](views/normal-landscape.png) · [게임 준비](views/normal-landscape-turns.png) | [빠른 시작](views/normal-desktop.png) · [게임 준비](views/normal-desktop-turns.png) |
| 개발자 | [빠른 시작](views/developer-portrait.png) · [게임 준비](views/developer-portrait-turns.png) | [빠른 시작](views/developer-landscape.png) · [게임 준비](views/developer-landscape-turns.png) | [빠른 시작](views/developer-desktop.png) · [게임 준비](views/developer-desktop-turns.png) |

[파일별 SHA-256](SHA256SUMS)

| 원시 로그 | 명령 | 시작 KST | 종료 KST | 종료 코드 |
| --- | --- | --- | --- | --- |
| [capture-turns](capture-turns.log) | `python /workspace/shared/rb-insert-01/4b85c2bb0219a65b9be21e5aa26a13149ecc3b7c/capture-turns.py` | 2026-12-08T16:10:08+09:00 | 2026-12-08T16:10:26+09:00 | 0 |
| [developer_mode](developer_mode.log) | `python tests/developer_mode_browser.py` | 2026-12-08T16:09:48+09:00 | 2026-12-08T16:10:47+09:00 | 0 |
| [fix03](fix03.log) | `python tests/fix03_browser.py` | 2026-12-08T16:09:48+09:00 | 2026-12-08T16:10:12+09:00 | 0 |
| [gp23](gp23.log) | `python tests/gp23_browser.py` | 2026-12-08T16:09:48+09:00 | 2026-12-08T16:10:14+09:00 | 0 |
| [gp8](gp8.log) | `python tests/gp8_browser.py` | 2026-12-08T16:09:48+09:00 | 2026-12-08T16:10:15+09:00 | 0 |
| [graphics-parity](graphics-parity.log) | `node /workspace/shared/rb-insert-01/4b85c2bb0219a65b9be21e5aa26a13149ecc3b7c/graphics-parity.cjs` | 2026-12-08T16:10:05+09:00 | 2026-12-08T16:10:05+09:00 | 0 |
| [mvp](mvp.log) | `node tests/mvp.cjs` | 2026-12-08T16:09:47+09:00 | 2026-12-08T16:09:48+09:00 | 0 |
| [reader-storage](reader-storage.log) | `python /workspace/shared/rb-insert-01/4b85c2bb0219a65b9be21e5aa26a13149ecc3b7c/reader-storage.py` | 2026-12-08T16:10:05+09:00 | 2026-12-08T16:10:08+09:00 | 0 |
| [rulebook](rulebook.log) | `python tests/rulebook_browser.py` | 2026-12-08T16:09:48+09:00 | 2026-12-08T16:10:17+09:00 | 0 |
| [syntax](syntax.log) | `bash -c for\ src\ in\ assets/game.js\ assets/game-graphics.js\ assets/property-presentation.js\ assets/rulebook.js\;\ do\ node\ --check\ \"\$src\"\ \|\|\ exit\ 1\;\ done` | 2026-12-08T16:10:04+09:00 | 2026-12-08T16:10:05+09:00 | 0 |
| [tutorial](tutorial.log) | `python tests/tutorial_browser.py` | 2026-12-08T16:09:48+09:00 | 2026-12-08T16:10:48+09:00 | 0 |
| [whitespace](whitespace.log) | `git diff HEAD\^ HEAD --check` | 2026-12-08T16:09:47+09:00 | 2026-12-08T16:09:47+09:00 | 0 |
