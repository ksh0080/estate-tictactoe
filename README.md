# UI-IMP-03-EVIDENCE-01 / CP32 후속 검증 자료

- PR #34 검토 대상 `4d01018b51520a55890f2462fc519a60d62f0ca8`
- 기준 main `cfafe648bec13f7b41ed1d79ffe58aac2806c0c5`
- [실행 환경 및 출처](provenance.txt) · [파일별 SHA-256](SHA256SUMS)
- `r4/`는 2026-12-08 KST R4 실행 자료의 사본이다. [23개 명령·시각·종료 코드](r4/results.md)
- `rescan/`은 이번 재실행의 원시 출력 및 캡처다. [보조 스크립트](helpers/)
- 화면 캡처는 격리된 Chromium의 게임 테스트 상태다. 물리 기기 및 공개 서비스 배포는 검증 범위 밖이다.

| 항목 | 판정과 증거 |
| --- | --- |
| EVD-01 / ACD-01~10, R01~04 | 단일 확장, 빠른 아이콘·문자, 정상/제한 색과 복구 [재실행](rescan/gp7.log). 문서 복귀 [기존 원시 로그](r4/gp7_document_return.log), 확인·취소·실패·실제 결과 [기존 원시 로그](r4/gp7_confirmation.log), 제한·선택 [기존 원시 로그](r4/gp7_selection.log). [제한 캡처](rescan/gp7-390x844-restricted.png) · [복구 캡처](rescan/gp7-390x844-recovered.png). |
| EVD-02 / ACD-05, R03 | 8개 경로 × 10회, 각 회차에서 실제 Game 객체 동일성 및 전체 직렬화, 현금, 소유권, 작업 재화, 원장, 로컬 및 세션 저장소 불변. 브라우저 난수 함수 3개를 계측해 호출 0건을 확인했다. 숨은 브라우저 PRNG 상태 자체는 접근할 수 없다. 현 SHA에서 예상 분석은 복제 상태에 act/maintainBatch를 호출한다. 엔진·경제 소스에 별도 RNG 상태가 없고 UUID 생성은 게임 진입·저장 ID 및 튜토리얼 초기화에 있다. [재실행 로그](rescan/invariance.log) · [스크립트](helpers/invariance.py) · [주변 영향 실제 엔진 대조](r4/influence.log). |
| EVD-03 / TRD-01~09 | 6조합에서 매물대장·필터·비교, 등록, 취소·실패 불변, 직전 검증, 인수, 중복 확정·지급 방지, 원장 기반 영수증, 새로고침·복귀를 재검증했다. 승리 우선은 일반 모드 별도 시나리오다. 기존 등록 해제 성공 검증은 GP-7 확인 회귀에 있다. [재실행 로그](rescan/gp8.log) · [등록 해제 원시 로그](r4/gp7_confirmation.log). |
| EVD-04 / ACD-09, TRD-08~09 | 아래 6조합의 기본 레이아웃·회전·저장 및 GP-8 동작을 검증했다. 추가 GP-7 카드/색상 재실행은 일반 모드 세 가지 화면이다. [기본 레이아웃 원시 로그](r4/fix03.log) · [GP-8 원시 로그](rescan/gp8.log) · [GP-7 원시 로그](rescan/gp7.log). |
| EVD-05 | [기존 23개 명령 및 종료 코드](r4/results.md). 각 명령의 stdout/stderr 병합 원본은 [r4 디렉터리](r4/)에 있다. 재실행과 합산하지 않았다. |

| 모드 | 기본 뷰포트 | 경계 뷰포트 | 기본/경계 캡처 | GP-8 명세/영수증 |
| --- | --- | --- | --- | --- |
| normal portrait | 390×844 | 320×700 | [기본](r4/views/normal-portrait.png) / [경계](r4/views/normal-portrait-boundary.png) | [명세](r4/trade/normal-portrait.png) / [영수증](rescan/gp8-normal-portrait-receipt.png) |
| normal landscape | 844×390 | 568×320 | [기본](r4/views/normal-landscape.png) / [경계](r4/views/normal-landscape-boundary.png) | [명세](r4/trade/normal-landscape.png) / [영수증](rescan/gp8-normal-landscape-receipt.png) |
| normal desktop | 1366×768 | 1000×650 | [기본](r4/views/normal-desktop.png) / [경계](r4/views/normal-desktop-boundary.png) | [명세](r4/trade/normal-desktop.png) / [영수증](rescan/gp8-normal-desktop-receipt.png) |
| developer portrait | 390×844 | 320×700 | [기본](r4/views/developer-portrait.png) / [경계](r4/views/developer-portrait-boundary.png) | [명세](r4/trade/developer-portrait.png) / [영수증](rescan/gp8-developer-portrait-receipt.png) |
| developer landscape | 844×390 | 568×320 | [기본](r4/views/developer-landscape.png) / [경계](r4/views/developer-landscape-boundary.png) | [명세](r4/trade/developer-landscape.png) / [영수증](rescan/gp8-developer-landscape-receipt.png) |
| developer desktop | 1366×768 | 1000×650 | [기본](r4/views/developer-desktop.png) / [경계](r4/views/developer-desktop-boundary.png) | [명세](r4/trade/developer-desktop.png) / [영수증](rescan/gp8-developer-desktop-receipt.png) |

## 남은 검토 및 진단 로그

- [이번 GP-7 캡처](rescan/)는 3개 뷰포트에서 확장·제한·복구 화면을 포함한다.
- 초기 [불변성 검증 시도](rescan/invariance-fixture-attempt.log)는 개발자 데이터 객체를 배열로 접근한 보조 스크립트 오류다. 객체 열거로 수정하여 동일 SHA에서 다시 통과했다. R4의 [지도 로케이터 진단](r4/influence-locator-attempt.log)과 [성공 로그](r4/influence.log)도 함께 보존했다.
- 개별 세부 기능마다 모든 레이아웃을 반복한 범위는 아니다. 실제 검증 범위는 각각의 원시 로그를 참조한다.
- 현재 단계는 Work 독립 재검토 대기다. 동일 PR head에 대한 독립 PASS가 병합 전 조건이다. CP31의 기존 Notion 쓰기는 HTTP 403이었으며 이번에는 쓰기를 반복하지 않았다.
