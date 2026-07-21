/**
 * verbalize.js
 * 診断結果の言語化。
 * 1. serverless function (/api/verbalize) 経由で Claude API に生成を依頼
 * 2. 失敗時・静的ホスティング時はローカルのテンプレート生成にフォールバック
 */

const VERBALIZE = (() => {
  const API_TIMEOUT_MS = 12000;

  // ---- ローカルフォールバック用の語彙 ----
  // 軸×符号 → タイプ名の部品
  const NAME_PARTS = {
    eyeSize:    { neg: "切れ長",   pos: "ぱっちり" },
    eyeTilt:    { neg: "たれ目",   pos: "つり目" },
    faceLength: { neg: "丸顔",     pos: "面長" },
    maturity:   { neg: "童顔",     pos: "大人顔" },
    intensity:  { neg: "塩顔",     pos: "ソース顔" },
    sharpness:  { neg: "ソフト",   pos: "シャープ" },
    brow:       { neg: "細眉",     pos: "太眉" },
    lips:       { neg: "薄唇",     pos: "ふっくら唇" },
  };

  function topAxes(weights, n) {
    return weights
      .map((w, i) => ({ i, w, abs: Math.abs(w) }))
      .sort((a, b) => b.abs - a.abs)
      .slice(0, n);
  }

  function localResult(weights, consistency) {
    const tops = topAxes(weights, 3).filter((t) => t.abs > 0.05);
    let typeName = "オールラウンダー";
    let catchphrase = "顔のタイプにとらわれない自由な好み";
    let description =
      "20回の選択に特定の軸への強いこだわりは見られませんでした。顔の造形よりも、雰囲気や表情、その時のフィーリングで人を見ているタイプかもしれません。";

    if (tops.length >= 1) {
      const parts = tops.slice(0, 2).map((t) => {
        const meta = AXES[t.i];
        const dir = t.w > 0 ? "pos" : "neg";
        return NAME_PARTS[meta.key][dir];
      });
      typeName = parts.join("×") + "派";

      const featurePhrases = tops.map((t) => {
        const meta = AXES[t.i];
        return t.w > 0 ? meta.pos : meta.neg;
      });
      catchphrase = `「${featurePhrases[0]}」に心を奪われるタイプ`;
      description =
        `あなたの選択を分析すると、特に「${featurePhrases.join("」「")}」` +
        `といった特徴に強く惹かれる傾向がありました。` +
        (consistency >= 0.85
          ? "選択の一貫性が非常に高く、好みのタイプがはっきり確立されています。理想像が明確なぶん、一目惚れしやすいタイプかもしれません。"
          : consistency >= 0.65
            ? "好みの軸は持ちつつも、それ以外の要素にも柔軟に反応しています。タイプの枠を超えた出会いにも期待できそうです。"
            : "一方で選択にはゆらぎも見られ、顔の造形だけでなくその場の印象や雰囲気を重視している可能性があります。");
    }

    return {
      type_name: typeName,
      catchphrase,
      description,
      share_text: `私の好みの顔タイプは「${typeName}」でした！ #KaoType`,
    };
  }

  // ---- serverless function 経由の生成 ----
  async function apiResult(payload) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
    try {
      const res = await fetch("/api/verbalize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`api status ${res.status}`);
      const data = await res.json();
      if (!data.type_name || !data.description) throw new Error("invalid payload");
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    /**
     * @param {number[]} weights 重みベクトル w
     * @param {number[]} confidences 各軸の確信度
     * @param {string[][]} topFaceTags 上位3枚それぞれの特徴タグ
     * @param {number} consistency 一貫性スコア (0-1)
     */
    async generate(weights, confidences, topFaceTags, consistency) {
      const payload = {
        axes: AXES.map((a) => ({ label: a.label, neg: a.neg, pos: a.pos })),
        weights,
        confidences,
        topFaceTags,
        consistency,
      };
      try {
        return await apiResult(payload);
      } catch (_) {
        return localResult(weights, consistency);
      }
    },

    localResult,
  };
})();
