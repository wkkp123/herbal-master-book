(() => {
  const RAW_MASTER = window.MASTER_DATA || {};
  const DATA = {
    herbs: Array.isArray(RAW_MASTER.herbs) ? RAW_MASTER.herbs : [],
    hdiff: Array.isArray(window.HERB_DIFF_GROUPS) ? window.HERB_DIFF_GROUPS : [],
    formulas: Array.isArray(RAW_MASTER.formulas) ? RAW_MASTER.formulas : [],
    yeogu: Array.isArray(window.YEOGU_FORMULAS) ? window.YEOGU_FORMULAS : [],
    fdiff: Array.isArray(window.FORMULA_DIFF_GROUPS) ? window.FORMULA_DIFF_GROUPS : [],
    fmnem: Array.isArray(window.FORMULA_MNEMONICS) ? window.FORMULA_MNEMONICS : [],
    poje: Array.isArray(RAW_MASTER.poje) ? RAW_MASTER.poje : [],
    theory: Array.isArray(RAW_MASTER.theory) ? RAW_MASTER.theory : [],
    categoryGuides: (RAW_MASTER.categoryGuides && typeof RAW_MASTER.categoryGuides === "object")
      ? RAW_MASTER.categoryGuides
      : {},
  };

  const STORAGE_KEY = "hanui_master_state_v1";
  const defaultState = {
    checks: {}, // { itemId: [1, 2] }
    memos: {},  // { itemId: "메모" }
    highlights: {}, // { itemId: [{ id, start, end, color }] }
    labels: { 1: "체크 1", 2: "체크 2", 3: "체크 3" },
  };

  let saved = loadState();
  let currentTab = "herbs";
  let currentCat = "ALL";
  let currentChkFilter = "all";
  let currentHlFilter = "all";
  let currentQuery = "";
  let currentSort = "order";
  let peekHistory = [];

  const $ = (id) => document.getElementById(id);

  function cloneDefaultState() {
    return {
      checks: {},
      memos: {},
      highlights: {},
      labels: { ...defaultState.labels },
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return cloneDefaultState();
      const parsed = JSON.parse(raw);
      return {
        checks: parsed && typeof parsed.checks === "object" ? parsed.checks : {},
        memos: parsed && typeof parsed.memos === "object" ? parsed.memos : {},
        highlights: parsed && typeof parsed.highlights === "object" ? parsed.highlights : {},
        labels: {
          ...defaultState.labels,
          ...((parsed && parsed.labels) || {}),
        },
      };
    } catch {
      return cloneDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // 저장소 용량 초과 등 예외 무시
    }
    updateCounts();
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function stripTags(html) {
    return String(html || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function resolveImageSrc(src, category) {
    const raw = String(src || "").trim();
    if (!raw) return "";
    if (/^(https?:|data:|\/)/i.test(raw)) return raw;
    if (/^(extracted_anki|assets)\//i.test(raw)) {
      return raw
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
    }
    const cleanName = raw.split("/").pop();
    const folder = encodeURIComponent(category || "");
    return folder
      ? `extracted_anki/images/${folder}/${encodeURIComponent(cleanName)}`
      : `extracted_anki/images/${encodeURIComponent(cleanName)}`;
  }

  function sanitizeContentHtml(html) {
    return String(html || "").replace(/<img[^>]*>/gi, "");
  }

  function getItemTitle(item) {
    return (item && (item.name || item.title)) || "이름 없음";
  }

  function getAllItems() {
    return [...DATA.herbs, ...DATA.hdiff, ...DATA.formulas, ...DATA.yeogu, ...DATA.fdiff, ...DATA.fmnem, ...DATA.poje, ...DATA.theory];
  }

  function findItemById(id) {
    return getAllItems().find((x) => x.id === id) || null;
  }

  function findHerbByName(name) {
    if (!name) return null;
    return (
      DATA.herbs.find((h) => h.name === name) ||
      DATA.herbs.find((h) => h.name && name.endsWith(h.name)) ||
      null
    );
  }

  function findFormulaByName(name) {
    if (!name) return null;
    const norm = (s) =>
      String(s || "")
        .replace(/\[[^\]]*\]|\([^)]*\)/g, "")
        .replace(/\s+/g, "")
        .replace(/룡/g, "용")
        .replace(/령/g, "영")
        .replace(/모단/g, "목단");
    const target = norm(name);
    const alias = target === "향소산" ? "향유산" : target;
    const matchIn = (arr) =>
      arr.find((f) => {
        if (norm(f.name) === target || norm(f.name) === alias) return true;
        if (Array.isArray(f.altNames) && f.altNames.some((a) => norm(a) === target)) return true;
        return false;
      });
    return matchIn(DATA.yeogu) || matchIn(DATA.formulas) || matchIn(DATA.fmnem) || null;
  }

  function getChecks(id) {
    const arr = saved.checks[id];
    return Array.isArray(arr) ? arr : [];
  }

  function toggleCheck(id, num) {
    const set = new Set(getChecks(id));
    if (set.has(num)) set.delete(num);
    else set.add(num);
    const next = [...set].sort((a, b) => a - b);
    if (next.length) saved.checks[id] = next;
    else delete saved.checks[id];
    saveState();
    render();
  }

  function updateCounts() {
    if ($("countHerbs")) $("countHerbs").textContent = DATA.herbs.length;
    if ($("countHdiff")) $("countHdiff").textContent = DATA.hdiff.length;
    if ($("countFormulas")) $("countFormulas").textContent = DATA.formulas.length;
    if ($("countYeogu")) $("countYeogu").textContent = DATA.yeogu.length;
    if ($("countFdiff")) $("countFdiff").textContent = DATA.fdiff.length;
    if ($("countFmnem")) $("countFmnem").textContent = DATA.fmnem.length;
    if ($("countTheory")) $("countTheory").textContent = DATA.poje.length + DATA.theory.length;

    let c1 = 0,
      c2 = 0,
      c3 = 0,
      any = 0;
    for (const arr of Object.values(saved.checks)) {
      if (!Array.isArray(arr) || !arr.length) continue;
      any++;
      if (arr.includes(1)) c1++;
      if (arr.includes(2)) c2++;
      if (arr.includes(3)) c3++;
    }

    if ($("countChecked")) $("countChecked").textContent = any;
    if ($("filterCnt1")) $("filterCnt1").textContent = c1;
    if ($("filterCnt2")) $("filterCnt2").textContent = c2;
    if ($("filterCnt3")) $("filterCnt3").textContent = c3;
    let hlAny = 0, h1 = 0, h2 = 0, h3 = 0;
    for (const [id, arr] of Object.entries(saved.highlights || {})) {
      if (!arr || !arr.length) continue;
      hlAny++;
      const cols = new Set(arr.map((h) => h.color));
      if (cols.has(1)) h1++;
      if (cols.has(2)) h2++;
      if (cols.has(3)) h3++;
    }
    if ($("countHighlighted")) $("countHighlighted").textContent = hlAny;
    if ($("hlFilterCnt1")) $("hlFilterCnt1").textContent = h1;
    if ($("hlFilterCnt2")) $("hlFilterCnt2").textContent = h2;
    if ($("hlFilterCnt3")) $("hlFilterCnt3").textContent = h3;

    if ($("statsSubtitle")) {
      $("statsSubtitle").textContent =
        `본초 ${DATA.herbs.length} · 방제 ${DATA.formulas.length} · 포제 ${DATA.poje.length} · 총론 ${DATA.theory.length}`;
    }

    [1, 2, 3].forEach((n) => {
      document.querySelectorAll(`[data-label-for="${n}"]`).forEach((el) => {
        el.textContent = saved.labels[n] || `체크 ${n}`;
      });
    });
  }

  function getHighlightColors(id) {
    const arr = (saved.highlights && saved.highlights[id]) || [];
    return new Set(arr.map((h) => h.color));
  }

  function getBaseList() {
    if (currentTab === "herbs") return DATA.herbs;
    if (currentTab === "hdiff") return DATA.hdiff;
    if (currentTab === "formulas") return DATA.formulas;
    if (currentTab === "yeogu") return DATA.yeogu;
    if (currentTab === "fdiff") return DATA.fdiff;
    if (currentTab === "fmnem") return DATA.fmnem;
    if (currentTab === "theory") return [...DATA.poje, ...DATA.theory];
    if (currentTab === "checked") {
      return getAllItems().filter((x) => getChecks(x.id).length > 0);
    }
    if (currentTab === "highlighted") {
      return getAllItems().filter((x) => getHighlightColors(x.id).size > 0);
    }
    return [];
  }

  function renderSidebar() {
    const listEl = $("categoryList");
    if (!listEl) return;
    const base = getBaseList();
    const catCounts = new Map();

    base.forEach((item) => {
      const cat = item.category || "기타";
      catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
    });

    const rows = [
      `<button class="cat-item ${currentCat === "ALL" ? "active" : ""}" data-cat="ALL">
        <span>전체 보기</span><span class="cat-badge">${base.length}</span>
      </button>`,
      ...[...catCounts.entries()].map(
        ([cat, cnt]) => `
        <button class="cat-item ${currentCat === cat ? "active" : ""}" data-cat="${escapeHtml(cat)}">
          <span>${escapeHtml(cat)}</span><span class="cat-badge">${cnt}</span>
        </button>`
      ),
    ];

    listEl.innerHTML = rows.join("");
    listEl.querySelectorAll(".cat-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentCat = btn.dataset.cat;
        render();
      });
    });
  }

  function filterAndSort(items) {
    const q = currentQuery.toLowerCase();
    let out = items.filter((item) => {
      if (currentCat !== "ALL" && (item.category || "기타") !== currentCat) return false;

      const chks = getChecks(item.id);
      if (currentChkFilter === "1" && !chks.includes(1)) return false;
      if (currentChkFilter === "2" && !chks.includes(2)) return false;
      if (currentChkFilter === "3" && !chks.includes(3)) return false;
      if (currentChkFilter === "any" && chks.length === 0) return false;
      if (currentChkFilter === "none" && chks.length > 0) return false;

      if (currentHlFilter !== "all") {
        if (!getHighlightColors(item.id).has(Number(currentHlFilter))) return false;
      }

      if (q) {
        const hay = [
          getItemTitle(item),
          item.hanja || "",
          item.category || "",
          item.subcat || "",
          item.propertyMeridian || "",
          item.efficacyCore || "",
          item.cautionDiff || "",
          item.common || "",
          item.axis || "",
          (item.rows || []).map((r, idx) => `${r.trigger} ${r.herb || ""} ${r.formula || ""} ${r.tip || ""} ${saved.memos[`${item.id}__r${idx}`] || ""}`).join(" "),
          item.efficacy || "",
          item.efficacyKo || "",
          item.efficacyMnem || "",
          item.composition || "",
          item.features || "",
          item.explanation || "",
          (item.altNames || []).join(" "),
          (item.herbs || []).map((h) => `${h.name} ${h.baseName} ${h.hanja || ""}`).join(" "),
          (item.mnemonics || []).map((m) => m.text).join(" "),
          stripTags(item.contentHtml || ""),
          stripTags(item.extraHtml || ""),
          stripTags(item.rawHtml || ""),
          saved.memos[item.id] || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (currentSort === "name") {
      out = [...out].sort((a, b) => getItemTitle(a).localeCompare(getItemTitle(b), "ko"));
    } else if (currentSort === "formulas_desc") {
      out = [...out].sort((a, b) => ((b.formulas || []).length) - ((a.formulas || []).length));
    } else if (currentSort === "checked_first") {
      out = [...out].sort((a, b) => getChecks(b.id).length - getChecks(a.id).length);
    }
    return out;
  }

  function renderImagesAccordion(images, category) {
    if (!Array.isArray(images) || !images.length) return "";
    const resolved = images
      .map((src) => resolveImageSrc(src, category))
      .filter(Boolean);
    if (!resolved.length) return "";

    return `
      <details class="orig-img-details" open>
        <summary>원본 이미지 (${resolved.length}장 · 클릭 시 확대)</summary>
        <div class="orig-img-grid">
          ${resolved
            .map(
              (src) =>
                `<img src="${escapeHtml(src)}" alt="원본 카드 이미지" title="클릭해서 크게 보기" loading="lazy" onerror="this.closest('.orig-img-details').insertAdjacentHTML('beforeend','<div class=&quot;img-err&quot;>이미지 로드 실패: ${escapeHtml(src)}</div>');this.remove();" />`
            )
            .join("")}
        </div>
      </details>
    `;
  }

  function renderCard(item) {
    const chks = getChecks(item.id);
    const memo = saved.memos[item.id] || "";
    const title = getItemTitle(item);
    const typeClass = `card-type-${item.type || "btheory"}`;
    const badgeClass =
      item.type === "herb"
        ? "badge-herb"
        : item.type === "formula"
        ? "badge-formula"
        : item.type === "fmnem"
        ? "badge-fmnem"
        : item.type === "poje"
        ? "badge-poje"
        : "badge-theory";

    const mnemHtml =
      item.mnemonics && item.mnemonics.length
        ? `<div class="mnemonic-box blindable-mnemonic">
            ${item.mnemonics
              .map(
                (m) => `
              <div class="mnemonic-item">
                <span class="mnemonic-tag ${
                  item.type === "formula" ? "tag-formula" : item.type === "poje" ? "tag-poje" : ""
                }">${escapeHtml(m.tag || "암기법")}</span>
                <div class="mnemonic-content">${escapeHtml(m.text || "")}</div>
              </div>
            `
              )
              .join("")}
          </div>`
        : "";

    let bodyHtml = "";
    if (item.efficacyCore || item.cautionDiff) {
      bodyHtml += `<div class="efficacy-box blindable-efficacy">
        ${
          item.efficacyCore
            ? `<div class="eff-core-row"><span class="eff-pill">효능·주치</span><div class="eff-core-text">${escapeHtml(item.efficacyCore).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</div></div>`
            : ""
        }
        ${
          item.cautionDiff
            ? `<div class="caution-row"><span class="caution-pill">주의·구분</span><div class="caution-text">${escapeHtml(item.cautionDiff).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</div></div>`
            : ""
        }
      </div>`;
    } else if (item.efficacy || item.efficacyKo || item.efficacyMnem) {
      bodyHtml += `<div class="efficacy-box blindable-efficacy">
        <div class="section-label">📌 효능·주치</div>
        ${item.efficacy ? `<div class="eff-hanja">${escapeHtml(item.efficacy)}</div>` : ""}
        ${item.efficacyKo ? `<div class="eff-ko">${escapeHtml(item.efficacyKo)}</div>` : ""}
        ${item.efficacyMnem ? `<div class="eff-mnem">💡 ${escapeHtml(item.efficacyMnem)}</div>` : ""}
      </div>`;
    }

    if (item.type === "herb") {
      const exactRevPoje = DATA.poje.filter((p) => p.targetHerb && p.targetHerb === item.name);
      const fwdPoje = DATA.poje.filter((p) => {
        if (p.targetHerb) return false;
        const txt = stripTags(p.contentHtml || "");
        return item.name.length >= 2 && new RegExp(`(?<![가-힣])${item.name}(?![가-힣])`).test(txt);
      });

      if (exactRevPoje.length || fwdPoje.length) {
        bodyHtml += `<div class="poje-box">
          <div class="section-label">🔥 관련 포제 개념</div>
          ${exactRevPoje
            .map(
              (p) => `
            <div class="poje-inline-detail rich-html blindable-efficacy">
              ${sanitizeContentHtml(p.contentHtml)}
            </div>
          `
            )
            .join("")}
          ${
            fwdPoje.length
              ? `<div class="chip-grid" style="${exactRevPoje.length ? "margin-top:8px;" : ""}">
                  ${fwdPoje
                    .map(
                      (p) => `
                    <button class="entity-chip chip-poje" data-peek-id="${escapeHtml(p.id)}">
                      ${escapeHtml(p.title || "포제 항목")}
                    </button>
                  `
                    )
                    .join("")}
                </div>`
              : ""
          }
        </div>`;
      }

      const grouped = new Map();
      (item.formulas || []).forEach((f) => {
        const key = f.isProcessed ? `${f.usedAs} (포제)` : `${f.usedAs} (생용/기본)`;
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(f);
      });
      if (grouped.size) {
        bodyHtml += `<div class="formula-link-box">
          <div class="section-label">🔗 이 약재가 들어가는 처방 (포제 형태별 · ${(item.formulas || []).length}방)</div>
          ${[...grouped.entries()]
            .map(
              ([k, list]) => `
            <div class="form-group-row">
              <span class="form-type-label ${k.includes("포제") ? "processed" : ""}">${escapeHtml(k)}</span>
              <div class="chip-grid">
                ${list
                  .map(
                    (f) => `
                  <button class="entity-chip chip-formula" data-peek-id="${escapeHtml(f.id)}">
                    ${escapeHtml(f.name)}
                  </button>
                `
                  )
                  .join("")}
              </div>
            </div>
          `
            )
            .join("")}
        </div>`;
      }

      if (item.rawHtml && !item.efficacyCore && !item.efficacy && !item.efficacyKo) {
        const cleanRawHtml = sanitizeContentHtml(item.rawHtml);
        bodyHtml += `<div class="section-block rich-html blindable-efficacy">${cleanRawHtml}</div>`;
      }
    } else if (item.type === "formula") {
      if (item.herbs && item.herbs.length) {
        bodyHtml += `<div class="section-block">
          <div class="section-label">🌿 구성약재 (클릭하면 미니 카드 열림)</div>
          <div class="chip-grid">
            ${item.herbs
              .map(
                (h) => `
              <button class="entity-chip chip-herb ${h.isProcessed ? "is-processed" : ""}"
                data-peek-herb="${escapeHtml(h.baseName)}"
                data-used-as="${escapeHtml(h.name)}">
                ${escapeHtml(h.name)} <span class="chip-sub">${escapeHtml(h.hanja || "")}</span>
              </button>
            `
              )
              .join("")}
          </div>
        </div>`;
      }
      const cleanContentHtml = sanitizeContentHtml(item.contentHtml);
      bodyHtml += `<div class="section-block rich-html blindable-efficacy">${cleanContentHtml}</div>`;
      if (item.extraHtml && item.extraHtml.trim()) {
        const cleanExtra = sanitizeContentHtml(item.extraHtml);
        bodyHtml += `
          <details class="extra-exam-details">
            <summary>📖 국시 기출 해설 · 주치 · 용법 보기</summary>
            <div class="extra-exam-body rich-html blindable-efficacy">${cleanExtra}</div>
          </details>
        `;
      }
    } else if (item.type === "hdiff") {
      bodyHtml += `
        <div class="hdiff-banner">
          ${item.common ? `<div class="hdiff-common">${escapeHtml(item.common)}</div>` : ""}
          ${item.axis ? `<div class="hdiff-axis">🧭 ${escapeHtml(item.axis)}</div>` : ""}
        </div>
        <div class="hdiff-table-wrap">
          <table class="hdiff-table">
            <thead>
              <tr>
                <th>이게 있으면 (결정적 특징 · 주치)</th>
                <th class="hdiff-arrow-th"></th>
                <th>약재</th>
                <th>감별 · 함정 팁</th>
              </tr>
            </thead>
            <tbody>
              ${(item.rows || [])
                .map((r, idx) => {
                  const hObj = findHerbByName(r.herb);
                  const hj = hObj && hObj.hanja ? hObj.hanja : "";
                  const rKey = `${item.id}__r${idx}`;
                  const rMemo = saved.memos[rKey] || "";
                  return `
                    <tr>
                      <td class="hdiff-trigger blindable-efficacy">${escapeHtml(r.trigger)}</td>
                      <td class="hdiff-arrow">→</td>
                      <td class="hdiff-herb-cell">
                        <button class="entity-chip chip-herb blindable-title"
                          data-peek-herb="${escapeHtml(r.herb)}"
                          data-used-as="${escapeHtml(r.herb)} (${escapeHtml(item.title)})">
                          ${escapeHtml(r.herb)}${hj ? ` <span class="chip-sub">${escapeHtml(hj)}</span>` : ""}
                        </button>
                      </td>
                      <td class="hdiff-tip blindable-efficacy">${escapeHtml(r.tip || "")}<button class="row-memo-btn ${rMemo ? "has-memo" : ""}" data-row-memo-toggle="${escapeHtml(rKey)}" title="${escapeHtml(r.herb)} 미니메모">📝</button><div class="row-memo-preview ${rMemo ? "" : "hidden"}" data-row-memo-preview="${escapeHtml(rKey)}" data-row-memo-toggle="${escapeHtml(rKey)}" title="클릭해서 미니메모 수정">📝 ${escapeHtml(rMemo)}</div></td>
                    </tr><tr class="row-memo-tr hidden" data-row-memo-box="${escapeHtml(rKey)}"><td colspan="4"><div class="row-memo-editor"><span class="row-memo-label">📝 ${escapeHtml(r.herb)} 미니메모</span><textarea class="row-memo-textarea" data-row-memo-input="${escapeHtml(rKey)}" placeholder="${escapeHtml(r.herb)}에 대한 한줄 메모·헷갈리는 포인트를 적어두세요...">${escapeHtml(rMemo)}</textarea></div></td></tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      `;
    } else if (item.type === "fdiff") {
      bodyHtml += `
        <div class="hdiff-banner fdiff-banner">
          ${item.common ? `<div class="hdiff-common fdiff-common">${escapeHtml(item.common)}</div>` : ""}
          ${item.axis ? `<div class="hdiff-axis">🧭 ${escapeHtml(item.axis)}</div>` : ""}
        </div>
        <div class="hdiff-table-wrap">
          <table class="hdiff-table">
            <thead>
              <tr>
                <th>이게 있으면 (결정적 주치 · 병기 · 특징)</th>
                <th class="hdiff-arrow-th"></th>
                <th>처방</th>
                <th>감별 · 함정 팁</th>
              </tr>
            </thead>
            <tbody>
              ${(item.rows || [])
                .map((r, idx) => {
                  const fObj = findFormulaByName(r.formula);
                  const hj = fObj && fObj.hanja ? fObj.hanja : "";
                  const rKey = `${item.id}__r${idx}`;
                  const rMemo = saved.memos[rKey] || "";
                  return `
                    <tr>
                      <td class="hdiff-trigger blindable-efficacy">${escapeHtml(r.trigger)}</td>
                      <td class="hdiff-arrow fdiff-arrow">→</td>
                      <td class="hdiff-herb-cell">
                        ${
                          fObj
                            ? `<button class="entity-chip chip-formula blindable-title"
                                data-peek-formula="${escapeHtml(r.formula)}">
                                ${escapeHtml(r.formula)}${hj ? ` <span class="chip-sub">${escapeHtml(hj)}</span>` : ""}
                              </button>`
                            : `<span class="entity-chip chip-formula blindable-title" style="cursor:default;opacity:0.85;" title="참고 핵심 처방">
                                ${escapeHtml(r.formula)}
                              </span>`
                        }
                      </td>
                      <td class="hdiff-tip blindable-efficacy">${escapeHtml(r.tip || "")}<button class="row-memo-btn ${rMemo ? "has-memo" : ""}" data-row-memo-toggle="${escapeHtml(rKey)}" title="${escapeHtml(r.formula)} 미니메모">📝</button><div class="row-memo-preview ${rMemo ? "" : "hidden"}" data-row-memo-preview="${escapeHtml(rKey)}" data-row-memo-toggle="${escapeHtml(rKey)}" title="클릭해서 미니메모 수정">📝 ${escapeHtml(rMemo)}</div></td>
                    </tr><tr class="row-memo-tr hidden" data-row-memo-box="${escapeHtml(rKey)}"><td colspan="4"><div class="row-memo-editor"><span class="row-memo-label">📝 ${escapeHtml(r.formula)} 미니메모</span><textarea class="row-memo-textarea" data-row-memo-input="${escapeHtml(rKey)}" placeholder="${escapeHtml(r.formula)}에 대한 한줄 메모·헷갈리는 포인트를 적어두세요...">${escapeHtml(rMemo)}</textarea></div></td></tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      `;
    } else if (item.type === "yeogu") {
      if (item.sectionNote) {
        bodyHtml += `<div class="yeogu-sec-note">📌 ${escapeHtml(item.sectionNote)}</div>`;
      }
      if (item.herbs && item.herbs.length) {
        bodyHtml += `<div class="section-block">
          <div class="section-label">🌿 구성약재 (클릭하면 본초 미니 카드 열림)</div>
          <div class="chip-grid">
            ${item.herbs
              .map(
                (h) => `
              <button class="entity-chip chip-herb ${h.isProcessed ? "is-processed" : ""}"
                data-peek-herb="${escapeHtml(h.baseName)}"
                data-used-as="${escapeHtml(h.name)}">
                ${escapeHtml(h.name)} <span class="chip-sub">${escapeHtml(h.hanja || "")}</span>
              </button>
            `
              )
              .join("")}
          </div>
        </div>`;
      }
      if (item.composition) {
        bodyHtml += `<div class="yeogu-block yeogu-comp blindable-efficacy">
          <span class="yeogu-pill pill-comp">구성</span>
          <div class="yeogu-text">${escapeHtml(item.composition)}</div>
        </div>`;
      }
      if (item.efficacy) {
        bodyHtml += `<div class="yeogu-block yeogu-eff blindable-efficacy">
          <span class="yeogu-pill pill-eff">효능·주치</span>
          <div class="yeogu-text">${escapeHtml(item.efficacy)}</div>
        </div>`;
      }
      if (item.features) {
        bodyHtml += `<div class="yeogu-block yeogu-feat blindable-efficacy">
          <span class="yeogu-pill pill-feat">특징·용법</span>
          <div class="yeogu-text">${escapeHtml(item.features)}</div>
        </div>`;
      }
      if (item.explanation) {
        bodyHtml += `<div class="yeogu-block yeogu-exp blindable-efficacy">
          <span class="yeogu-pill pill-exp">방해</span>
          <div class="yeogu-text">${escapeHtml(item.explanation)}</div>
        </div>`;
      }
      if (item.fmnemId || item.formulaId) {
        bodyHtml += `<div class="yeogu-links-row">
          ${item.fmnemId ? `<button class="fmnem-detail-btn" data-peek-id="${escapeHtml(item.fmnemId)}">💡 구성 암기법 보기 ↗</button>` : ""}
          ${item.formulaId ? `<button class="fmnem-detail-btn" data-peek-id="${escapeHtml(item.formulaId)}">📜 방제 통합카드 보기 ↗</button>` : ""}
        </div>`;
      }
    } else if (item.type === "fmnem") {
      if (item.ingredients && item.ingredients.length) {
        bodyHtml += `
          <div class="section-block">
            <div class="section-label">🌿 구성 약재 · 기본방 (클릭하면 본초/방제 미니 카드 열림)</div>
            <div class="chip-grid">
              ${item.ingredients
                .map((ing) => {
                  const cls = ing.kind === "formula" ? "chip-formula" : "chip-herb";
                  const attr = ing.targetId ? `data-peek-id="${escapeHtml(ing.targetId)}"` : "";
                  const titleAttr = ing.baseName && ing.baseName !== ing.label ? `title="본초 연결: ${escapeHtml(ing.baseName)}"` : "";
                  return `<button class="entity-chip ${cls}" ${attr} ${titleAttr}>${escapeHtml(ing.label)}</button>`;
                })
                .join("")}
            </div>
          </div>`;
      }
      if (item.mnemonic) {
        bodyHtml += `
          <div class="mnemonic-box blindable-mnemonic">
            <div class="mnemonic-item">
              <span class="mnemonic-tag tag-formula">💡 구성 암기법</span>
              <div class="mnemonic-content">${escapeHtml(item.mnemonic)}</div>
            </div>
          </div>`;
      }
      if (item.formulaId) {
        bodyHtml += `
          <div class="section-block" style="display:flex;justify-content:flex-end;margin-top:8px;">
            <button class="fmnem-detail-btn" data-peek-id="${escapeHtml(item.formulaId)}">📜 방제 원문·주치 바로보기 ↗</button>
          </div>`;
      }
    } else {
      const cleanContentHtml = sanitizeContentHtml(item.contentHtml);
      bodyHtml += `<div class="section-block rich-html blindable-efficacy">${cleanContentHtml}</div>`;
    }

    bodyHtml += renderImagesAccordion(item.images, item.category);

    return `
      <article class="concept-card ${typeClass}" id="card-${escapeHtml(item.id)}" data-item-id="${escapeHtml(item.id)}">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title blindable-title">${item.isAttached ? `<span class="badge-attached">附</span> ` : ""}${escapeHtml(title)}</h2>
            ${item.hanja ? `<span class="card-hanja blindable-title">${escapeHtml(item.hanja)}</span>` : ""}
            ${item.is100 ? `<span class="badge badge-100">100처방</span>` : ""}
            <span class="badge ${badgeClass}">
              ${escapeHtml(item.category || "")}${item.subcat ? " · " + escapeHtml(item.subcat) : ""}
            </span>
            ${item.tag ? `<span class="fmnem-tag">${escapeHtml(item.tag)}</span>` : ""}
            ${
              item.propertyMeridian
                ? `<span class="badge badge-prop">${escapeHtml(item.propertyMeridian).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")}</span>`
                : ""
            }
          </div>
          <div class="card-check-group">
            ${[1, 2, 3]
              .map(
                (n) => `
              <button class="chk-btn ${chks.includes(n) ? "checked" : ""}"
                data-chk-id="${escapeHtml(item.id)}"
                data-num="${n}"
                title="${escapeHtml(saved.labels[n] || `체크 ${n}`)}">${n}</button>
            `
              )
              .join("")}
            <button class="memo-toggle-btn ${memo ? "has-memo" : ""}" data-memo-toggle="${escapeHtml(item.id)}">
              📝 메모
            </button>
          </div>
        </div>
        ${mnemHtml}
        ${bodyHtml}
        <div class="memo-box" id="memo-box-${escapeHtml(item.id)}">
          <textarea class="memo-textarea" data-memo-input="${escapeHtml(item.id)}" placeholder="📝 나만의 메모를 입력하세요...">${escapeHtml(memo)}</textarea>
        </div>
      </article>
    `;
  }

  function bindCardEvents(rootEl) {
    rootEl.querySelectorAll(".chk-btn").forEach((btn) => {
      btn.addEventListener("click", () => toggleCheck(btn.dataset.chkId, Number(btn.dataset.num)));
    });

    rootEl.querySelectorAll("[data-memo-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const box = rootEl.querySelector(`#memo-box-${CSS.escape(btn.dataset.memoToggle)}`);
        if (box) {
          box.classList.remove("hidden");
          const ta = box.querySelector("textarea");
          if (ta) {
            ta.scrollIntoView({ behavior: "smooth", block: "nearest" });
            ta.focus();
          }
        }
      });
    });

    rootEl.querySelectorAll("[data-memo-input]").forEach((ta) => {
      ta.addEventListener("input", () => {
        const id = ta.dataset.memoInput;
        const val = ta.value.trim();
        if (val) saved.memos[id] = val;
        else delete saved.memos[id];
        const btn = rootEl.querySelector(`[data-memo-toggle="${CSS.escape(id)}"]`);
        if (btn) btn.classList.toggle("has-memo", !!val);
        saveState();
      });
    });

    rootEl.querySelectorAll("[data-row-memo-toggle]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const key = el.dataset.rowMemoToggle;
        const rowTr = rootEl.querySelector(`[data-row-memo-box="${key}"]`);
        if (rowTr) {
          const isOpening = rowTr.classList.contains("hidden");
          rowTr.classList.toggle("hidden");
          if (isOpening) {
            const ta = rowTr.querySelector("textarea");
            if (ta) ta.focus();
          }
        }
      });
    });

    rootEl.querySelectorAll("[data-row-memo-input]").forEach((ta) => {
      ta.addEventListener("input", () => {
        const key = ta.dataset.rowMemoInput;
        const val = ta.value.trim();
        if (val) saved.memos[key] = val;
        else delete saved.memos[key];
        saveState();
        const btn = rootEl.querySelector(`.row-memo-btn[data-row-memo-toggle="${key}"]`);
        if (btn) btn.classList.toggle("has-memo", !!val);
        const prev = rootEl.querySelector(`[data-row-memo-preview="${key}"]`);
        if (prev) {
          prev.textContent = val ? `📝 ${val}` : "";
          prev.classList.toggle("hidden", !val);
        }
      });
    });

    rootEl.querySelectorAll("[data-peek-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = findItemById(btn.dataset.peekId);
        if (target) openPeek(target);
      });
    });

    rootEl.querySelectorAll("[data-peek-herb]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const h = findHerbByName(btn.dataset.peekHerb);
        if (h) openPeek(h, `처방 내 사용 형태: ${btn.dataset.usedAs}`);
      });
    });

    rootEl.querySelectorAll("[data-peek-formula]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const f = findFormulaByName(btn.dataset.peekFormula);
        if (f) openPeek(f, `방제 감별 연결: ${btn.dataset.peekFormula}`);
      });
    });

    rootEl.querySelectorAll(".blindable-efficacy, .blindable-mnemonic, .blindable-title").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target.closest("mark.hl")) return;
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed) return;
        el.classList.toggle("revealed");
      });
    });

    rootEl.querySelectorAll(".orig-img-grid img").forEach((img) => {
      img.addEventListener("click", () => openImageLightbox(img.src));
    });

    rootEl.querySelectorAll("article.concept-card[data-item-id]").forEach((cardEl) => {
      applyHighlightsToCard(cardEl, cardEl.dataset.itemId);
    });
  }

  // ---- Persistent 3-Color Highlighter Engine ----
  let activeHlEdit = null;

  function getHighlightableTextNodes(cardEl) {
    const nodes = [];
    const walker = document.createTreeWalker(cardEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.length) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        if (p.closest("button, textarea, input, select, .card-check-group, .chip-grid, .row-memo-tr, .row-memo-preview, .memo-box")) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let n;
    while ((n = walker.nextNode())) nodes.push(n);
    return nodes;
  }

  function getRangeOffsetsInCard(cardEl, range) {
    const nodes = getHighlightableTextNodes(cardEl);
    let pos = 0, start = -1, end = -1;
    for (const node of nodes) {
      const len = node.nodeValue.length;
      if (node === range.startContainer) start = pos + range.startOffset;
      if (node === range.endContainer) end = pos + range.endOffset;
      pos += len;
    }
    if (start < 0 || end < 0) {
      pos = 0;
      for (const node of nodes) {
        const len = node.nodeValue.length;
        if (range.intersectsNode(node)) {
          const s = node === range.startContainer ? range.startOffset : 0;
          const e = node === range.endContainer ? range.endOffset : len;
          if (start < 0) start = pos + s;
          end = pos + e;
        }
        pos += len;
      }
    }
    if (start < 0 || end <= start) return null;
    return { start, end };
  }

  function applyHighlightsToCard(cardEl, itemId) {
    const list = (saved.highlights && saved.highlights[itemId]) || [];
    if (!list.length) return;
    const sorted = [...list].sort((a, b) => a.start - b.start);
    for (const hl of sorted) {
      const nodes = getHighlightableTextNodes(cardEl);
      let pos = 0;
      for (const node of nodes) {
        const len = node.nodeValue.length;
        const nodeStart = pos;
        const nodeEnd = pos + len;
        pos = nodeEnd;
        if (nodeEnd <= hl.start || nodeStart >= hl.end) continue;
        if (node.parentElement && node.parentElement.matches(`mark.hl[data-hl-id="${hl.id}"]`)) continue;
        const sliceStart = Math.max(0, hl.start - nodeStart);
        const sliceEnd = Math.min(len, hl.end - nodeStart);
        if (sliceEnd <= sliceStart) continue;
        const before = node.nodeValue.slice(0, sliceStart);
        const mid = node.nodeValue.slice(sliceStart, sliceEnd);
        const after = node.nodeValue.slice(sliceEnd);
        const frag = document.createDocumentFragment();
        if (before) frag.appendChild(document.createTextNode(before));
        const mark = document.createElement("mark");
        mark.className = `hl hl-${hl.color}`;
        mark.dataset.hlId = hl.id;
        mark.dataset.itemId = itemId;
        mark.textContent = mid;
        frag.appendChild(mark);
        if (after) frag.appendChild(document.createTextNode(after));
        node.parentNode.replaceChild(frag, node);
      }
    }
  }

  function unwrapCardHighlights(cardEl) {
    cardEl.querySelectorAll("mark.hl").forEach((mark) => {
      const parent = mark.parentNode;
      while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
      parent.removeChild(mark);
      parent.normalize();
    });
  }

  function refreshCardHighlights(itemId) {
    document.querySelectorAll(`article.concept-card[data-item-id="${CSS.escape(itemId)}"]`).forEach((cardEl) => {
      unwrapCardHighlights(cardEl);
      applyHighlightsToCard(cardEl, itemId);
    });
  }

  function hideHlToolbar() {
    if ($("hlToolbar")) $("hlToolbar").classList.add("hidden");
    if ($("hlRemoveBtn")) $("hlRemoveBtn").classList.add("hidden");
    activeHlEdit = null;
  }

  function showHlToolbarAt(rect, showRemove = false) {
    const tb = $("hlToolbar");
    if (!tb) return;
    const x = Math.max(80, Math.min(window.innerWidth - 80, rect.left + rect.width / 2));
    const y = Math.max(54, rect.top);
    tb.style.left = `${x}px`;
    tb.style.top = `${y}px`;
    if ($("hlRemoveBtn")) $("hlRemoveBtn").classList.toggle("hidden", !showRemove);
    tb.classList.remove("hidden");
  }

  function applyColorToCurrentSelection(colorNum) {
    if (activeHlEdit) {
      const arr = saved.highlights[activeHlEdit.itemId] || [];
      const found = arr.find((h) => h.id === activeHlEdit.hlId);
      if (found) {
        found.color = colorNum;
        saveState();
        refreshCardHighlights(activeHlEdit.itemId);
      }
      hideHlToolbar();
      return true;
    }
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return false;
    const range = sel.getRangeAt(0);
    const commonEl =
      range.commonAncestorContainer.nodeType === 1
        ? range.commonAncestorContainer
        : range.commonAncestorContainer.parentElement;
    const cardEl = commonEl && commonEl.closest("article.concept-card[data-item-id]");
    if (!cardEl) return false;
    const itemId = cardEl.dataset.itemId;
    const offsets = getRangeOffsetsInCard(cardEl, range);
    if (!offsets) return false;
    if (!saved.highlights[itemId]) saved.highlights[itemId] = [];
    saved.highlights[itemId] = saved.highlights[itemId].filter(
      (h) => h.end <= offsets.start || h.start >= offsets.end
    );
    saved.highlights[itemId].push({
      id: "h" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      start: offsets.start,
      end: offsets.end,
      color: colorNum,
    });
    sel.removeAllRanges();
    saveState();
    refreshCardHighlights(itemId);
    hideHlToolbar();
    return true;
  }

  function removeActiveHighlight() {
    if (!activeHlEdit) return;
    const { itemId, hlId } = activeHlEdit;
    if (saved.highlights[itemId]) {
      saved.highlights[itemId] = saved.highlights[itemId].filter((h) => h.id !== hlId);
      if (!saved.highlights[itemId].length) delete saved.highlights[itemId];
      saveState();
      refreshCardHighlights(itemId);
    }
    hideHlToolbar();
  }

  function openImageLightbox(src) {
    let lb = document.getElementById("imgLightbox");
    if (!lb) {
      lb = document.createElement("div");
      lb.id = "imgLightbox";
      lb.className = "img-lightbox";
      lb.innerHTML = `<img alt="확대 이미지" />`;
      lb.addEventListener("click", () => lb.classList.add("hidden"));
      document.body.appendChild(lb);
    }
    lb.querySelector("img").src = src;
    lb.classList.remove("hidden");
  }

  function render() {
    renderSidebar();
    const items = filterAndSort(getBaseList());
    if ($("currentViewHeading")) {
      $("currentViewHeading").textContent =
        `${currentCat === "ALL" ? "전체" : currentCat} (${items.length}개)`;
    }

    const container = $("cardsContainer");
    if (!container) return;

    if (!items.length) {
      container.innerHTML = `<div class="empty-state">조건에 맞는 항목이 없습니다.</div>`;
      return;
    }

    let guideBannerHtml = "";
    if (currentTab === "herbs" && currentCat !== "ALL" && DATA.categoryGuides[currentCat]) {
      guideBannerHtml = `
        <details class="cat-guide-card" open>
          <summary>📘 ${escapeHtml(currentCat)} 핵심 개념 · 시험 포인트 · 헷갈림 정리</summary>
          <div class="cat-guide-body rich-html">${DATA.categoryGuides[currentCat]}</div>
        </details>
      `;
    }

    container.innerHTML = guideBannerHtml + items.map(renderCard).join("");
    bindCardEvents(container);
  }

  function openPeek(item, contextBanner = "") {
    if (!item) return;
    peekHistory.push({ item, contextBanner });
    drawPeek(item, contextBanner);
  }

  function drawPeek(item, contextBanner) {
    const drawer = $("peekDrawer");
    if (!drawer) return;
    drawer.classList.remove("hidden");
    if ($("peekBackBtn")) {
      $("peekBackBtn").classList.toggle("hidden", peekHistory.length <= 1);
    }
    if ($("peekTypeBadge")) {
      $("peekTypeBadge").textContent =
        item.type === "herb" ? "약재 연결" : item.type === "poje" ? "포제 연결" : "방제 연결";
    }
    if ($("peekJumpBtn")) {
      $("peekJumpBtn").onclick = () => {
        currentTab =
          item.type === "herb" ? "herbs" : item.type === "formula" ? "formulas" : "theory";
        currentCat = "ALL";
        document
          .querySelectorAll(".tab-btn")
          .forEach((b) => b.classList.toggle("active", b.dataset.tab === currentTab));
        render();
        const card = document.getElementById(`card-${item.id}`);
        if (card) {
          card.scrollIntoView({ behavior: "smooth", block: "center" });
          card.classList.add("highlight-flash");
          setTimeout(() => card.classList.remove("highlight-flash"), 1800);
        }
      };
    }

    const body = $("peekBody");
    if (!body) return;
    body.innerHTML =
      (contextBanner ? `<div class="peek-context-banner">${escapeHtml(contextBanner)}</div>` : "") +
      renderCard(item);
    bindCardEvents(body);
  }

  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentTab = btn.dataset.tab;
      currentCat = "ALL";
      render();
    });
  });

  if ($("brandHome")) {
    $("brandHome").addEventListener("click", () => {
      currentTab = "herbs";
      currentCat = "ALL";
      currentChkFilter = "all";
      currentQuery = "";
      if ($("globalSearch")) $("globalSearch").value = "";
      if ($("clearSearch")) $("clearSearch").classList.add("hidden");
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === "herbs"));
      document.querySelectorAll(".chk-filter-btn").forEach((b) => b.classList.toggle("active", b.dataset.chk === "all"));
      render();
    });
  }

  document.querySelectorAll(".chk-filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".chk-filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentChkFilter = btn.dataset.chk;
      render();
    });
  });

  document.querySelectorAll(".hl-filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.hlFilter;
      if (currentHlFilter === target) {
        currentHlFilter = "all";
        btn.classList.remove("active");
      } else {
        currentHlFilter = target;
        document.querySelectorAll(".hl-filter-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
      }
      render();
    });
  });

  if ($("globalSearch")) {
    $("globalSearch").addEventListener("input", (e) => {
      currentQuery = e.target.value.trim();
      if ($("clearSearch")) $("clearSearch").classList.toggle("hidden", !currentQuery);
      render();
    });
  }
  if ($("clearSearch")) {
    $("clearSearch").addEventListener("click", () => {
      if ($("globalSearch")) $("globalSearch").value = "";
      currentQuery = "";
      $("clearSearch").classList.add("hidden");
      render();
    });
  }

  if ($("sortSelect")) {
    $("sortSelect").addEventListener("change", (e) => {
      currentSort = e.target.value;
      render();
    });
  }
  if ($("expandAllImgsBtn")) {
    $("expandAllImgsBtn").addEventListener("click", () => {
      const details = [...document.querySelectorAll("#cardsContainer .orig-img-details")];
      if (!details.length) return;
      const shouldOpen = details.some((d) => !d.open);
      details.forEach((d) => {
        d.open = shouldOpen;
      });
    });
  }

  if ($("toggleSidebarBtn")) {
    $("toggleSidebarBtn").addEventListener("click", () => {
      const sb = $("categorySidebar");
      if (!sb) return;
      sb.classList.toggle("collapsed");
      $("toggleSidebarBtn").textContent = sb.classList.contains("collapsed") ? "▶" : "◀";
    });
  }

  if ($("peekCloseBtn")) {
    $("peekCloseBtn").addEventListener("click", () => {
      $("peekDrawer").classList.add("hidden");
      peekHistory = [];
    });
  }
  if ($("peekBackBtn")) {
    $("peekBackBtn").addEventListener("click", () => {
      peekHistory.pop();
      const prev = peekHistory[peekHistory.length - 1];
      if (prev) drawPeek(prev.item, prev.contextBanner);
    });
  }

  [
    ["toggleBlindEfficacy", "blind-efficacy"],
    ["toggleBlindMnemonic", "blind-mnemonic"],
    ["toggleBlindTitle", "blind-title"],
  ].forEach(([btnId, cls]) => {
    const el = $(btnId);
    if (!el) return;
    el.addEventListener("click", () => {
      document.body.classList.toggle(cls);
      el.classList.toggle("active");
    });
  });

  if ($("editCheckLabelsBtn")) {
    $("editCheckLabelsBtn").addEventListener("click", () => {
      $("inputLabel1").value = saved.labels[1] || "체크 1";
      $("inputLabel2").value = saved.labels[2] || "체크 2";
      $("inputLabel3").value = saved.labels[3] || "체크 3";
      $("labelModal").classList.remove("hidden");
    });
  }
  if ($("closeLabelModal")) {
    $("closeLabelModal").addEventListener("click", () => $("labelModal").classList.add("hidden"));
  }
  if ($("saveLabelsBtn")) {
    $("saveLabelsBtn").addEventListener("click", () => {
      saved.labels[1] = $("inputLabel1").value.trim() || "체크 1";
      saved.labels[2] = $("inputLabel2").value.trim() || "체크 2";
      saved.labels[3] = $("inputLabel3").value.trim() || "체크 3";
      saveState();
      $("labelModal").classList.add("hidden");
      render();
    });
  }
  if ($("resetLabelsBtn")) {
    $("resetLabelsBtn").addEventListener("click", () => {
      saved.labels = { ...defaultState.labels };
      saveState();
      $("labelModal").classList.add("hidden");
      render();
    });
  }

  if ($("exportStateBtn")) {
    $("exportStateBtn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(saved, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "hanui_study_backup.json";
      a.click();
    });
  }
  if ($("importStateInput")) {
    $("importStateInput").addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          saved = {
            checks: parsed && typeof parsed.checks === "object" ? parsed.checks : {},
            memos: parsed && typeof parsed.memos === "object" ? parsed.memos : {},
            highlights: parsed && typeof parsed.highlights === "object" ? parsed.highlights : {},
            labels: { ...defaultState.labels, ...((parsed && parsed.labels) || {}) },
          };
          saveState();
          render();
        } catch {
          alert("올바른 JSON 백업 파일이 아닙니다.");
        }
      };
      reader.readAsText(file);
    });
  }

  // Highlighter toolbar & mouse/click events
  document.querySelectorAll(".hl-swatch").forEach((btn) => {
    btn.addEventListener("mousedown", (e) => e.preventDefault());
    btn.addEventListener("click", () => applyColorToCurrentSelection(Number(btn.dataset.hlColor)));
  });

  if ($("hlRemoveBtn")) {
    $("hlRemoveBtn").addEventListener("mousedown", (e) => e.preventDefault());
    $("hlRemoveBtn").addEventListener("click", removeActiveHighlight);
  }

  document.addEventListener("mouseup", (e) => {
    if (e.target.closest("#hlToolbar")) return;
    setTimeout(() => {
      const sel = window.getSelection();
      if (sel && !sel.isCollapsed && sel.rangeCount > 0) {
        const range = sel.getRangeAt(0);
        const commonEl =
          range.commonAncestorContainer.nodeType === 1
            ? range.commonAncestorContainer
            : range.commonAncestorContainer.parentElement;
        if (commonEl && commonEl.closest("article.concept-card[data-item-id]")) {
          activeHlEdit = null;
          const rect = range.getBoundingClientRect();
          if (rect.width > 0 || rect.height > 0) {
            showHlToolbarAt(rect, false);
            return;
          }
        }
      }
      const mark = e.target.closest && e.target.closest("mark.hl[data-hl-id]");
      if (mark) {
        activeHlEdit = { itemId: mark.dataset.itemId, hlId: mark.dataset.hlId };
        showHlToolbarAt(mark.getBoundingClientRect(), true);
        return;
      }
      hideHlToolbar();
    }, 10);
  });

  if ($("contentArea")) $("contentArea").addEventListener("scroll", hideHlToolbar);

  document.addEventListener("keydown", (e) => {
    const tag = (document.activeElement && document.activeElement.tagName || "").toLowerCase();
    const isTyping = tag === "input" || tag === "textarea" || tag === "select";

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if ($("globalSearch")) $("globalSearch").focus();
      return;
    }
    if (e.key === "Escape") {
      hideHlToolbar();
      if ($("peekDrawer")) $("peekDrawer").classList.add("hidden");
      if ($("labelModal")) $("labelModal").classList.add("hidden");
      if ($("imgLightbox")) $("imgLightbox").classList.add("hidden");
      peekHistory = [];
      return;
    }
    if (isTyping) return;

    const digitMap = { Digit1: 1, Digit2: 2, Digit3: 3 };
    const colorNum = digitMap[e.code];
    if (colorNum) {
      const sel = window.getSelection();
      const hasSel = sel && !sel.isCollapsed && sel.rangeCount > 0;
      if (hasSel || activeHlEdit) {
        e.preventDefault();
        applyColorToCurrentSelection(colorNum);
        return;
      }
    }
    if ((e.key === "Backspace" || e.key === "Delete") && activeHlEdit) {
      e.preventDefault();
      removeActiveHighlight();
    }
  });

  // Card-Only Font Scale Control (leaves topbar/subtoolbar slim)
  const FONT_SCALE_KEY = "herbal_card_scale_v1";
  let cardScale = 1.15;
  try {
    const savedScale = parseFloat(localStorage.getItem(FONT_SCALE_KEY));
    if (!isNaN(savedScale) && savedScale >= 0.85 && savedScale <= 1.65) {
      cardScale = savedScale;
    }
  } catch (e) {}

  function applyCardScale(next) {
    cardScale = Math.round(Math.max(0.85, Math.min(1.6, next)) * 100) / 100;
    document.documentElement.style.setProperty("--card-scale", String(cardScale));
    if ($("fontResetBtn")) $("fontResetBtn").textContent = `${Math.round(cardScale * 100)}%`;
    try { localStorage.setItem(FONT_SCALE_KEY, String(cardScale)); } catch (e) {}
  }

  applyCardScale(cardScale);
  if ($("fontDecBtn")) $("fontDecBtn").addEventListener("click", () => applyCardScale(cardScale - 0.1));
  if ($("fontIncBtn")) $("fontIncBtn").addEventListener("click", () => applyCardScale(cardScale + 0.1));
  if ($("fontResetBtn")) $("fontResetBtn").addEventListener("click", () => applyCardScale(1.15));

  updateCounts();
  render();
})();
