/**
 * pairs.js
 * アクティブラーニングによる出題ペア選択。
 * - 1〜5問目: 属性空間で距離が遠いペアをランダム気味に出す（探索）
 * - 6問目以降: 現在のwで予測確率が0.5に近いペアを優先（活用）
 * - ε=0.2でランダムペアを混ぜる（拮抗ばかりだと苦痛なため）
 * - 同一ペアの再出題なし
 */

const PAIRS = (() => {
  const EXPLORE_ROUNDS = 5;
  const EPSILON = 0.2;
  const CANDIDATE_SAMPLE = 400; // 活用フェーズで評価する候補ペア数

  let usedPairs = new Set();  // "min-max" 形式
  let faceUseCount = new Array(N_FACES).fill(0);

  function pairKey(i, j) {
    return i < j ? `${i}-${j}` : `${j}-${i}`;
  }

  function dist(a, b) {
    let s = 0;
    for (let k = 0; k < a.length; k++) s += (a[k] - b[k]) ** 2;
    return Math.sqrt(s);
  }

  function allUnusedPairs() {
    const out = [];
    for (let i = 0; i < N_FACES; i++) {
      for (let j = i + 1; j < N_FACES; j++) {
        if (!usedPairs.has(pairKey(i, j))) out.push([i, j]);
      }
    }
    return out;
  }

  function sample(arr, n) {
    if (arr.length <= n) return arr.slice();
    const out = [];
    const taken = new Set();
    while (out.length < n) {
      const idx = Math.floor(Math.random() * arr.length);
      if (!taken.has(idx)) {
        taken.add(idx);
        out.push(arr[idx]);
      }
    }
    return out;
  }

  // 同じ顔ばかり出さないための軽い使用回数ペナルティ
  function usagePenalty([i, j]) {
    return 0.03 * (faceUseCount[i] + faceUseCount[j]);
  }

  function pickExplore(pool) {
    // 距離上位25%からランダムに選ぶ
    const scored = pool
      .map((p) => ({ p, s: dist(FACES[p[0]].v, FACES[p[1]].v) - usagePenalty(p) }))
      .sort((x, y) => y.s - x.s);
    const top = scored.slice(0, Math.max(1, Math.floor(scored.length * 0.25)));
    return top[Math.floor(Math.random() * top.length)].p;
  }

  function pickExploit(pool) {
    // |P - 0.5| が最小 = 情報量最大のペア
    let best = null;
    let bestScore = Infinity;
    for (const p of pool) {
      const prob = ENGINE.predict(FACES[p[0]].v, FACES[p[1]].v);
      const s = Math.abs(prob - 0.5) + usagePenalty(p);
      if (s < bestScore) {
        bestScore = s;
        best = p;
      }
    }
    return best;
  }

  return {
    reset() {
      usedPairs = new Set();
      faceUseCount = new Array(N_FACES).fill(0);
    },

    // round: 0始まりの出題番号。 [faceA, faceB] を返す
    next(round) {
      const unused = allUnusedPairs();
      const pool = sample(unused, CANDIDATE_SAMPLE);
      let pair;
      if (round < EXPLORE_ROUNDS || Math.random() < EPSILON) {
        pair = pickExplore(pool);
      } else {
        pair = pickExploit(pool);
      }
      usedPairs.add(pairKey(pair[0], pair[1]));
      faceUseCount[pair[0]]++;
      faceUseCount[pair[1]]++;
      // 左右はランダムに入れ替え（位置バイアス防止）
      if (Math.random() < 0.5) pair = [pair[1], pair[0]];
      return [FACES[pair[0]], FACES[pair[1]]];
    },
  };
})();
