(() => {
  const DATA = window.MASTER_DATA || { herbs: [], formulas: [], theory: [] };
  const STORAGE_KEY = "hanui_master_state_v1";

  const defaultState = {
    checks: {},       // { itemId: [1, 2] }
    memos: {},        // { itemId: "메모" }
    labels: { 1: "체크 1", 2: "체크 2", 3: "체크 3" },
  };

  let saved = loadState();
  let currentTab = "herbs";
  let currentCat = "ALL";
  let currentChkFilter = "all";
  let currentQuery = "";
  let currentSort = "order";
  let peekHistory = [];

  const $ = (id) => document.getElementById(id);

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      const parsed = JSON.parse(raw);
      return {
        checks: parsed.checks || {},
        memos: parsed.memos || {},
        labels: { ...defaultState.labels, ...(parsed.labels || {}) },
      };
    } catch {
      return structuredClone(defaultState);
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    updateCounts();
  }

  function getAllItems() {
    return [...DATA.herbs, ...DATA.formulas, ...DATA.theory];
  }

  function findItemById(id) {
    return getAllItems().find((x) => x.id === id);
  }

  function findHerbByName(name) {
    return DATA.herbs.find((h) => h.name === name) ||
           DATA.herbs.find((h) => h.name && name.endsWith(h.name));
  }

  function getChecks(id) {
    return saved.checks[id] || [];
  }

  function toggleCheck(id, num) {
    const arr = new Set(getChecks(id));
    if (arr.has(num)) arr.delete(num);
    else arr.add(num);
    saved.checks[id] = [...arr].sort();
    if (saved.checks[id].length === 0) delete saved.checks[id];
    saveState();
    render();
  }

  function updateCounts() {
    $("countHerbs").textContent = DATA.herbs.length;
    $("countFormulas").textContent = DATA.formulas.length;
    $("countTheory").textContent = DATA.theory.length;

    let c1 = 0, c2 = 0, c3 = 0, any = 0;
    for (const id of Object.keys(saved.checks)) {
      const arr = saved.checks[id];
      if (arr.length) any++;
      if (arr.includes(1)) c1++;
      if (arr.includes(2)) c2++;
      if (arr.includes(3)) c3++;
    }
    $("countChecked").textContent = any;
    $("filterCnt1").textContent = c1;
    $("filterCnt2").textContent = c2;
    $("filterCnt3").textContent = c3;
    $("statsSubtitle").textContent =
      `본초 ${DATA.herbs.length} · 방제 ${DATA.formulas.length} · 총론·포제 ${DATA.theory.length}`;

    [1, 2, 3].forEach((n) => {
      document.querySelectorAll(`[data-label-for="${n}"]`).forEach((el) => {
        el.textContent = saved.labels[n] || `체크 ${n}`;
      });
    });
  }

  function getBaseList() {
    if (currentTab === "herbs") return DATA.herbs;
    if (currentTab === "formulas") return DATA.formulas;
    if (currentTab === "theory") return DATA.theory;
    if (currentTab === "checked") return getAllItems().filter((x) => getChecks(x.id).length > 0);
    return [];
  }

  function renderSidebar() {
    const listEl = $("categoryList");
    const base = getBaseList();
    const catCounts = new Map();
    base.forEach((item) => {
      const cat = item.category || "기타";
      catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
    });

    const html = [
      `<button class="cat-item ${currentCat === "ALL" ? "active" : ""}" data-cat="ALL">
        <span>전체 보기</span><span class="cat-badge">${base.length}</span>
      </button>`,
      ...[...catCounts.entries()].map(
        ([cat, cnt]) => `
        <button class="cat-item ${currentCat === cat ? "active" : ""}" data-cat="${escapeHtml(cat)}">
          <span>${escapeHtml(cat)}</span><span class="cat-badge">${cnt}</span>
        </button>`
      ),
    ].join("");

    listEl.innerHTML = html;
    listEl.querySelectorAll(".cat-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        currentCat = btn.dataset.cat;
        render();
      });
    });
  }

  function filterAndSort(items) {
    let out = items.filter((item) => {
      if (currentCat !== "ALL" && (item.category || "기타") !== currentCat) return false;
      const chks = getChecks(item.id);
      if (currentChkFilter === "1" && !chks.includes(1)) return false;
      if (currentChkFilter === "2" && !chks.includes(2)) return false;
      if (currentChkFilter === "3" && !chks.includes(3)) return false;
      if (currentChkFilter === "any" && chks.length === 0) return false;
      if (currentChkFilter === "none" && chks.length > 0) return false;

      if (currentQuery) {
        const hay = JSON.stringify(item).toLowerCase();
        if (!hay.includes(currentQuery.toLowerCase())) return false;
      }
      return true;
    });

    if (currentSort === "name") {
      out = [...out].sort((a, b) => (a.name || a.title || "").localeCompare(b.name || b.title || "", "ko"));
    } else if (currentSort === "formulas_desc") {
      out = [...out].sort((a, b) => ((b.formulas || []).length) - ((a.formulas || []).length));
    } else if (currentSort === "checked_first") {
      out = [...out].sort((a, b) => getChecks(b.id).length - getChecks(a.id).length);
    }
    return out;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderCard(item) {
    const chks = getChecks(item.id);
    const memo = saved.memos[item.id] || "";
    const title = item.name || item.title || "";
    const typeClass = `card-type-${item.type}`;
    const badgeClass =
      item.type === "herb" ? "badge-herb" :
      item.type === "formula" ? "badge-formula" :
      item.type === "poje" ? "badge-poje" : "badge-theory";

    const mnemHtml = (item.mnemonics && item.mnemonics.length)
      ? `<div class="mnemonic-box blindable-mnemonic">
          ${item.mnemonics.map((m) => `
            <div class="mnemonic-item">
              <span class="mnemonic-tag ${item.type === "formula" ? "tag-formula" : ""}">${escapeHtml(m.tag)}</span>
              <div class="mnemonic-content">${escapeHtml(m.text)}</div>
            </div>
          `).join("")}
        </div>`
      : "";

    let bodyHtml = "";
    if (item.type === "herb") {
      const grouped = new Map();
      (item.formulas || []).forEach((f) => {
        const key = f.isProcessed ? `${f.usedAs} (포제)` : `${f.usedAs} (생용/기본)`;
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(f);
      });
      if (grouped.size) {
        bodyHtml += `<div class="formula-link-box">
          <div class="section-label">🔗 이 약재가 들어가는 처방 (포제 형태별)</div>
          ${[...grouped.entries()].map(([k, list]) => `
            <div class="form-group-row">
              <span class="form-type-label ${k.includes("포제") ? "processed" : ""}">${escapeHtml(k)}</span>
              <div class="chip-grid">
                ${list.map((f) => `
                  <button class="entity-chip chip-formula" data-peek-id="${f.id}">
                    ${escapeHtml(f.name)}
                  </button>
                `).join("")}
              </div>
            </div>
          `).join("")}
        </div>`;
      }
    } else if (item.type === "formula") {
      if (item.herbs && item.herbs.length) {
        bodyHtml += `<div class="section-block">
          <div class="section-label">🌿 구성약재 (클릭하면 미니 카드 열림)</div>
          <div class="chip-grid">
            ${item.herbs.map((h) => `
              <button class="entity-chip chip-herb ${h.isProcessed ? "is-processed" : ""}"
                data-peek-herb="${escapeHtml(h.baseName)}"
                data-used-as="${escapeHtml(h.name)}">
                ${escapeHtml(h.name)} <span class="chip-sub">${escapeHtml(h.hanja)}</span>
              </button>
            `).join("")}
          </div>
        </div>`;
      }
      bodyHtml += `<div class="section-block rich-html blindable-efficacy">${item.contentHtml || ""}</div>`;
    } else {
      bodyHtml += `<div class="section-block rich-html blindable-efficacy">${item.contentHtml || ""}</div>`;
    }

    return `
      <article class="concept-card ${typeClass}" id="card-${item.id}">
        <div class="card-header">
          <div class="card-title-group">
            <h2 class="card-title blindable-title">${escapeHtml(title)}</h2>
            ${item.hanja ? `<span class="card-hanja blindable-title">${escapeHtml(item.hanja)}</span>` : ""}
            <span class="badge ${badgeClass}">${escapeHtml(item.category || "")}${item.subcat ? " · " + escapeHtml(item.subcat) : ""}</span>
          </div>
          <div class="card-check-group">
            ${[1, 2, 3].map((n) => `
              <button class="chk-btn ${chks.includes(n) ? "checked" : ""}" data-chk-id="${item.id}" data-num="${n}" title="${escapeHtml(saved.labels[n])}">${n}</button>
            `).join("")}
            <button class="memo-toggle-btn ${memo ? "has-memo" : ""}" data-memo-toggle="${item.id}">📝 메모</button>
          </div>
        </div>
        ${mnemHtml}
        ${bodyHtml}
        <div class="memo-box hidden" id="memo-box-${item.id}">
          <textarea class="memo-textarea" data-memo-input="${item.id}" placeholder="나만의 메모를 입력하세요...">${escapeHtml(memo)}</textarea>
        </div>
      </article>
    `;
  }

  function render() {
    renderSidebar();
    const items = filterAndSort(getBaseList());
    $("currentViewHeading").textContent =
      `${currentCat === "ALL" ? "전체" : currentCat} (${items.length}개)`;

    const container = $("cardsContainer");
    if (!items.length) {
      container.innerHTML = `<div class="empty-state">조건에 맞는 항목이 없습니다.</div>`;
      return;
    }
    container.innerHTML = items.map(renderCard).join("");

    container.querySelectorAll(".chk-btn").forEach((btn) => {
      btn.addEventListener("click", () => toggleCheck(btn.dataset.chkId, Number(btn.dataset.num)));
    });
    container.querySelectorAll("[data-memo-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.getElementById(`memo-box-${btn.dataset.memoToggle}`).classList.toggle("hidden");
      });
    });
    container.querySelectorAll("[data-memo-input]").forEach((ta) => {
      ta.addEventListener("input", () => {
        const val = ta.value.trim();
        if (val) saved.memos[ta.dataset.memoInput] = val;
        else delete saved.memos[ta.dataset.memoInput];
        saveState();
      });
    });
    container.querySelectorAll("[data-peek-id]").forEach((btn) => {
      btn.addEventListener("click", () => openPeek(findItemById(btn.dataset.peekId)));
    });
    container.querySelectorAll("[data-peek-herb]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const h = findHerbByName(btn.dataset.peekHerb);
        if (h) openPeek(h, `처방 내 사용 형태: ${btn.dataset.usedAs}`);
      });
    });
    container.querySelectorAll(".blindable-efficacy, .blindable-mnemonic, .blindable-title").forEach((el) => {
      el.addEventListener("click", () => el.classList.toggle("revealed"));
    });
  }

  function openPeek(item, contextBanner = "") {
    if (!item) return;
    peekHistory.push({ item, contextBanner });
    drawPeek(item, contextBanner);
  }

  function drawPeek(item, contextBanner) {
    $("peekDrawer").classList.remove("hidden");
    $("peekBackBtn").classList.toggle("hidden", peekHistory.length <= 1);
    $("peekTypeBadge").textContent = item.type === "herb" ? "약재 연결" : "방제 연결";
    $("peekJumpBtn").onclick = () => {
      currentTab = item.type === "herb" ? "herbs" : item.type === "formula" ? "formulas" : "theory";
      currentCat = "ALL";
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === currentTab));
      render();
      const card = document.getElementById(`card-${item.id}`);
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        card.classList.add("highlight-flash");
        setTimeout(() => card.classList.remove("highlight-flash"), 1800);
      }
    };
    $("peekBody").innerHTML =
      (contextBanner ? `<div class="peek-context-banner">${escapeHtml(contextBanner)}</div>` : "") +
      renderCard(item);
    $("peekBody").querySelectorAll("[data-peek-id]").forEach((btn) => {
      btn.addEventListener("click", () => openPeek(findItemById(btn.dataset.peekId)));
    });
    $("peekBody").querySelectorAll("[data-peek-herb]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const h = findHerbByName(btn.dataset.peekHerb);
        if (h) openPeek(h, `처방 내 사용 형태: ${btn.dataset.usedAs}`);
      });
    });
  }

  // Event bindings
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentTab = btn.dataset.tab;
      currentCat = "ALL";
      render();
    });
  });

  document.querySelectorAll(".chk-filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".chk-filter-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      currentChkFilter = btn.dataset.chk;
      render();
    });
  });

  $("globalSearch").addEventListener("input", (e) => {
    currentQuery = e.target.value.trim();
    $("clearSearch").classList.toggle("hidden", !currentQuery);
    render();
  });

  $("clearSearch").addEventListener("click", () => {
    $("globalSearch").value = "";
    currentQuery = "";
    $("clearSearch").classList.add("hidden");
    render();
  });

  $("sortSelect").addEventListener("change", (e) => {
    currentSort = e.target.value;
    render();
  });

  $("toggleSidebarBtn").addEventListener("click", () => {
    const sb = $("categorySidebar");
    sb.classList.toggle("collapsed");
    $("toggleSidebarBtn").textContent = sb.classList.contains("collapsed") ? "▶" : "◀";
  });

  $("peekCloseBtn").addEventListener("click", () => {
    $("peekDrawer").classList.add("hidden");
    peekHistory = [];
  });

  $("peekBackBtn").addEventListener("click", () => {
    peekHistory.pop();
    const prev = peekHistory[peekHistory.length - 1];
    if (prev) drawPeek(prev.item, prev.contextBanner);
  });

  $("toggleBlindEfficacy").addEventListener("click", (e) => {
    document.body.classList.toggle("blind-efficacy");
    e.currentTarget.classList.toggle("active");
  });
  $("toggleBlindMnemonic").addEventListener("click", (e) => {
    document.body.classList.toggle("blind-mnemonic");
    e.currentTarget.classList.toggle("active");
  });
  $("toggleBlindTitle").addEventListener("click", (e) => {
    document.body.classList.toggle("blind-title");
    e.currentTarget.classList.toggle("active");
  });

  // Label modal
  $("editCheckLabelsBtn").addEventListener("click", () => {
    $("inputLabel1").value = saved.labels[1];
    $("inputLabel2").value = saved.labels[2];
    $("inputLabel3").value = saved.labels[3];
    $("labelModal").classList.remove("hidden");
  });
  $("closeLabelModal").addEventListener("click", () => $("labelModal").classList.add("hidden"));
  $("saveLabelsBtn").addEventListener("click", () => {
    saved.labels[1] = $("inputLabel1").value.trim() || "체크 1";
    saved.labels[2] = $("inputLabel2").value.trim() || "체크 2";
    saved.labels[3] = $("inputLabel3").value.trim() || "체크 3";
    saveState();
    $("labelModal").classList.add("hidden");
    render();
  });
  $("resetLabelsBtn").addEventListener("click", () => {
    saved.labels = { ...defaultState.labels };
    saveState();
    $("labelModal").classList.add("hidden");
    render();
  });

  // Backup Export / Import
  $("exportStateBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(saved, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "hanui_study_backup.json";
    a.click();
  });
  $("importStateInput").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        saved = { ...defaultState, ...parsed };
        saveState();
        render();
      } catch {
        alert("올바른 JSON 백업 파일이 아닙니다.");
      }
    };
    reader.readAsText(file);
  });

  // Shortcuts: Cmd+K / Esc
  document.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      $("globalSearch").focus();
    } else if (e.key === "Escape") {
      $("peekDrawer").classList.add("hidden");
      $("labelModal").classList.add("hidden");
    }
  });

  updateCounts();
  render();
})();
