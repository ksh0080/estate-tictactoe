# DM · 개발자 모드 변수 목록 및 사전 조사

## DM-IMP 연결 변수 64개

내부 값은 v0.6 일반 게임의 기본값이다. 백분율은 UI 표시 단위이며 JSON의 `defaults`, `current`, `before`, `after`는 엔진 단위를 사용한다.

| 분류 | 변수 | 내부 경로 | 내부 기본값 | 표시 기본값 |
| --- | --- | --- | ---: | ---: |
| DM-01 | 시드머니 | `Config.economy.initialCash` | 1000 | 1000 G |
| DM-01 | 초기 투자금 | `Config.economy.investment.initial.amount` | 300 | 300 G |
| DM-02 | 1번 토지 가격 | `Config.economy.landPrices.0` | 250 | 250 G |
| DM-02 | 2번 토지 가격 | `Config.economy.landPrices.1` | 200 | 200 G |
| DM-02 | 3번 토지 가격 | `Config.economy.landPrices.2` | 250 | 250 G |
| DM-02 | 4번 토지 가격 | `Config.economy.landPrices.3` | 200 | 200 G |
| DM-02 | 5번 토지 가격 | `Config.economy.landPrices.4` | 300 | 300 G |
| DM-02 | 6번 토지 가격 | `Config.economy.landPrices.5` | 200 | 200 G |
| DM-02 | 7번 토지 가격 | `Config.economy.landPrices.6` | 250 | 250 G |
| DM-02 | 8번 토지 가격 | `Config.economy.landPrices.7` | 200 | 200 G |
| DM-02 | 9번 토지 가격 | `Config.economy.landPrices.8` | 250 | 250 G |
| DM-02 | 토지 매각 환급률 | `Config.economy.trade.landRefund` | 0.7 | 70 % |
| DM-03 | 일반 건설비 | `Config.economy.buildCost` | 300 | 300 G |
| DM-04 | 일반 기본 수익 | `Config.economy.rent` | 50 | 50 G/턴 |
| DM-04 | 업무 기본 수익 | `Config.economy.office.base` | 50 | 50 G/턴 |
| DM-04 | 상업 기본 수익 | `Config.economy.commercial.base` | 50 | 50 G/턴 |
| DM-04 | 주거 기본 수익 | `Config.economy.residential.base` | 50 | 50 G/턴 |
| DM-05 | 후속 투자 상한 | `Config.economy.investment.cap` | 120 | 120 G |
| DM-05 | 보유 자산 가중치 | `Config.economy.investment.weights.assetValue` | 0.04 | 0.04 계수 |
| DM-05 | 운영 수익 가중치 | `Config.economy.investment.weights.operatingProfitability` | 0.2 | 0.2 계수 |
| DM-05 | 관리 상태 가중치 | `Config.economy.investment.weights.management` | 15 | 15 계수 |
| DM-05 | 재무 안정 가중치 | `Config.economy.investment.weights.financialStability` | 0.02 | 0.02 계수 |
| DM-05 | 개발 잠재력 가중치 | `Config.economy.investment.weights.growthPotential` | 12 | 12 계수 |
| DM-05 | 개발 실적 가중치 | `Config.economy.investment.weights.development` | 15 | 15 계수 |
| DM-05 | A등급 점수 하한 | `Config.economy.investment.scoreGrades.A` | 70 | 70 점 |
| DM-05 | B등급 점수 하한 | `Config.economy.investment.scoreGrades.B` | 40 | 40 점 |
| DM-05 | C등급 점수 하한 | `Config.economy.investment.scoreGrades.C` | 1 | 1 점 |
| DM-05 | 투자 적용률 A등급 | `Config.economy.gradeInvestment.A` | 1 | 100 % |
| DM-05 | 투자 적용률 B등급 | `Config.economy.gradeInvestment.B` | 0.75 | 75 % |
| DM-05 | 투자 적용률 C등급 | `Config.economy.gradeInvestment.C` | 0.4 | 40 % |
| DM-06 | 유지보수 비용 A등급 | `Config.economy.maintenance.A` | 10 | 10 G |
| DM-06 | 유지보수 비용 B등급 | `Config.economy.maintenance.B` | 15 | 15 G |
| DM-06 | 유지보수 비용 C등급 | `Config.economy.maintenance.C` | 20 | 20 G |
| DM-06 | 유지보수 비용 D등급 | `Config.economy.maintenance.D` | 30 | 30 G |
| DM-06 | 수익 적용률 A등급 | `Config.economy.gradeRevenue.A` | 1 | 100 % |
| DM-06 | 수익 적용률 B등급 | `Config.economy.gradeRevenue.B` | 0.8 | 80 % |
| DM-06 | 수익 적용률 C등급 | `Config.economy.gradeRevenue.C` | 0.5 | 50 % |
| DM-06 | 업무 영향 적용률 A등급 | `Config.economy.gradeImpact.A` | 1 | 100 % |
| DM-06 | 업무 영향 적용률 B등급 | `Config.economy.gradeImpact.B` | 0.8 | 80 % |
| DM-06 | 업무 영향 적용률 C등급 | `Config.economy.gradeImpact.C` | 0.5 | 50 % |
| DM-06 | 등급 하락 유예 | `Config.economy.graceTurns` | 1 | 1 자기 턴 |
| DM-07 | 업무 전환 비용 | `Config.economy.conversion.1` | 160 | 160 G |
| DM-07 | 상업 전환 비용 | `Config.economy.conversion.2` | 180 | 180 G |
| DM-07 | 주거 전환 비용 | `Config.economy.conversion.3` | 150 | 150 G |
| DM-08 | I단계 비용 | `Config.economy.remodeling.0` | 110 | 110 G |
| DM-08 | II단계 비용 | `Config.economy.remodeling.1` | 145 | 145 G |
| DM-08 | III단계 비용 | `Config.economy.remodeling.2` | 180 | 180 G |
| DM-08 | 업무 단계당 강화 | `Config.economy.office.boost` | 2 | 2 명 |
| DM-08 | 상업 단계당 강화 | `Config.economy.commercial.boost` | 2 | 2 G/수요 |
| DM-08 | 주거 단계당 강화 | `Config.economy.residential.boost` | 2 | 2 G/명 |
| DM-09 | 업무 기본 입주민 효과 | `Config.economy.office.residents` | 4 | 4 명 |
| DM-09 | 상업 수용량 | `Config.economy.commercial.capacity` | 20 | 20 수요 |
| DM-09 | 상업 단위 수익 | `Config.economy.commercial.rate` | 4 | 4 G/수요 |
| DM-09 | 주거 기본 입주민 | `Config.economy.residential.residents` | 6 | 6 명 |
| DM-09 | 주거 최대 수용량 | `Config.economy.residential.capacity` | 18 | 18 명 |
| DM-09 | 주거 단위 수익 | `Config.economy.residential.rate` | 5 | 5 G/명 |
| DM-10 | 거리 1,0 | `Config.economy.distance.1,0` | 1 | 100 % |
| DM-10 | 거리 1,1 | `Config.economy.distance.1,1` | 0.75 | 75 % |
| DM-10 | 거리 2,0 | `Config.economy.distance.2,0` | 0.5 | 50 % |
| DM-10 | 거리 2,2 | `Config.economy.distance.2,2` | 0.25 | 25 % |
| DM-11 | 건물 매물가 배율 A등급 | `Config.economy.trade.buildingPrice.A` | 1 | 100 % |
| DM-11 | 건물 매물가 배율 B등급 | `Config.economy.trade.buildingPrice.B` | 0.9 | 90 % |
| DM-11 | 건물 매물가 배율 C등급 | `Config.economy.trade.buildingPrice.C` | 0.75 | 75 % |
| DM-11 | 건물 매물가 배율 D등급 | `Config.economy.trade.buildingPrice.D` | 0.6 | 60 % |

