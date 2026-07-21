/**
 * engine.js
 * 選好推定エンジン: P(aを選ぶ) = σ(w · (a - b)) のロジスティック回帰。
 * データは最大20件なので、選択のたびに全履歴でリトレインする。
 * L2正則化 λ=0.1（データが少ないため必須）。
 */

const ENGINE = (() => {
  const LAMBDA = 0.1;     // L2正則化係数
  const LR = 0.3;         // 学習率
  const EPOCHS = 200;     // 全履歴エポック数（20件×200でも一瞬）

  let weights = new Array(N_AXES).fill(0);
  // history: { a: vector(選ばれた方), b: vector(選ばれなかった方) }
  let history = [];

  function sigmoid(z) {
    return 1 / (1 + Math.exp(-z));
  }

  function dot(w, x) {
    let s = 0;
    for (let i = 0; i < w.length; i++) s += w[i] * x[i];
    return s;
  }

  function diff(a, b) {
    return a.map((v, i) => v - b[i]);
  }

  // 全履歴で勾配降下（選ばれた方をy=1として d = a - b, 目標σ(w·d)=1）
  function retrain() {
    const w = new Array(N_AXES).fill(0);
    for (let ep = 0; ep < EPOCHS; ep++) {
      const grad = new Array(N_AXES).fill(0);
      for (const { a, b } of history) {
        const d = diff(a, b);
        const err = sigmoid(dot(w, d)) - 1; // y=1
        for (let i = 0; i < N_AXES; i++) grad[i] += err * d[i];
      }
      for (let i = 0; i < N_AXES; i++) {
        grad[i] = grad[i] / Math.max(1, history.length) + LAMBDA * w[i];
        w[i] -= LR * grad[i];
      }
    }
    weights = w;
  }

  return {
    reset() {
      weights = new Array(N_AXES).fill(0);
      history = [];
    },

    // chosen / rejected はどちらも属性ベクトル
    observe(chosen, rejected) {
      history.push({ a: chosen, b: rejected });
      retrain();
    },

    // 直前の1選択を取り消す
    undo() {
      if (history.length === 0) return;
      history.pop();
      retrain();
    },

    // P(aがbより好まれる)
    predict(a, b) {
      return sigmoid(dot(weights, diff(a, b)));
    },

    score(x) {
      return dot(weights, x);
    },

    getWeights() {
      return weights.slice();
    },

    setWeights(w) {
      weights = w.slice();
    },

    historyLength() {
      return history.length;
    },

    // 各軸の確信度: |w_i| / Σ|w|（重みゼロなら均等）
    confidences() {
      const abs = weights.map(Math.abs);
      const sum = abs.reduce((s, v) => s + v, 0);
      if (sum < 1e-9) return abs.map(() => 1 / N_AXES);
      return abs.map((v) => v / sum);
    },

    // 一貫性スコア: 最終的なwで各選択を正しく予測できた割合
    consistency() {
      if (history.length === 0) return 0;
      let ok = 0;
      for (const { a, b } of history) {
        if (this.predict(a, b) >= 0.5) ok++;
      }
      return ok / history.length;
    },
  };
})();
