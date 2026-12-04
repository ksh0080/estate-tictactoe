'use strict';

const BalancedAI = (() => {
  const config = Object.freeze({
    code: 'AI-B01',
    replyDepth: 1,
    delay: Object.freeze({thinking: 400, result: 650}),
    weights: Object.freeze({
      ownPath: 24, opponentPath: 22, overlap: 5, position: 2,
      income: 150, investment: 24, cost: 14, reserve: 22,
      development: 10, reply: 0.6
    })
  });
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6]
  ];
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
          blocked = true;
        } else if (property.owner === owner && property.type !== undefined) {
          buildings++;
        } else {
          missing.push(index);
          actions++;
          cost += economy.buildCost;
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
      const action = !property.owner ? 'buy' : property.type === undefined ? 'build' : null;
      if (!action) continue;
      const rejection = rules.check(state, index, action);
      options.push({
        action, index, cost: rules.cost(index, action),
        allowed: !rejection, rejection: rejection || null
      });
    }
    return options;
  }

  function winningReplies(routes, options) {
    return options.filter(option => option.allowed && option.action === 'build' &&
      routes.some(route => !route.blocked && route.actions === 1 && route.missing[0] === option.index));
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
    const projectedInvestment = rules.investment(state, owner);
    const capital = state.developers[owner].cash;
    const nextFunds = capital + operatingIncome + projectedInvestment;
    const canDevelop = nextFunds >= unit && state.board.some(property =>
      property.owner === owner && property.type === undefined);
    return {
      strategy: weights.ownPath * own.pressure - weights.opponentPath * other.pressure +
        weights.overlap * (own.overlap - other.overlap) + weights.position * portfolio,
      economy: (weights.income * operatingIncome + weights.investment * projectedInvestment -
        weights.reserve * Math.max(0, unit - capital)) / unit + (canDevelop ? weights.development : 0)
    };
  }

  function decide(state, rules) {
    const owner = state.actor;
    const options = candidates(state, rules);
    const before = evaluate(state, owner, rules);
    const ownPaths = paths(state, owner, rules.economy);
    const opponentPaths = paths(state, opponent(owner), rules.economy);
    const ownWins = winningReplies(ownPaths, options);
    const skipReply = rules.nextTurn(state);
    const originalThreats = winningReplies(paths(skipReply, skipReply.actor, rules.economy),
      candidates(skipReply, rules));

    const evaluated = options.filter(option => option.allowed).map(option => {
      const after = rules.project(state, option);
      const reply = rules.nextTurn(after);
      const replyOptions = candidates(reply, rules);
      const threats = winningReplies(paths(reply, reply.actor, rules.economy), replyOptions);
      const now = evaluate(after, owner, rules);
      const strategy = now.strategy - before.strategy;
      const economy = now.economy - before.economy - config.weights.cost * option.cost / rules.economy.buildCost;
      const nextValue = config.replyDepth > 0 ? Math.min(...replyOptions.filter(move => move.allowed).map(move => {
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

  return {config, paths, decide};
})();