DM-12의 AI 전략·관리·지연 수치와 DM-13의 보드·행동 횟수·승리·종료 기준은 조사에만 포함했다. D등급의 수익·투자·영향 0, 고정된 거리 키와 가격 배열 길이, 초기 지급 근거 문자열은 기존 의미를 유지한다.

## DM-S04 사전 조사 기록

조사 기준은 PR #10과 UX-12~15가 병합된 `main`의 `202522e`다. PR #10은 문서만 반영했고 UX-12~15는 아래 설정값과 경제 계산을 유지했다. [개발자 모드 설계 초안](DEVELOPER_MODE.md)은 구현 미승인 상태다. 표는 코드에서 관찰한 값과 참조 관계이며 설정창의 허용 범위나 접근 정책을 확정하지 않는다.

**표 읽기** · E는 `assets/economy.js`의 `Config.economy`, R은 `assets/game-rules.js`, UI는 `assets/game.js`, AI는 `assets/balanced-ai.js`다. 공통은 플레이어와 AI가 동일 규칙을 사용한다는 뜻이며, AI 단독은 판단 또는 표시 시간에만 영향을 준다. 개별 가능은 현재 코드에 별도 필드가 있다는 뜻이다. 진행 중 변경 가능 여부는 이번 조사에서 정하지 않았다. G는 프로토타입 표시 단위다.

