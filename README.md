# RB-INSERT-01-R1 검증 자료

- 검증 head `e9ed3a10e61d030f29d9be115d5f1c341546d793`, 기준 main `e4fef5209b463efe9072da86b718a20c28e142a6`
- [단계별 체크포인트](checkpoints.md) · [변경 범위와 공식 명세 대조](https://github.com/ksh0080/estate-tictactoe/blob/e9ed3a10e61d030f29d9be115d5f1c341546d793/docs/RB-INSERT-01.md) · [파일별 SHA-256](SHA256SUMS)
- Chromium 격리 환경을 사용했다. 테스트는 로컬 HTTP 서버에서 실행했으며 실기기·공개 사이트는 미검증이다.
- 일반·개발자 각 조합에서 해당 모드의 진행 중인 테스트 게임 탭과 안내 메뉴 탭을 분리했다. 새로고침 후에도 전체 Game 객체 직렬화와 게임 저장·세션 상태가 동일했다. 별도 스크립트에서 모드별 안내 위치 키의 독립 복원도 확인했다.
- RBD-04 원안과 RBD-10 표지 시안의 최종 대조, RBD-06~08 후보 원문, P2/P3 상세 범위는 후속이다. 기존 UI-IMP 범위는 변경하지 않았다.

| 모드 | 세로 390×844 | 가로 844×390 | PC 1366×768 |
| --- | --- | --- | --- |
| 일반 | [캡처](views/normal-portrait.png) | [캡처](views/normal-landscape.png) | [캡처](views/normal-desktop.png) |
| 개발자 | [캡처](views/developer-portrait.png) | [캡처](views/developer-landscape.png) | [캡처](views/developer-desktop.png) |

## 실행 기록

| 원시 로그 | 명령 | 시작 KST | 종료 KST | 결과 |
| --- | --- | --- | --- | --- |
| [developer_mode](developer_mode.log) | `python tests/developer_mode_browser.py` | 2026-12-08T16:02:33+09:00 | 2026-12-08T16:03:26+09:00 | 0 |
| [fix03](fix03.log) | `python tests/fix03_browser.py` | 2026-12-08T16:02:33+09:00 | 2026-12-08T16:02:55+09:00 | 0 |
| [gp23](gp23.log) | `python tests/gp23_browser.py` | 2026-12-08T16:02:33+09:00 | 2026-12-08T16:02:57+09:00 | 0 |
| [gp8](gp8.log) | `python tests/gp8_browser.py` | 2026-12-08T16:02:33+09:00 | 2026-12-08T16:02:57+09:00 | 0 |
| [graphics-parity](graphics-parity.log) | `node /workspace/shared/rb-insert-01/final/graphics-parity.cjs` | 2026-12-08T16:03:00+09:00 | 2026-12-08T16:03:00+09:00 | 0 |
| [mvp](mvp.log) | `node tests/mvp.cjs` | 2026-12-08T16:02:32+09:00 | 2026-12-08T16:02:33+09:00 | 0 |
| [reader-storage](reader-storage.log) | `python /workspace/shared/rb-insert-01/final/reader-storage.py` | 2026-12-08T16:03:31+09:00 | 2026-12-08T16:03:32+09:00 | 0 |
| [rulebook](rulebook.log) | `python tests/rulebook_browser.py` | 2026-12-08T16:02:33+09:00 | 2026-12-08T16:02:58+09:00 | 0 |
| [syntax](syntax.log) | `bash -c for\ src\ in\ assets/game.js\ assets/game-graphics.js\ assets/property-presentation.js\ assets/rulebook.js\;\ do\ node\ --check\ \"\$src\"\ \|\|\ exit\ 1\;\ done\;\ git\ diff\ HEAD\^\ HEAD\ --check\ \&\&\ git\ diff\ --check` | 2026-12-08T16:02:32+09:00 | 2026-12-08T16:02:32+09:00 | 0 |
| [tutorial](tutorial.log) | `python tests/tutorial_browser.py` | 2026-12-08T16:02:33+09:00 | 2026-12-08T16:03:28+09:00 | 0 |
