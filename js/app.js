/**
 * app.js
 * 画面フローと操作。導入 → 20問の二択 → 分析 → 結果 → シェア。
 */

(() => {
  const TOTAL_ROUNDS = 20;

  const screens = {
    intro: document.getElementById("screen-intro"),
    quiz: document.getElementById("screen-quiz"),
    loading: document.getElementById("screen-loading"),
    result: document.getElementById("screen-result"),
  };

  const el = {
    start: document.getElementById("btn-start"),
    left: document.getElementById("face-left"),
    right: document.getElementById("face-right"),
    undo: document.getElementById("btn-undo"),
    fill: document.getElementById("progress-fill"),
    label: document.getElementById("progress-label"),
    typeName: document.getElementById("result-type-name"),
    catchphrase: document.getElementById("result-catchphrase"),
    description: document.getElementById("result-description"),
    topFaces: document.getElementById("result-top-faces"),
    axes: document.getElementById("result-axes"),
    consistency: document.getElementById("result-consistency"),
    share: document.getElementById("btn-share"),
    retry: document.getElementById("btn-retry"),
    shareFeedback: document.getElementById("share-feedback"),
  };

  let round = 0;               // 回答済みの数
  let currentPair = null;      // [faceLeft, faceRight]
  let prevPair = null;         // やり直し用（直前の1問のみ）
  let lastResult = null;
  let busy = false;

  function show(name) {
    Object.values(screens).forEach((s) => s.classList.remove("active"));
    screens[name].classList.add("active");
  }

  function updateProgress() {
    const n = Math.min(round + 1, TOTAL_ROUNDS);
    el.label.textContent = `${n} / ${TOTAL_ROUNDS}`;
    el.fill.style.width = `${(round / TOTAL_ROUNDS) * 100}%`;
  }

  function renderPair() {
    el.left.innerHTML = faceToSVG(currentPair[0]);
    el.right.innerHTML = faceToSVG(currentPair[1]);
    el.left.classList.remove("chosen");
    el.right.classList.remove("chosen");
    el.undo.disabled = prevPair === null;
    updateProgress();
  }

  function nextQuestion() {
    currentPair = PAIRS.next(round);
    renderPair();
  }

  function choose(side) {
    if (busy) return;
    busy = true;
    const chosen = side === "left" ? currentPair[0] : currentPair[1];
    const rejected = side === "left" ? currentPair[1] : currentPair[0];
    (side === "left" ? el.left : el.right).classList.add("chosen");

    ENGINE.observe(chosen.v, rejected.v);
    prevPair = currentPair;
    round++;

    setTimeout(() => {
      busy = false;
      if (round >= TOTAL_ROUNDS) {
        finish();
      } else {
        nextQuestion();
      }
    }, 180);
  }

  function undo() {
    if (prevPair === null || busy) return;
    ENGINE.undo();
    round--;
    currentPair = prevPair;
    prevPair = null; // やり直しは直前の1選択のみ
    renderPair();
  }

  async function finish() {
    show("loading");

    const weights = ENGINE.getWeights();
    const confidences = ENGINE.confidences();
    const consistency = ENGINE.consistency();

    // 選好スコア上位3枚
    const ranked = FACES
      .map((f) => ({ f, s: ENGINE.score(f.v) }))
      .sort((a, b) => b.s - a.s)
      .slice(0, 3);
    const topFaceTags = ranked.map((r) => faceTags(r.f));

    const result = await VERBALIZE.generate(weights, confidences, topFaceTags, consistency);
    lastResult = { ...result, weights, consistency };

    renderResult(result, ranked, confidences, consistency);
    show("result");
  }

  function renderResult(result, ranked, confidences, consistency) {
    el.typeName.textContent = result.type_name;
    el.catchphrase.textContent = result.catchphrase || "";
    el.description.textContent = result.description;

    el.topFaces.innerHTML = ranked
      .map(
        (r, i) => `
        <div class="top-face ${i === 0 ? "first" : ""}">
          <div class="rank">${i + 1}位</div>
          <div class="frame">${faceToSVG(r.f)}</div>
        </div>`
      )
      .join("");

    // 確信度上位4軸を表示
    const weights = ENGINE.getWeights();
    const order = confidences
      .map((c, i) => ({ c, i }))
      .sort((a, b) => b.c - a.c)
      .slice(0, 4);
    const maxC = Math.max(...confidences, 1e-9);
    el.axes.innerHTML = order
      .map(({ c, i }) => {
        const meta = AXES[i];
        const pref = Math.abs(weights[i]) < 0.05 ? "こだわりなし" : weights[i] > 0 ? meta.pos : meta.neg;
        return `
        <div class="axis-row">
          <div class="axis-label">
            <span>${meta.label}</span>
            <span class="axis-pref">${pref}</span>
          </div>
          <div class="axis-bar"><div style="width:${Math.round((c / maxC) * 100)}%"></div></div>
        </div>`;
      })
      .join("");

    el.consistency.textContent = `${Math.round(consistency * 100)}%`;
  }

  async function share() {
    if (!lastResult) return;
    const text =
      lastResult.share_text ||
      `私の好みの顔タイプは「${lastResult.type_name}」でした！ #KaoType`;
    const url = location.origin + location.pathname;

    try {
      if (navigator.share) {
        await navigator.share({ title: "KaoType 診断結果", text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      el.shareFeedback.textContent = "結果をコピーしました！SNSに貼り付けてシェアできます";
    } catch (_) {
      /* シェアキャンセル等は無視 */
    }
  }

  function restart() {
    ENGINE.reset();
    PAIRS.reset();
    round = 0;
    prevPair = null;
    lastResult = null;
    el.shareFeedback.textContent = "";
    nextQuestion();
    show("quiz");
  }

  // ---- イベント ----
  el.start.addEventListener("click", restart);
  el.retry.addEventListener("click", restart);
  el.left.addEventListener("click", () => choose("left"));
  el.right.addEventListener("click", () => choose("right"));
  el.undo.addEventListener("click", undo);
  el.share.addEventListener("click", share);
})();