| DM·변수 | 위치와 현재 값·단위 | 계산 및 의존성 | 적용·UI | 설정 연동·확정 상태 |
| --- | --- | --- | --- | --- |
| DM-01 시드머니 | E.`initialCash` 1000 G. R `createGame`, `calculateEvaluation` | 초기 현금. 투자 재무 항목의 현금 상한에도 사용 | 공통 · 개발자 현금, 장부 기초 잔액 | 개별 필드이나 초기 현금과 재무 기준이 결합. 새 게임 초기화와 함께 검증. 금액 잠정 |
| DM-01 초기 투자 | E.`investment.initial.amount` 300 G, `.basis` ‘MVP 별도 개발 지원금’. R `beginTurn` | `initialPaid`가 거짓인 첫 자기 턴에 별도 지급. 기준이 null이면 미지급 | 공통 · 보고서, GP-4·5 실제 입금 | 개별 필드. 기준·지급액·지급 플래그 일관성 필요. 분리 지급 확정, 금액·기준 잠정 |
| DM-02 위치별 토지 가격 | E.`landPrices` [250,200,250,200,300,200,250,200,250] G. R `actionCost`, `act` | 0부터 8까지 칸 순서로 적용. 매입가는 장부 토지 원가로 저장 | 공통 · 증서, 구입, 확인, 장부 | 칸별 가능. 9개 정수·칸 순서 유지, 기보유 원가와 구분. 가격 잠정 |
| DM-02 토지 환급률 | E.`trade.landRefund` 0.7. R `act('sell')` | 저장한 토지 원가×비율 내림. 시스템에만 매각 | 공통 · GP-8 확인, 장부 | 개별 가능. 0~1 비율 검증과 표시 동기화. 할인 매각 확정, 비율 잠정 |
| DM-03 일반 건설비 | E.`buildCost` 300 G. R `actionCost`, `act`, AI `evaluate` | 구입 1회, 공사 원가에 저장. AI 점수 정규화 및 예비 자본 기준에도 사용 | 공통 · 구입, 확인, 장부 | 개별 필드. 0이면 AI 정규화 문제가 생기므로 양의 정수 필요. 금액 잠정 |
| DM-04 기본 운영 수익 | E.`rent`, `office.base`, `commercial.base`, `residential.base` 각각 50 G/자기 턴. E `operatingEconomy`, R `incomeItems` | 유형별 기본액 + 특수 추가 수익을 등급 배율로 보정한 뒤 내림 | 공통 · 증서·보고서·GP-4, AI 계산 | 유형별 가능. 임대·특수 수익과 투자액을 분리. 수치 잠정 |
| DM-04·09 특수 단위 수익 | E.`residential.rate` 5 G/명, `commercial.rate` 4 G/유효수요. E `operatingEconomy` | 상한을 적용한 입주민·수요×(단위 수익+강화) | 공통 · 증서, 실제 운영 수익; 별도 수정 UI 없음 | 개별 가능. 수용량·등급과 함께 검증. 수치 잠정 |
| DM-05 후속 투자 상한 | E.`investment.cap` 120 G. R `calculateEvaluation`, `createEvaluation`, `beginTurn` | 점수 요소 합계 상한×건물 평균 투자 적용률 내림. 다음 자기 턴 예약 지급 | 공통 · GP-5 평가·예약·지급, GP-4·보고서 | 개별 가능. 0은 점수 백분율 분모까지 고려해야 함. 지급 방향 확정, 상한·산식 잠정 |
| DM-05 투자 가중치 | E.`investment.weights` 자산 .04, 수익 .2, 관리 15, 재무 .02, 잠재 12, 개발 15. R `calculateEvaluation` | 순서대로 장부 원가, 예상 운영수익, 평균 관리 적용률, 시드머니 한도 내 현금, 개발 가능 부동산 수, 건설·전환·리모델링·매입 이력에 곱함 | 공통 · GP-5 항목, AI 예상 지급 | 항목별 가능. 비율과 건당 계수를 섞지 말고 보유 없음 0 G 분기 포함 검증. 모두 잠정 |
| DM-05 평가 등급·제한 | E.`investment.scoreGrades` A≥70/B≥40/C≥1, 나머지 D. `gradeInvestment` A/B/C/D 1/.75/.4/0. R `calculateEvaluation` | 점수는 지급 예상액/상한 백분율 반올림. 건물별 등급 계수 평균이 후속 투자 제한 | 공통 · GP-5·종료 검토 | 항목별 가능, 하한 내림차순과 배율 범위 보장. 제한 방향 확정, 경계·계수 잠정 |
| DM-06 유지보수비 | E.`maintenance` A/B/C/D 10/15/20/30 G. R `actionCost`, `maintainBatch`, `act` | 현재 등급 비용. 일괄 합산, 부족 시 전체 거절 | 공통 · MS-4·GP-7·장부 | 등급별 가능, 비음수 정수. 비용과 일괄 정책 잠정 |
| DM-06 등급 수익·영향 보정 | E.`gradeRevenue`, `gradeImpact` 각각 A/B/C/D 1/.8/.5/0. E `operatingEconomy`; UI `renderBoard` | 수익 배율과 업무 유효 영향 배율. D는 유효 업무·주거·상업 경로에서도 제외 | 공통·타 소유 영향 포함 · 수익·영향 표시 | 지도와 수익은 별도 필드. D의 중단 의미와 0 보존. B/C 수치 잠정 |
| DM-06 등급 하락 유예 | E.`graceTurns` 1 자기 턴, `GRADES` A→B→C→D. R `projectedGrades`, `finishTurn` | 미이행·연령 조건 충족 시 한 등급 하락, D 하한. 유지보수로 A | 공통 · MS-4 현재/예상, 운영 중단 | 유예만 별도. 한 단계 하락·A 복구는 로직에 고정. 세부 경계 잠정 |
| DM-07 용도 전환 | E.`conversion` 업무 160 / 상업 180 / 주거 150 G. R `check`, `actionCost`, `act` | 일반에서 특수로 전환하며 유지보수 포함, 작업 1 소모 | 공통 · GP-7·장부 | 유형별 가능. 숫자 키 1/2/3 유지. 규칙 확정, 가격 잠정 |
| DM-08 단계별 리모델링 | E.`remodeling` [110,145,180] G 및 `office.boost`, `residential.boost`, `commercial.boost` 각 2/단계. R `check`, `act`; E `operatingEconomy` | 현재 단계가 가격 배열 인덱스, 길이가 최대 III. 업무 입주민 효과, 주거·상업 단위 수익을 강화 | 공통 · GP-7·코인 로마 숫자·장부 | 비용/강화량 별도. 단계 추가는 로마 숫자와 UI를 함께 변경해야 함. 비용·상한 잠정 |
| DM-09 수용량과 업무 효과 | E.`residential.residents` 6명, `.capacity` 18명, `commercial.capacity` 20 수요, `office.residents` 4명. E `operatingEconomy` | 주거 기본+업무 가중 합, 내림과 상한. 상업 분배 후 내림과 상한. 영향은 누적 저장하지 않음 | 공통·타 소유 영향 포함 · 증서·실제 수익 | 항목별 가능. 정수·기본≤상한 검증. 상한 개념 확정, 수치와 배분 잠정 |
| DM-10 거리 | E.`distance` 1,0=1 / 1,1=.75 / 2,0=.5 / 2,2=.25, 미등록 0. E `distanceImpact` | 절대 좌표 차이를 큰 순서로 정렬한 키. 업무→주거·주거→상업 및 판 표시에서 사용 | 공통·교차 적용 · 영향력 배지 | 키별 가능. 3×3 유효 키와 배율 범위 제한. 거리 구조 잠정 |
| DM-11 건물 매물가 | E.`trade.buildingPrice` A/B/C/D 1/.9/.75/.6. R `listingPrice`, `act` | 등록 시 토지+공사+강화 원가×계수 내림, 최소 1 G. 등록가 동결, 매입 시 양측 전기 | 공통 · GP-8·장부, AI 후보 | 계수별 가능. 이미 등록된 가격은 별도 상태. 이전 규칙 확정, 가격·상태 승계 정책 잠정 |
| DM-12 AI 가중치 | AI `BalancedAI.config.weights` 자기 경로 24/상대 22/겹침 5/위치 2/수익 150/투자 24/비용 14/예비 자본 22/개발 10/응답 .6. `evaluate`, `decide` | 전략 점수와 건설비로 정규화한 경제 점수, 상대 응답 합산 | AI 단독 · 내부 감사 | 객체 동결, 별도 설정 주입 필요. 공식 경제값과 분리한 잠정값 |
| DM-12 AI 응답·관리·지연 | AI `config.replyDepth` 1, `management` limit 9/minGain 2/maintenancePriority 18/resaleDiscourage 6, `delay` 400/650 ms. AI `decide`, `manage`, `executeBalancedTurn`; UI `scheduleRivalStep` | 탐색은 양수일 때 상대 한 수를 보는 분기. 관리 반복 한도와 채택 점수, 지연은 표시용 | AI 단독 · 감사, 타이머 상태 | 0/1만 의미 있음. 관리 반복 정수·유한, 지연 비음수. 구현 잠정값 |
| DM-13 구입·작업 자원 | R `PURCHASE_ACTIONS`, `check`, `beginTurn`, `act`, `finishTurn` | 매입/건설/상대 매물 합산 1회, `planUsed` 불리언. 작업 1 지급·전환/강화 1 차감·종료 0. 유지보수는 별도 | 공통 · 진행 표시, 메뉴, AI | 설정 필드 없음. 단순 숫자 변경으로 2회 구입을 지원할 수 없음. 기본 규칙 확정 |
| DM-13 승리·종료 | E.`WIN_LINES` 8선, `Config.size` 3, `Config.ending` countStopped=false/maxRounds=40/stalledTurns=4. R `victoryLines`, `updateOutcome`, `canDevelopEventually`, `finishTurn` | 3건물 연결. D 제외, 행동 후 판정. 40라운드 또는 양측 유효 행동·예상 유입 없음 4연속 종료 시 무승부 | 공통 · 결과창·타이머 종료 | 종료 세 필드는 별도. 판 크기만 수정하면 SVG·승리선·가격 배열 불일치. 3×3/연결 확정, 예외·상한 잠정 |

