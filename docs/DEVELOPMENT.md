# 개발 환경

## 실행

저장소 루트에서 Python 3의 정적 서버를 실행한다. 설치할 프로젝트 패키지, 빌드 단계, 환경 변수는 없다.

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

브라우저의 로컬 서버에서 `/`는 시작 화면이며 `/game/`과 `/dev/`는 각각 공개 게임과 개발 검토본을 실행한다. 두 게임 진입점은 `assets/style.css`와 `assets/game.js`를 공유한다. 직접 접속 또는 새로고침 시 새 게임을 시작한다. `/versions/`에는 독립 실행 보존본, `/design/`에는 독립 디자인 등록 경로, `/tutorial/`에는 미구현 안내가 있다.

## 프로젝트 하위 경로 확인

GitHub Pages와 같은 하위 경로를 확인하려면 저장소 루트에서 별도의 정적 서버를 실행한다. 이 서버는 3001번 포트를 사용한다.

```sh
pages_root="$(mktemp -d)"
ln -s "$(pwd -P)" "$pages_root/estate-tictactoe"
python3 -m http.server 3001 --bind 127.0.0.1 --directory "$pages_root"
```

`/estate-tictactoe/` 아래에서 `game/`, `dev/`, `versions/`, `versions/v0.4/`, `design/`, `design/gp-4/`, `design/gp-5/`, `design/ms-4/`, `guide/`, `settings/`, `tutorial/`, `docs/`을 확인한다.

## 회귀 검증

- 공개 게임과 개발본의 공통 리소스 및 HTML 진입점을 확인하고, 보존 v0.4는 원래 기준 커밋의 HTML과 비교한다.
- 모바일 세로 뷰포트에서 시작, 3×3 보드, 턴 시작 보고서, 자유 행동, 토지 매입, 다음 자기 턴의 건설을 확인한다.
- 회계 장부, 투자, 현황표가 열리는지 확인하고 브라우저 JavaScript 오류 및 가로 넘침을 확인한다.
- 모든 메뉴 링크, 시작 확인창, 직접 진입, 새로고침 및 브라우저 뒤로·앞으로 가기를 프로젝트 하위 경로에서 확인한다.

## GitHub Pages

공개 프로젝트 경로는 `/estate-tictactoe/`다. 배포 전 GitHub의 **Settings → Pages**에서 기존 배포 소스와 대상 경로를 확인한다. 변경은 개발 브랜치에서 검토하고 사용자 승인 후 기존 설정에 따라 반영한다. 배포 후 공개 루트와 하위 경로를 다시 확인한다.


## DEV-04.1-B 참조 순서
최신 사용자 확정/Notion 변경 기록 → [공식 조회 본문](sources/GAME_RULES.md) → 개발용 요약 → 승인 재현 HTML → 기존 구현. [기술 명세](sources/TECHNICAL.md), [턴 변경](sources/TURN_CHANGE.md), [행동 변경](sources/ACTION_CHANGE.md). Codex는 저장소 자료만으로 참조 가능하되 누락·충돌은 질문한다. 예시 경제값을 공식화하지 않는다. B는 docs/design만, C는 턴/초기화, D/E/F는 통합.

## 개발 및 공개 반영 방향

게임의 기능적 완성을 우선하며, 이미 확정된 디자인을 각 관련 기능에 적용한다. 신규 디자인 확립은 보류하고 개발자 모드는 후속 KEEP으로 둔다. 향후 단계마다 검증된 구현을 공개 게임 경로에 반영하고 해당 구현 단계와 테스트 범위를 변경 이력에 기록한다.

v0.4.1 DEV-04.1-D~G는 GP-4, GP-5, MS-4를 통합한다. 각 문서의 스크롤·인덱스와 MS-4 대상 선택을 회귀 검증하고 로컬 프로젝트 하위 경로에서 공개 루트와 개발본이 같은 구현인지 확인한다. [통합 및 검증 기록](DEV-04.1-D-G.md)

## DEV-04.3 라이벌 AI

공개 게임과 개발본은 공통 `assets/balanced-ai.js`와 `assets/game.js`를 사용한다. 종료를 확정하면 입력이 잠기고 라이벌이 행동한 뒤 플레이어 보고서로 넘어간다. 회귀 시 실제 매입·건설 비용과 장부, 타이머, 입력 차단과 페이지 복귀를 확인한다. [판단 기록 및 검증](DEV-04.3.md)

## 현재 게임 버전 관리

`assets/economy.js`의 `DefaultConfig.version`(실행 시 `Config.version`)을 시작 화면, 공개 게임, 개발 검토본, 개발자 모드 및 JSON 내보내기에서 공유한다. 현재 값은 `0.6.2`다. 개발자 설정의 저장 키와 `schemaVersion`, 승인 디자인 버전 및 작업 코드는 독립적으로 관리한다.

## v0.6 규칙 및 검증

`assets/economy.js`는 MVP 조정값, `assets/game-rules.js`는 공통 실행과 종료 판정, `assets/balanced-ai.js`는 AI 판단, `assets/game.js`는 게임 UI 및 전환을 담당한다. Node.js에서 `node tests/mvp.cjs`로 규칙 테스트와 결정적 AI 대 AI 시뮬레이션을 실행한다. [검증 범위](DEV-06.md)

## 개발자 모드 테스트

`/settings/`에서 **개발자 모드 실행**을 선택한다. 테스트 코드와 경로, 스냅샷 동작은 [DEV-DM-01](DEV-DM-01.md)에 있다. `/dev/`는 개발 검토용이며 일반 기본값으로 실행한다.

```sh
ESTATE_BASE_URL=http://127.0.0.1:3001/estate-tictactoe/ python tests/developer_mode_browser.py
node tests/mvp.cjs
```


### VIEW-07 화면 유형 검증

`/developer/view/`에서 화면 유형을 고른다. [공통 모듈과 레이아웃](VIEW-07.md).

```sh
ESTATE_BASE_URL=http://127.0.0.1:3001/estate-tictactoe/ python tests/view07_browser.py
```

### VIEW-08 모바일 가로형 검증

[가로형 구현 및 스크롤 규격](VIEW-08.md)

```sh
ESTATE_BASE_URL=http://127.0.0.1:3001/estate-tictactoe/ python tests/view08_browser.py
```

### VIEW-09 PC형 검증

[PC형 및 시스템 도킹 규격](VIEW-09.md)

```sh
ESTATE_BASE_URL=http://127.0.0.1:3001/estate-tictactoe/ python tests/view09_browser.py
```
