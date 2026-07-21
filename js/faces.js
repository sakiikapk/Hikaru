/**
 * faces.js
 * 8次元属性ベクトルを持つ顔データセットと、ベクトルからSVG顔イラストを
 * 手続き生成するレンダラ。属性ベクトルが描画パラメータそのものなので、
 * 各顔のベクトルは正確なground truthになる。
 */

const AXES = [
  { key: "eyeSize",    label: "目の大きさ",     neg: "切れ長で控えめな目元", pos: "ぱっちりとした大きな瞳" },
  { key: "eyeTilt",    label: "目の形",         neg: "やさしいたれ目",       pos: "凛としたつり目" },
  { key: "faceLength", label: "輪郭",           neg: "ふんわり丸顔",         pos: "すっきり面長" },
  { key: "maturity",   label: "印象年齢",       neg: "あどけない童顔",       pos: "落ち着いた大人顔" },
  { key: "intensity",  label: "顔の濃さ",       neg: "あっさり塩顔",         pos: "はっきりソース顔" },
  { key: "sharpness",  label: "フェイスライン", neg: "やわらかな丸みライン", pos: "シャープなライン" },
  { key: "brow",       label: "眉",             neg: "繊細な細眉",           pos: "意志の強い太眉" },
  { key: "lips",       label: "唇",             neg: "上品な薄い唇",         pos: "ふっくらした唇" },
];
const N_AXES = AXES.length;
const N_FACES = 48;

// 固定シードPRNG（mulberry32）。データセットとIDを常に同一に保つ。
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 属性空間をまんべんなくカバーするようにベクトルを生成
function generateFaces() {
  const rand = mulberry32(20260721);
  const faces = [];
  for (let i = 0; i < N_FACES; i++) {
    const v = [];
    for (let a = 0; a < N_AXES; a++) {
      // 層化サンプリング: 顔インデックスで区間をずらして偏りを防ぐ
      const stratum = ((i * 7 + a * 13) % 8) / 8;
      v.push(Math.round(((stratum + rand() / 8) * 2 - 1) * 100) / 100);
    }
    // 見た目のバリエーション（選好モデルには含めない装飾パラメータ）
    faces.push({
      id: i,
      v,
      hair: Math.floor(rand() * 3),          // 0:ショート 1:ミディアム 2:ロング
      hairColor: Math.floor(rand() * 4),
      skin: Math.floor(rand() * 3),
    });
  }
  return faces;
}

const FACES = generateFaces();

// ---------- SVGレンダラ ----------

const SKIN = ["#f7dcc8", "#f2cdb0", "#e8bd9d"];
const SKIN_SHADE = ["#e9c3a8", "#e2b593", "#d4a683"];
const HAIR_COLORS = ["#4a3628", "#2e2622", "#6b4a33", "#584038"];