## 설정 외 계산 상수

- E `operatingEconomy`의 수요 분모 하한 1(가중치 합이 작으면 미포착 수요 유지), `1e-9`(부동소수점 보정), `Math.floor`(입주민·수요·수익), 누적 없는 재계산과 상한이 결합돼 있다. 분배 함수 교체 후보이며 현재 독립 옵션은 없다.
- R `listingPrice`의 최소 1 G, 매각·등록 당시 원가 및 내림, 구매 시 매입가 장부 반영과 등급/단계 승계, 일괄 비용 부족 전부 거절, 같은 턴 매입↔매각·등록↔취소 제한은 로직에 있다. 가격 배율만으로 정책을 교체할 수 없다.
- R `createGame`의 최초 개발자는 1, UI `canPlayerAct`와 `scheduleRivalStep`은 각각 1과 2를 플레이어와 라이벌로 처리한다. 선공 선택 필드는 없다. R `advanceDeveloper`는 라이벌 종료 뒤 라운드를 증가시킨다.
- R `calculateEvaluation`은 보유 부동산 없음 0 G, 건물 없을 때 관리 적용률 1, 현금 기준으로 시드머니 상한, 항목별 내림 및 결과 백분율 반올림을 사용한다. R `projectedGrades`의 하락 폭 1과 D 하한도 고정이다.
- AI `strategicValue`의 경합 페널티 .2 및 겹침 인정 남은 행동 ≤2, `evaluate`의 상대 수익 .45·건설비 정규화, `decide` 점수 비교 스케일 1e8과 동점 시 비용·번호, `manage` 비용 페널티 20·즉시 승리 ±10000·유지 등급 배수 2/1.5/1/0·매각 ±8·등록/취소 휴리스틱 7/−5/22/−6은 별도 필드가 아니다. 등록의 자본 분기점은 건설비×2다. 적용 범위는 AI 판단에 한정된다.

## DM-S04 당시 미구현 또는 후보 제외

- 접근 코드, 전용 설정 화면·프리셋·내보내기·가져오기, 실행 중 값 교체, 모드별 저장 및 리셋은 실제 코드에 없다. `/dev/`는 일반 게임과 공통 스크립트를 사용하는 개발 검토 경로다.
- 대출, 배당, 상환, 투자 계약 기간, 거래 수수료·협상, 미확정 NOI·시장 평가, 파산, 추가 판 크기·난이도 선택은 설정화 대상이 될 실행 로직이 없다.
- `tile`, `coinRatio`, `coinDepth`와 화면 규격은 게임 경제의 조정 대상에서 별도로 분류한다. 경제 설정과는 무관한 시각 파라미터다. 구체적인 반영 여부는 실제 SVG 렌더링을 별도로 검증한다.
