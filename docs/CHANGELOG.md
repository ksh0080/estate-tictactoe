# 변경 이력

v0.6.0~v0.6.2는 기존 v0.6 구현 이력을 정리한 사후 분류다. 과거 배포에서 사용한 버전 표기는 당시 기록을 따른다.

## v0.6.2 · Developer Mode Update

초기 시드머니를 700 G로 변경했다. 새 게임의 양측에 적용하며 별도 초기 투자금 300 G는 유지한다.

DM-IMP에서 설정 진입, 개발자 전용 밸런스 저장, 일반 모드와 설정 분리, 테스트 실행별 스냅샷 및 JSON 내보내기를 구현했다. VER-01에서 현재 표시와 신규 내보내기의 버전을 갱신했다. [DM-IMP 구현 및 검증](DEV-DM-01.md) · [병합 #13](https://github.com/ksh0080/estate-tictactoe/pull/13)

DM-UI-01에서 개발자 모드 시작 메뉴를 네 행으로 배치하고 안내와 설정을 모드 전용 경로로 분리했다. [구현 기록](DEV-DM-01.md#dm-ui-01--시작-메뉴와-전용-경로)

VIEW-07에서 개발자 모드 화면 유형 선택과 모바일 세로형 레이아웃 기반을 추가했다. [구현 기록](VIEW-07.md)

VIEW-08에서 개발자 모드의 모바일 가로형 ML-1 배치와 LS-2 우측 시스템 패널을 적용했다. [구현 기록](VIEW-08.md)

VIEW-09에서 개발자 모드의 PC-1 및 PS-3a 도킹을 적용했다. [PC형 구현 기록](VIEW-09.md)

VIEW-04-R1을 일반 게임과 개발자 세로형에 적용했다. 미선택 증서는 공간을 차지하지 않는다. [공통 세로형 구현](VIEW-04-R1.md)

TUT-IMP-01~03에서 개발자 모드 안내 메뉴, 기본 학습 저장, CH01 일곱 단계를 구현했다. [튜토리얼 구현 기록](TUT-IMP-01-03.md)

## v0.6.1 · Gameplay UI Update

UX-12~15. 플레이어 아래의 증서 영역을 인라인으로 묶고 행동 불가 사유와 자본 부족액을 표시했다. 구입·관리보다 작은 턴 진행 버튼과, GP-4·GP-5 구성을 활용한 턴 시작 보고서를 적용했다. 지급 내역은 턴 시작 스냅샷에 연결하며 열람 시 경제 상태를 변경하지 않는다.

DEV-06-UI에서 게임판 왼쪽 위 빠른 실행에 인라인 확인을 추가하고 구입·관리와 턴 진행 버튼 크기를 조정했다. [화면 측정 및 검증](DEV-06-UI.md) · [병합 #11](https://github.com/ksh0080/estate-tictactoe/pull/11) · [병합 #12](https://github.com/ksh0080/estate-tictactoe/pull/12)

## v0.6.0 · MVP

DEV-05~06에서 기본 게임 규칙과 경제, 유지보수, 용도 전환과 리모델링, 특수 건물 영향력, 투자, 부동산 거래, 균형형 AI 및 승패를 통합했다. [경제 및 관리](DEV-05.md) · [거래·검증](DEV-06.md) · [당시 v0.6 공개 커밋](https://github.com/ksh0080/estate-tictactoe/commit/a6886c3625967cb03b225e1d43c71ebe124915d2)

## v0.4.3 · DEV-04.3

균형형 라이벌 AI-B01이 공통 게임 규칙으로 매입·건설 또는 생략을 선택하고 자동으로 턴을 넘긴다. [판단과 검증](DEV-04.3.md)

## v0.4.2 · DEV-04.2

시작 확인과 독립 페이지, IV-2 기반 투자 보고서, 하단 시스템 전환, 부동산에 따른 메뉴 선택, 명시적인 턴 종료 검토를 반영했다. [구현과 검증](DEV-04.2.md)

## v0.4.1 · DEV-04.1-D~G

GP-4 v0.2.1, GP-5 v0.2.1, MS-4 v0.2 승인 디자인을 실제 게임 상태에 통합했다. 검증된 개발본을 공개 루트에 반영한다. [디자인 및 검증 기록](DEV-04.1-D-G.md)

## v0.4.1 · DEV-04.1-C 공개 검토본

PR #2의 자료 이전은 `be91e84`, PR #3의 자유 행동형 턴은 `4fe2016`으로 스쿼시 병합했다. `Publish DEV-04.1-C to public game` 커밋에서 검증한 `dev/index.html`과 동일한 바이트를 공개 루트에 반영했다. 이 공개본은 DEV-04.1-C 중간 구현이며 D~G는 후속 단계다. [구현 및 검증 기록](DEV-04.1-C.md)

## DEV-04.1-B · 자료 이전
기준 ed9cb3d04206b036191c9c35b7817dd6443f3d1e. 승인 재현 HTML 3종과 MD 7종, 공식 조회 본문 및 개발용 요약 등록. 독립 기본 테스트 기존 기록 38/38. 실제 게임 코드·Pages 설정 변경 없음. DEV-04.1-C에 최신 턴 및 새 게임 초기화 인계.

## v0.4.1 · DEV-04.1-A

개발 검토 경로, 보존 버전 목록, 디자인 원본 등록 경로, 튜토리얼 예약 경로와 개발 문서를 추가했다. 개발 검토본의 초기 소스는 GitHub의 v0.4다.

## 보존본 출처

각 파일은 GitHub의 해당 커밋에 있는 루트 `index.html`을 바이트 그대로 보존한다. v0.1은 해당 버전의 디자인 및 조작성 개선 커밋이며 v0.2는 첫 검토용 구현본이다.

| 버전 | 출처 커밋 |
| --- | --- |
| [v0.4](../versions/v0.4/index.html) | [eda1ba9](https://github.com/ksh0080/estate-tictactoe/blob/eda1ba92b18bc0e1b29a58d24a575f924cf8ffb7/index.html) |
| [v0.3](../versions/v0.3/index.html) | [4814386](https://github.com/ksh0080/estate-tictactoe/blob/481438636d0580821c72edc7f7fd549c0dd2559b/index.html) |
| [v0.2](../versions/v0.2/index.html) | [c5af2b8](https://github.com/ksh0080/estate-tictactoe/blob/c5af2b86feaf0a294c914efa522dfcb39fef7fdc/index.html) |
| [v0.1](../versions/v0.1/index.html) | [8823f49](https://github.com/ksh0080/estate-tictactoe/blob/8823f499e441e918119115a6859a79cd4b72c614/index.html) |
