/*
 * 选词 / 记忆强度引擎（艾宾浩斯遗忘曲线）
 * 记忆保持率：R = e^(-t / S)
 * t = 距上次记忆的天数，S = 记忆强度（天）
 * 选词权重：未复习的新词 = 1；已复习 = max(1 - R, 0.08) × 上次评价系数
 * 评价系数：认识 0.45，模糊 1.1，忘记 1.7
 * 记忆强度更新：认识 S×2.2，模糊 S 不变，忘记 S×0.35
 */
(function (root, factory) {
  var engine = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = engine;
  }
  root.VocabEngine = engine;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DAY_MS = 86400000;
  var BASE_STABILITY = 0.5;
  var MIN_STABILITY = 0.15;
  var MAX_STABILITY = 120;
  var WEIGHT_FLOOR = 0.08;
  var ANSWERS = ['know', 'vague', 'forgot'];
  var ANSWER_FACTOR = { know: 0.45, vague: 1.1, forgot: 1.7 };
  var STABILITY_MULTIPLIER = { know: 2.2, vague: 1, forgot: 0.35 };

  function createState() {
    return {
      stability: BASE_STABILITY,
      lastReview: null,
      lastAnswer: null,
      reps: 0,
      counts: { know: 0, vague: 0, forgot: 0 }
    };
  }

  function normalizeState(raw) {
    var state = createState();
    if (!raw || typeof raw !== 'object') {
      return state;
    }

    var stability = Number(raw.stability);
    if (isFinite(stability) && stability > 0) {
      state.stability = Math.min(MAX_STABILITY, Math.max(MIN_STABILITY, stability));
    }

    var lastReview = Number(raw.lastReview);
    state.lastReview = isFinite(lastReview) && lastReview > 0 ? lastReview : null;
    state.lastAnswer = ANSWERS.indexOf(raw.lastAnswer) >= 0 ? raw.lastAnswer : null;

    var reps = Number(raw.reps);
    state.reps = isFinite(reps) && reps > 0 ? Math.floor(reps) : 0;

    var counts = raw.counts && typeof raw.counts === 'object' ? raw.counts : {};
    ANSWERS.forEach(function (answer) {
      var count = Number(counts[answer]);
      state.counts[answer] = isFinite(count) && count > 0 ? Math.floor(count) : 0;
    });

    return state;
  }

  function updateState(prev, answer, now) {
    if (ANSWERS.indexOf(answer) < 0) {
      throw new Error('Unknown answer: ' + answer);
    }
    var current = prev && typeof prev === 'object' ? prev : createState();
    var timestamp = now == null ? Date.now() : now;

    var before = current.lastReview
      ? Math.max(Number(current.stability) || BASE_STABILITY, MIN_STABILITY)
      : BASE_STABILITY;
    var stability = before * STABILITY_MULTIPLIER[answer];
    stability = Math.min(MAX_STABILITY, Math.max(MIN_STABILITY, stability));

    var counts = { know: 0, vague: 0, forgot: 0 };
    if (current.counts && typeof current.counts === 'object') {
      ANSWERS.forEach(function (key) {
        var count = Number(current.counts[key]);
        counts[key] = isFinite(count) && count > 0 ? Math.floor(count) : 0;
      });
    }
    counts[answer] += 1;

    return {
      stability: stability,
      lastReview: timestamp,
      lastAnswer: answer,
      reps: (Number(current.reps) || 0) + 1,
      counts: counts
    };
  }

  function retention(prev, now) {
    if (!prev || !prev.lastReview) {
      return 0;
    }
    var timestamp = now == null ? Date.now() : now;
    var stability = Math.max(Number(prev.stability) || BASE_STABILITY, 0.05);
    var elapsed = Math.max(0, timestamp - prev.lastReview) / DAY_MS;
    return Math.exp(-elapsed / stability);
  }

  function forgetProbability(prev, now) {
    if (!prev || !prev.lastReview) {
      return 1;
    }
    return 1 - retention(prev, now);
  }

  function weightOf(prev, now) {
    if (!prev || !prev.lastReview) {
      return 1;
    }
    var weight = Math.max(WEIGHT_FLOOR, forgetProbability(prev, now));
    var factor = ANSWER_FACTOR[prev.lastAnswer];
    if (factor) {
      weight *= factor;
    }
    return weight;
  }

  function pickWord(words, states, now, random) {
    var list = Array.isArray(words) ? words : [];
    if (!list.length) {
      return null;
    }
    var pool = list.slice();

    var map = states && typeof states === 'object' ? states : {};
    var weights = pool.map(function (item) {
      return weightOf(map[item.word], now);
    });
    var total = weights.reduce(function (sum, weight) { return sum + weight; }, 0);
    var next = random || Math.random;
    if (!(total > 0)) {
      return pool[Math.floor(next() * pool.length)];
    }

    var roll = next() * total;
    for (var i = 0; i < pool.length; i += 1) {
      roll -= weights[i];
      if (roll <= 0) {
        return pool[i];
      }
    }
    return pool[pool.length - 1];
  }

  return {
    DAY_MS: DAY_MS,
    BASE_STABILITY: BASE_STABILITY,
    MIN_STABILITY: MIN_STABILITY,
    MAX_STABILITY: MAX_STABILITY,
    WEIGHT_FLOOR: WEIGHT_FLOOR,
    ANSWERS: ANSWERS.slice(),
    ANSWER_FACTOR: Object.freeze({
      know: ANSWER_FACTOR.know,
      vague: ANSWER_FACTOR.vague,
      forgot: ANSWER_FACTOR.forgot
    }),
    STABILITY_MULTIPLIER: Object.freeze({
      know: STABILITY_MULTIPLIER.know,
      vague: STABILITY_MULTIPLIER.vague,
      forgot: STABILITY_MULTIPLIER.forgot
    }),
    createState: createState,
    normalizeState: normalizeState,
    updateState: updateState,
    retention: retention,
    forgetProbability: forgetProbability,
    weightOf: weightOf,
    pickWord: pickWord
  };
});
