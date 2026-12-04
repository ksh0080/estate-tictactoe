'use strict';

const BalancedAI = (() => {
  const config = Object.freeze({
    code: 'AI-B01',
    replyDepth: 1,
    delay: Object.freeze({thinking: 400, result: 650}),
    management: Object.freeze({limit:9,minGain:2,maintenancePriority:18,resaleDiscourage:6}),
    weights: Object.freeze({
      ownPath: 24, opponentPath: 22, overlap: 5, position: 2,
      income: 150, investment: 24, cost: 14, reserve: 22,
      development: 10, reply: 0.6
    })
  });
  const lines = WIN_LINES;
  const opponent = owner => owner === 1 ? 2 : 1;

  function paths(state, owner, economy) {
    const rival = opponent(owner);
    const cash = state.developers[rival].cash;
    const routes = lines.map(cells => {
      let buildings = 0, actions = 0, cost = 0, blocked = false, contestable = 0;
      const missing = [];
      for (const index of cells) {
        const property = state.board[index];
        if (property.owner === rival) {
          if (property.sale && property.type !== undefined && property.status !== 'D') {
            missing.push(index);
            actions++;
            cost += property.sale.price;
          } else blocked = true;
        } else if (property.owner === owner && property.type !== undefined && property.status !== 'D') {
          buildings++;
        } else {
          missing.push(index);
          actions++;
          cost += property.type === undefined ? economy.buildCost : economy.maintenance.D;
          if (!property.owner) {
            actions++;
            cost += economy.landPrices[index];
            if (cash >= economy.landPrices[index]) contestable++;
          }
        }
      }
      return {cells, buildings, actions, cost, blocked, contestable, missing, overlap: 0};
    });
    for (const route of routes.filter(route => !route.blocked)) {
      route.overlap = routes.filter(other => other !== route && !other.blocked &&
        other.missing.some(index => route.missing.includes(index))).length;
    }
    return routes;
  }

  function candidates(state, rules) {
    const options = [{action: 'skip', index: null, cost: 0, allowed: true}];
    for (const [index, property] of state.board.entries()) {
      // Includes rejected targets in the audit without projecting impossible actions.
      const action = !property.owner ? 'buy' : property.type === undefined ? 'build'
        : property.owner !== state.actor && property.sale ? 'purchase' : null;
      if (!action) continue;
      const rejection = rules.check(state, index, action);
      options.push({
        action, index, cost: rules.cost(index, action,state),
        allowed: !rejection, rejection: rejection || null
      });
    }
    return options;
  }

  function winningReplies(state, options, rules) {
    return options.filter(option => option.allowed && ['build','purchase','maintain'].includes(option.action) &&
      rules.project(state,option).result?.winner === state.actor);
  }
  function strategicValue(routes, unit) {
    const open = routes.filter(route => !route.blocked);
    const pressure = open.map(route => (1 + route.buildings) /
      ((1 + route.actions) * (1 + route.cost / unit) * (1 + 0.2 * route.contestable)));
    const overlapping = open.filter(route => route.actions <= 2 && route.buildings > 0 && route.overlap > 0);
    const distinctTargets = new Set(overlapping.flatMap(route => route.missing));
    return {pressure: pressure.reduce((sum, value) => sum + value, 0),
      overlap: Math.min(overlapping.length, distinctTargets.size)};
  }

  function evaluate(state, owner, rules) {
    const {weights} = config;
    const unit = rules.economy.buildCost;
    const own = strategicValue(paths(state, owner, rules.economy), unit);
    const other = strategicValue(paths(state, opponent(owner), rules.economy), unit);
    const portfolio = state.board.reduce((sum, property, index) => property.owner === owner
      ? sum + lines.filter(route => route.includes(index)).length / lines.length : sum, 0);
    // A future build can use operating income and an existing evaluation, as separate amounts.
    const operatingIncome = rules.income(state, owner);
    const enemyIncome = rules.income(state, opponent(owner));
    const projectedInvestment = rules.investment(state, owner);
    const capital = state.developers[owner].cash;
    const nextFunds = capital + operatingIncome + projectedInvestment;
    const canDevelop = nextFunds >= unit && state.board.some(property =>
      property.owner === owner && property.type === undefined);
    return {
      strategy: weights.ownPath * own.pressure - weights.opponentPath * other.pressure +
        weights.overlap * (own.overlap - other.overlap) + weights.position * portfolio,
      economy: (weights.income * (operatingIncome-.45*enemyIncome) + weights.investment * projectedInvestment -
        weights.reserve * Math.max(0, unit - capital)) / unit + (canDevelop ? weights.development : 0)
    };
  }

  function decide(state, rules) {
    const owner = state.actor;
    const options = candidates(state, rules);
    const before = evaluate(state, owner, rules);
    const ownPaths = paths(state, owner, rules.economy);
    const opponentPaths = paths(state, opponent(owner), rules.economy);
    const ownWins = winningReplies(state, options, rules);
    const skipReply = rules.nextTurn(state);
    const originalThreats = winningReplies(skipReply,candidates(skipReply,rules).concat(managementOptions(skipReply,rules)),rules);

    const evaluated = options.filter(option => option.allowed).map(option => {
      const after = rules.project(state, option);
      const reply = rules.nextTurn(after);
      const replyOptions = candidates(reply, rules);
      const threats = winningReplies(reply,replyOptions.concat(managementOptions(reply,rules)),rules);
      const now = evaluate(after, owner, rules);
      const strategy = now.strategy - before.strategy;
      const economy = now.economy - before.economy - config.weights.cost * option.cost / rules.economy.buildCost;
      const nextValue = config.replyDepth > 0 && !after.result ? Math.min(...replyOptions.filter(move => move.allowed).map(move => {
        const next = rules.nextTurn(rules.project(reply, move));
        const value = evaluate(next, owner, rules);
        return value.strategy + value.economy - now.strategy - now.economy;
      })) : 0;
      return {
        ...option, strategy, economy, replyImpact: nextValue, threats: threats.map(move => move.index),
        plannedWin: ownWins.some(move => move.index === option.index && move.action === option.action),
        score: strategy + economy + config.weights.reply * nextValue
      };
    });
    // A legal line completion and the number of immediate replies outrank the weighted score.
    evaluated.sort((a, b) => Number(b.plannedWin) - Number(a.plannedWin) ||
      a.threats.length - b.threats.length || Math.round((b.score - a.score) * 1e8) ||
      a.cost - b.cost || (a.index ?? -1) - (b.index ?? -1));
    const selected = evaluated[0];
    const unavoidable = Math.min(...evaluated.map(option => option.threats.length));
    const reason = selected.plannedWin ? 'complete-line'
      : selected.threats.length < originalThreats.length ? 'reduce-immediate-threat'
      : selected.action === 'skip' ? (evaluated.length === 1 ? 'no-legal-action' : 'preserve-capital')
      : 'best-balanced-value';
    return {
      code: config.code, turn: state.turn, actor: owner, ownPaths, opponentPaths,
      immediateThreats: originalThreats.map(move => move.index), unavoidableThreatCount: unavoidable,
      candidates: [...evaluated, ...options.filter(option => !option.allowed)], selected, reason
    };
  }

  function managementOptions(state,rules) {
    return state.board.flatMap((property,index) => {
      if (property.owner !== state.actor) return [];
      const options = property.type === undefined ? [{action:'sell'}] : [
        {action:'maintain'}, {action:'convert',type:1}, {action:'convert',type:2}, {action:'convert',type:3},
        {action:'remodel'},{action:property.sale?'unlist':'list'}
      ];
      return options.map(option=>({...option,index,allowed:!rules.check(state,index,option.action,option.type)}))
        .filter(option=>option.allowed);
    });
  }
  function manage(state,rules) {
    const base=evaluate(state,state.actor,rules);
    const openRoutes=paths(state,state.actor,rules.economy).filter(route=>!route.blocked);
    const options=managementOptions(state,rules).map(option=>{
      const next=rules.project(state,option);
      const value=evaluate(next,state.actor,rules);
      const p=state.board[option.index];
      const capital=state.developers[state.actor].cash;
      const cost=rules.cost(option.index,option.action,state,option.type);
      let score=value.strategy-base.strategy+value.economy-base.economy - cost/rules.economy.buildCost*20;
      if (next.result?.winner===state.actor) score+=10000;
      if (option.action==='maintain') {
        score+=config.management.maintenancePriority*(p.status==='D'?2:p.status==='A'?(p.age>=rules.economy.graceTurns?1:0):1.5);
      }
      if (option.action==='sell') score+=(capital<rules.economy.buildCost?8:-8)-config.management.resaleDiscourage;
      if (option.action==='list' || option.action==='unlist') {
        const offered = option.action==='list' ? next : state;
        const reply=rules.nextTurn(offered);
        const enemyCanBuy=!reply.result && !rules.check(reply,option.index,'purchase');
        const opensImmediateWin=enemyCanBuy && rules.project(reply,{action:'purchase',index:option.index}).result?.winner===reply.actor;
        if (option.action==='list') {
          const isolated=!openRoutes.some(route=>route.cells.includes(option.index));
          const otherListings=state.board.some(property=>property.owner===state.actor && property.sale);
          score+=opensImmediateWin?-10000
            : !otherListings && isolated && enemyCanBuy && (capital<rules.economy.buildCost*2 || !openRoutes.length)?7:-5;
        } else score+=opensImmediateWin?22:-6;
      }
      return {...option,score};
    }).sort((a,b)=>b.score-a.score || a.index-b.index);
    return {options,selected:options[0]?.score>=config.management.minGain?options[0]:null};
  }

  return {config, paths, decide, manage};
})();

