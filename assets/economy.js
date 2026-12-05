'use strict';

// v0.6 MVP tuning. Values are provisional unless stated in the rules.
const DefaultConfig = {
  version:'0.6.2', size:3, tile:100, coinRatio:.625, coinDepth:.0625,
  economy:{
    initialCash:1000, landPrices:[250,200,250,200,300,200,250,200,250], buildCost:300, rent:50,
    maintenance:{A:10,B:15,C:20,D:30},
    gradeRevenue:{A:1,B:.8,C:.5,D:0}, gradeInvestment:{A:1,B:.75,C:.4,D:0},
    gradeImpact:{A:1,B:.8,C:.5,D:0}, graceTurns:1,
    conversion:{1:160,2:180,3:150},
    remodeling:[110,145,180],
    office:{base:50,residents:4,boost:2},
    commercial:{base:50,capacity:20,rate:4,boost:2},
    residential:{base:50,residents:6,capacity:18,rate:5,boost:2},
    distance:{'1,0':1,'1,1':.75,'2,0':.5,'2,2':.25},
    investment:{
      initial:{basis:'MVP 별도 개발 지원금',amount:300}, cap:120,
      weights:{assetValue:.04,operatingProfitability:.2,management:15,financialStability:.02,growthPotential:12,development:15}, scoreGrades:{A:70,B:40,C:1}
    },
    trade:{landRefund:.7,buildingPrice:{A:1,B:.9,C:.75,D:.6}}
  },
  ending:{countStopped:false,maxRounds:40,stalledTurns:4}
};
function freezeConfig(value) {
  if (value && typeof value==='object') {
    for (const child of Object.values(value)) freezeConfig(child);
    Object.freeze(value);
  }
  return value;
}
freezeConfig(DefaultConfig);
// Only the public game entry loads the developer snapshot loader before the engine.
const TestEconomy = typeof DeveloperMode !== 'undefined' && document.body.hasAttribute('data-developer-game') &&
  !new URLSearchParams(location.search).has('tutorial')
  ? DeveloperMode.snapshot(DefaultConfig.economy) : null;
const Config = TestEconomy ? freezeConfig({...DefaultConfig,economy:TestEconomy}) : DefaultConfig;
const WIN_LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const GRADES = ['A','B','C','D'];
function distanceImpact(a,b) {
  const size = Config.size;
  const offsets = [Math.abs(a%size-b%size),Math.abs(Math.floor(a/size)-Math.floor(b/size))].sort((x,y)=>y-x);
  return Config.economy.distance[offsets.join(',')] ?? 0;
}
function propertyBasis(property) {
  return (property.landBasis ?? 0)+(property.constructionBasis ?? 0)+(property.upgradeBasis ?? 0);
}
function operatingEconomy(board) {
  const rules = Config.economy;
  const active = (property,type) => property.type === type && property.status !== 'D';
  const residents = board.map((property,index) => {
    if (!active(property,3)) return 0;
    const increase = board.reduce((sum,office,source) => !active(office,1) ? sum : sum +
      (rules.office.residents+rules.office.boost*(office.level ?? 0))*distanceImpact(source,index)*
      rules.gradeImpact[office.status ?? 'A'],0);
    return Math.min(rules.residential.capacity,Math.floor(rules.residential.residents+increase));
  });
  // A household has one demand budget. Split it proportionally across reachable shops.
  const demand = board.map((_,index) => residents.reduce((sum,count,source) => {
    if (!count || !active(board[index],2)) return sum;
    const weights = board.map((shop,target)=>active(shop,2)?distanceImpact(source,target):0);
    return sum+count*weights[index]/Math.max(1,weights.reduce((a,b)=>a+b,0));
  },0));
  return board.map((property,index)=>{
    const level = property.level ?? 0;
    const grade = property.status ?? 'A';
    const served = Math.min(rules.commercial.capacity,Math.floor(demand[index]+1e-9));
    const raw = [rules.rent,rules.office.base,
      rules.commercial.base+served*(rules.commercial.rate+rules.commercial.boost*level),
      rules.residential.base+residents[index]*(rules.residential.rate+rules.residential.boost*level)][property.type] ?? 0;
    return {raw,residents:residents[index],demand:served,amount:Math.floor(raw*rules.gradeRevenue[grade])};
  });
}