function faceToSVG(face, opts = {}) {
  const [eyeSize, eyeTilt, faceLength, maturity, intensity, sharpness, brow, lips] = face.v;
  const skin = SKIN[face.skin];
  const skinShade = SKIN_SHADE[face.skin];
  const hairC = HAIR_COLORS[face.hairColor];
  // 顔の濃さ: 線の濃さ・まつげ・彫りに反映
  const inkA = 0.55 + 0.35 * (intensity + 1) / 2;
  const lineC = `rgba(58,42,35,${inkA.toFixed(2)})`;

  const cx = 100;
  const cy = 118;
  // 輪郭: 丸顔=幅広短め / 面長=細長
  const fw = 58 - 8 * faceLength;            // 顔の半幅
  const fh = 66 + 12 * faceLength;           // あご下までの高さ
  const topH = 62 + 6 * faceLength;          // 頭頂までの高さ
  // フェイスライン: ソフト=丸いあご / シャープ=尖ったあご
  const chinW = 26 - 11 * sharpness;
  const cheekY = cy + fh * 0.42;

  const facePath = [
    `M ${cx - fw} ${cy}`,
    `A ${fw} ${topH} 0 0 1 ${cx + fw} ${cy}`,
    `C ${cx + fw} ${cheekY - cy + cy} ${cx + chinW} ${cy + fh} ${cx} ${cy + fh}`,
    `C ${cx - chinW} ${cy + fh} ${cx - fw} ${cheekY - cy + cy} ${cx - fw} ${cy}`,
    "Z",
  ].join(" ");

  // 目: 童顔ほど大きく低め、大人顔ほど細く高め
  const eyeY = cy + 6 - 3 * maturity;
  const eyeDX = fw * 0.48;
  const erx = 9 + 3.5 * eyeSize - 1.0 * maturity;
  const ery = 6 + 2.6 * eyeSize - 0.9 * maturity;
  const tiltDeg = 9 * eyeTilt;

  // 眉
  const browY = eyeY - ery - 9 - 2 * maturity;
  const browTh = 2.2 + 2.2 * ((brow + 1) / 2) + 1.2 * ((intensity + 1) / 2);
  const browLen = 22 + 6 * eyeSize;
  const browTilt = 5 * eyeTilt;

  // 唇
  const mouthY = cy + fh * 0.62;
  const mouthW = 17 + 4 * (lips + 1) / 2;
  const lipFull = 2.5 + 4.5 * ((lips + 1) / 2);

  // 頬の赤み: 童顔ほど強い
  const blushA = Math.max(0, 0.28 - 0.18 * maturity);

  const eye = (side) => {
    const ex = cx + side * eyeDX;
    const rot = side * tiltDeg;
    const lashW = 1.4 + 1.4 * ((intensity + 1) / 2);
    return `
      <g transform="rotate(${rot} ${ex} ${eyeY})">
        <ellipse cx="${ex}" cy="${eyeY}" rx="${erx}" ry="${ery}" fill="#fff" stroke="${lineC}" stroke-width="${lashW}"/>
        <circle cx="${ex}" cy="${eyeY}" r="${Math.min(erx, ery) * 0.78}" fill="#3a2c26"/>
        <circle cx="${ex + erx * 0.22}" cy="${eyeY - ery * 0.3}" r="${Math.min(erx, ery) * 0.24}" fill="#fff"/>
        <path d="M ${ex - erx} ${eyeY - ery * 0.55} Q ${ex} ${eyeY - ery * 1.5} ${ex + erx} ${eyeY - ery * 0.55}"
              fill="none" stroke="${lineC}" stroke-width="${lashW * 1.15}" stroke-linecap="round"/>
      </g>`;
  };

  const browEl = (side) => {
    const bx = cx + side * eyeDX;
    const rot = side * (tiltDeg * 0.7 + browTilt * 0.3);
    return `
      <g transform="rotate(${rot} ${bx} ${browY})">
        <path d="M ${bx - browLen / 2} ${browY + 1.5} Q ${bx} ${browY - 3} ${bx + browLen / 2} ${browY + 1}"
              fill="none" stroke="${lineC}" stroke-width="${browTh}" stroke-linecap="round"/>
      </g>`;
  };

  // 髪
  let hairBack = "";
  let hairFront = "";
  const hairTop = cy - topH;
  if (face.hair === 2) {
    hairBack = `<path d="M ${cx - fw - 12} ${cy + 4} Q ${cx - fw - 16} ${cy + fh + 55} ${cx - fw + 6} ${cy + fh + 62}
      L ${cx + fw - 6} ${cy + fh + 62} Q ${cx + fw + 16} ${cy + fh + 55} ${cx + fw + 12} ${cy + 4}
      Q ${cx + fw + 8} ${hairTop - 14} ${cx} ${hairTop - 16} Q ${cx - fw - 8} ${hairTop - 14} ${cx - fw - 12} ${cy + 4} Z" fill="${hairC}"/>`;
  } else if (face.hair === 1) {
    hairBack = `<path d="M ${cx - fw - 10} ${cy} Q ${cx - fw - 14} ${cy + 42} ${cx - fw + 2} ${cy + 52}
      L ${cx + fw - 2} ${cy + 52} Q ${cx + fw + 14} ${cy + 42} ${cx + fw + 10} ${cy}
      Q ${cx + fw + 6} ${hairTop - 12} ${cx} ${hairTop - 14} Q ${cx - fw - 6} ${hairTop - 12} ${cx - fw - 10} ${cy} Z" fill="${hairC}"/>`;
  } else {
    hairBack = `<path d="M ${cx - fw - 7} ${cy + 8} Q ${cx - fw - 9} ${hairTop - 10} ${cx} ${hairTop - 12}
      Q ${cx + fw + 9} ${hairTop - 10} ${cx + fw + 7} ${cy + 8}
      Q ${cx + fw - 2} ${cy - 14} ${cx} ${cy - 18} Q ${cx - fw + 2} ${cy - 14} ${cx - fw - 7} ${cy + 8} Z" fill="${hairC}"/>`;
  }
  // 前髪
  const fringeY = hairTop + 18;
  hairFront = `<path d="M ${cx - fw + 2} ${cy - 8}
    Q ${cx - fw + 4} ${fringeY} ${cx - fw * 0.4} ${fringeY + 6}
    Q ${cx - fw * 0.1} ${fringeY - 4} ${cx + fw * 0.25} ${fringeY + 5}
    Q ${cx + fw * 0.6} ${fringeY - 2} ${cx + fw - 2} ${cy - 8}
    Q ${cx + fw * 0.6} ${hairTop - 4} ${cx} ${hairTop - 2}
    Q ${cx - fw * 0.6} ${hairTop - 4} ${cx - fw + 2} ${cy - 8} Z" fill="${hairC}"/>`;

  // 鼻: 大人顔・ソース顔ほどはっきり
  const noseY = cy + fh * 0.38;
  const noseLen = 7 + 3 * ((maturity + 1) / 2);
  const nose = `<path d="M ${cx + 1} ${noseY - noseLen} Q ${cx + 4} ${noseY} ${cx - 1} ${noseY + 1.5}"
    fill="none" stroke="${skinShade}" stroke-width="${2 + intensity}" stroke-linecap="round"/>`;

  // 口
  const mouth = `
    <path d="M ${cx - mouthW} ${mouthY} Q ${cx} ${mouthY - lipFull * 0.7} ${cx + mouthW} ${mouthY}
             Q ${cx} ${mouthY + lipFull * 1.6} ${cx - mouthW} ${mouthY} Z"
          fill="#e08a80" stroke="rgba(58,42,35,0.25)" stroke-width="0.8"/>`;

  const blush = blushA > 0.02 ? `
    <ellipse cx="${cx - eyeDX}" cy="${eyeY + 16}" rx="9" ry="5" fill="rgba(240,140,120,${blushA.toFixed(2)})"/>
    <ellipse cx="${cx + eyeDX}" cy="${eyeY + 16}" rx="9" ry="5" fill="rgba(240,140,120,${blushA.toFixed(2)})"/>` : "";

  const size = opts.size ? `width="${opts.size}" height="${opts.size * 1.2}"` : "";
  return `<svg viewBox="0 0 200 240" ${size} xmlns="http://www.w3.org/2000/svg" role="img">
    ${hairBack}
    <path d="${facePath}" fill="${skin}" stroke="${skinShade}" stroke-width="1.5"/>
    ${blush}
    ${browEl(-1)}${browEl(1)}
    ${eye(-1)}${eye(1)}
    ${nose}
    ${mouth}
    ${hairFront}
  </svg>`;
}

// 顔の特徴タグ（|値| >= 0.4 の軸を言語化） — API・フォールバック文生成用
function faceTags(face) {
  const tags = [];
  face.v.forEach((val, i) => {
    if (Math.abs(val) >= 0.4) tags.push(val > 0 ? AXES[i].pos : AXES[i].neg);
  });
  return tags;
}