function projectGame(game) {
  return {
    ...game,
    board: game.board.map(property => ({...property})),
    developers: {
      1: {...game.developers[1]},
      2: {...game.developers[2]}
    },
    currentTurn: {...game.currentTurn, entryIds: [], actions:[...game.currentTurn.actions]},
    turnRecords: [], journal: [], evaluations: [], audit: []
  };
}

const rivalRules = {
  economy: Config.economy,
  check, cost: actionCost, income,
  investment: (game, actor) => calculateEvaluation({...game, actor}).expectedInvestment,
  project(game, option) {
    const projection = projectGame(game);
    if (option.action !== 'skip') act(projection, option.index, option.action,option.type);
    return projection;
  },
  nextTurn(game) {
    const projection = projectGame(game);
    finishTurn(projection);
    advanceDeveloper(projection);
    acknowledgeTurn(projection);
    return projection;
  }
};

function executeBalancedTurn(game) {
  let decision = BalancedAI.decide(game, rivalRules);
  const executePurchase = choice => choice.action==='skip'?{ok:true,skipped:true}:act(game,choice.index,choice.action);
  const management = [];
  const recovery=BalancedAI.manage(game,rivalRules).selected;
  if (!decision.selected.plannedWin && recovery?.score>=10000) {
    const {action,index,type}=recovery;
    management.push({action,index,type,result:act(game,index,action,type)});
  }
  let result = game.result?{ok:true,skipped:true}:executePurchase(decision.selected);
  for (let i=0; i<BalancedAI.config.management.limit && !game.result; i++) {
    const evaluation=BalancedAI.manage(game,rivalRules);
    if (!evaluation.selected) break;
    const {action,index,type}=evaluation.selected;
    const result=act(game,index,action,type);
    management.push({action,index,type,result,options:evaluation.options});
    if (!result.ok) break;
  }
  if (result.skipped && management.length && !game.result) {
    decision=BalancedAI.decide(game,rivalRules);
    result=executePurchase(decision.selected);
  }
  const record={...decision,management,execution:result};
  game.audit.push(record);
  return record;
}
