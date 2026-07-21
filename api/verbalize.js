/**
 * /api/verbalize
 * 診断結果（重みベクトル・確信度・上位3枚の特徴タグ・一貫性スコア）を
 * Claude API に渡し、タイプ名と言語化テキストをJSON強制で生成する。
 * Vercel serverless function。環境変数 ANTHROPIC_API_KEY が必要。
 */

import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

const RESULT_SCHEMA = {
  type: "object",
  properties: {
    type_name: {
      type: "string",
      description: "キャッチーな好みタイプ名。10文字前後の日本語（例: 塩顔大人リップ派）",
    },
    catchphrase: {
      type: "string",
      description: "タイプを一言で表すキャッチコピー。30文字以内の日本語",
    },
    description: {
      type: "string",
      description: "診断結果の言語化。200〜300文字の日本語。断定しすぎず楽しく読める文体",
    },
    share_text: {
      type: "string",
      description: "SNSシェア用の短文。タイプ名とハッシュタグ #KaoType を含める",
    },
  },
  required: ["type_name", "catchphrase", "description", "share_text"],
  additionalProperties: false,
};

function buildPrompt({ axes, weights, confidences, topFaceTags, consistency }) {
  const axisLines = axes
    .map(
      (a, i) =>
        `- ${a.label}: 重み ${weights[i].toFixed(3)} / 確信度 ${(confidences[i] * 100).toFixed(0)}%` +
        `（負方向=${a.neg}, 正方向=${a.pos}）`
    )
    .join("\n");
  const faceLines = topFaceTags
    .map((tags, i) => `${i + 1}位: ${tags.length ? tags.join("、") : "特徴の偏りなし"}`)
    .join("\n");

  return `あなたは「好みの顔タイプ診断 KaoType」の結果生成AIです。
ユーザーが顔の二択比較を20回行い、ロジスティック回帰で推定した選好関数の結果が以下です。

## 8軸の重みベクトルと確信度
重みが正なら正方向の特徴を、負なら負方向の特徴を好む傾向です。絶対値が大きい軸ほど強いこだわりです。
${axisLines}

## 選好スコア上位3枚の顔の特徴タグ
${faceLines}

## 一貫性スコア
${(consistency * 100).toFixed(0)}%（最終的な選好関数で本人の選択を再現できた割合。高いほど好みがブレていない）

この結果をもとに、診断結果を生成してください。
- 確信度の高い上位2〜3軸を中心に言語化し、重みの小さい軸には触れない
- 一貫性スコアの高低（85%以上=好みが確立 / 65%未満=雰囲気重視のゆらぎあり）にも一言触れる
- 診断アプリらしい、ポジティブで楽しい文体。ただし誇張しすぎない`;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "method_not_allowed" });
    return;
  }

  const body = req.body ?? {};
  const { axes, weights, confidences, topFaceTags, consistency } = body;
  if (
    !Array.isArray(axes) ||
    !Array.isArray(weights) ||
    !Array.isArray(confidences) ||
    !Array.isArray(topFaceTags) ||
    axes.length !== weights.length ||
    typeof consistency !== "number"
  ) {
    res.status(400).json({ error: "invalid_request" });
    return;
  }

  try {
    const response = await client.messages.create({
      model: "claude-opus-4-8",
      max_tokens: 2048,
      output_config: {
        format: { type: "json_schema", schema: RESULT_SCHEMA },
      },
      messages: [
        {
          role: "user",
          content: buildPrompt({ axes, weights, confidences, topFaceTags, consistency }),
        },
      ],
    });

    const text = response.content.find((b) => b.type === "text")?.text ?? "";
    res.status(200).json(JSON.parse(text));
  } catch (err) {
    console.error("verbalize failed:", err);
    res.status(502).json({ error: "generation_failed" });
  }
}
