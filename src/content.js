// Locus — Content Script
// Injects professional sidebar into DNA synthesis order pages

(function () {
  if (document.getElementById("locus-sidebar")) return;

  // ── SIDEBAR HTML ────────────────────────────────────────────────────────────

  const sidebar = document.createElement("div");
  sidebar.id = "locus-sidebar";
  sidebar.innerHTML = `
    <div id="locus-header">
      <div id="locus-logo" title="Click to expand">
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
          <circle cx="9" cy="9" r="8" stroke="#1c1917" stroke-width="1.4"/>
          <circle cx="9" cy="9" r="4.5" stroke="#1c1917" stroke-width="1" opacity="0.4"/>
          <circle cx="9" cy="9" r="1.8" fill="#1c1917"/>
          <line x1="9" y1="1" x2="9" y2="3.5" stroke="#1c1917" stroke-width="1.4" stroke-linecap="round"/>
          <line x1="9" y1="14.5" x2="9" y2="17" stroke="#1c1917" stroke-width="1.4" stroke-linecap="round"/>
          <line x1="1" y1="9" x2="3.5" y2="9" stroke="#1c1917" stroke-width="1.4" stroke-linecap="round"/>
          <line x1="14.5" y1="9" x2="17" y2="9" stroke="#1c1917" stroke-width="1.4" stroke-linecap="round"/>
        </svg>
        <span id="locus-logo-text">Locus</span>
      </div>
      <button id="locus-toggle" title="Minimize">−</button>
    </div>

    <div id="locus-body">

      <div id="locus-form">
        <div class="locus-field">
          <label>Researcher name</label>
          <input type="text" id="locus-name" placeholder="e.g. Sarah Chen" autocomplete="off"/>
        </div>
        <div class="locus-field">
          <label>Institution</label>
          <input type="text" id="locus-affiliation" placeholder="e.g. Harvard Medical School" autocomplete="off"/>
        </div>
        <div class="locus-field">
          <label>Ordered organism or sequence</label>
          <input type="text" id="locus-organism" placeholder="e.g. Influenza A, variola" autocomplete="off"/>
        </div>
        <button id="locus-analyze">Run screening</button>
      </div>

      <div id="locus-result" style="display:none;">
        <button id="locus-back">← New search</button>

        <div id="locus-fingerprint-wrap">
          <canvas id="locus-fingerprint-canvas" width="160" height="160"></canvas>
          <div id="locus-verdict"></div>
          <div id="locus-verdict-sub"></div>
        </div>

        <div id="locus-legend"></div>

        <div class="locus-section" id="locus-researcher-section">
          <div class="locus-section-header">Researcher</div>
          <div class="locus-section-body" id="locus-researcher-body"></div>
        </div>

        <div class="locus-section" id="locus-organisms-section">
          <div class="locus-section-header">Publication organisms</div>
          <div class="locus-section-body">
            <div id="locus-organisms-list"></div>
          </div>
        </div>

        <div class="locus-section" id="locus-summary-section" style="display:none;">
          <div class="locus-section-header">AI assessment</div>
          <div class="locus-section-body">
            <div id="locus-summary-text"></div>
          </div>
        </div>

        <div id="locus-not-found-msg" style="display:none;"></div>

        <div id="locus-alternates-block" style="display:none;">
          <div class="locus-section-header" style="padding:8px 12px;font-size:10.5px;text-transform:uppercase;letter-spacing:0.07em;color:#78716c;font-weight:600;">Wrong person?</div>
          <div id="locus-alternates-list"></div>
        </div>

        <div id="locus-trajectory-toggle-wrap" style="display:none;">
          <button id="locus-trajectory-btn">View research trajectory</button>
        </div>

        <div class="locus-section" id="locus-trajectory-section" style="display:none;">
          <div class="locus-section-header" style="display:flex;justify-content:space-between;align-items:center;">
            <span>Research trajectory</span>
            <button id="locus-trajectory-close">Hide</button>
          </div>
          <div class="locus-section-body" style="padding: 10px 12px 12px;">
            <div id="locus-trajectory-subtitle"></div>
            <canvas id="locus-trajectory-canvas" width="252" height="100"></canvas>
            <div id="locus-trajectory-legend"></div>
          </div>
        </div>

        <div class="locus-footer-note">
          Data sourced from ORCID &amp; NCBI PubMed
        </div>
      </div>

      <div id="locus-history-panel" style="display:none;">
        <div id="locus-history-header">
          <span>Screening log</span>
          <div style="display:flex;gap:8px;">
            <button id="locus-history-export">Export CSV</button>
            <button id="locus-history-clear">Clear</button>
          </div>
        </div>
        <div id="locus-history-list"></div>
      </div>

      <div id="locus-loading" style="display:none;">
        <div class="locus-spinner"></div>
        <div id="locus-loading-msg">Searching ORCID...</div>
      </div>

    </div>
  `;

  document.body.appendChild(sidebar);

  // ── AUTO-DETECT FROM PAGE ──────────────────────────────────────────────────

  function tryAutoDetect() {
    // Common field selectors across synthesis sites
    const nameSelectors = [
      'input[name*="name"]', 'input[placeholder*="name"]',
      'input[id*="name"]', 'input[autocomplete="name"]',
      'input[autocomplete="given-name"]', '#firstName', '#lastName',
      'input[name="firstName"]', 'input[name="lastName"]'
    ];
    const orgSelectors = [
      'input[name*="institution"]', 'input[placeholder*="institution"]',
      'input[name*="organization"]', 'input[placeholder*="organization"]',
      'input[name*="company"]', 'input[placeholder*="company"]',
      'input[id*="institution"]', 'input[id*="organization"]'
    ];

    let detectedName = "";
    let detectedOrg = "";

    for (const sel of nameSelectors) {
      const el = document.querySelector(sel);
      if (el && el.value && el.value.trim().length > 1) {
        detectedName = el.value.trim();
        break;
      }
    }

    for (const sel of orgSelectors) {
      const el = document.querySelector(sel);
      if (el && el.value && el.value.trim().length > 1) {
        detectedOrg = el.value.trim();
        break;
      }
    }

    if (detectedName) {
      document.getElementById("locus-name").value = detectedName;
      document.getElementById("locus-name").style.background = "#f0fdf4";
    }
    if (detectedOrg) {
      document.getElementById("locus-affiliation").value = detectedOrg;
      document.getElementById("locus-affiliation").style.background = "#f0fdf4";
    }

    if (detectedName || detectedOrg) {
      // Show subtle indicator that fields were auto-filled
      const hint = document.createElement("div");
      hint.style.cssText = "font-size:10px;color:#16a34a;margin-bottom:8px;";
      hint.textContent = "Fields auto-detected from page";
      const form = document.getElementById("locus-form");
      form.insertBefore(hint, form.firstChild);
    }
  }

  // Run after short delay to let page fields populate
  setTimeout(tryAutoDetect, 1500);

  // ── FINGERPRINT DRAWING ────────────────────────────────────────────────────

  function drawFingerprint(canvas, layers) {
    // layers: array of { color, opacity, broken } from outermost to innermost
    const ctx = canvas.getContext("2d");
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const maxR = 72;
    const minR = 10;
    const n = layers.length;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    layers.forEach((layer, i) => {
      const r = maxR - (i * (maxR - minR) / (n - 1));
      const ridgeCount = Math.max(2, 8 - i);
      const arcStep = (Math.PI * 2) / ridgeCount;

      ctx.strokeStyle = layer.color;
      ctx.globalAlpha = layer.opacity;
      ctx.lineWidth = 5.5 - i * 0.5;
      ctx.lineCap = "round";

      for (let j = 0; j < ridgeCount; j++) {
        const startAngle = j * arcStep + (i * 0.18);
        const endAngle = startAngle + arcStep * (layer.broken ? 0.55 : 0.82);

        ctx.beginPath();
        ctx.arc(cx, cy, r, startAngle, endAngle);
        ctx.stroke();

        // small gap/break for broken layers
        if (layer.broken && j % 2 === 0) {
          const breakAngle = startAngle + arcStep * 0.3;
          ctx.beginPath();
          ctx.arc(cx, cy, r, breakAngle, breakAngle + arcStep * 0.1);
          ctx.strokeStyle = "#faf9f7";
          ctx.globalAlpha = 1;
          ctx.lineWidth = 7;
          ctx.stroke();
          ctx.strokeStyle = layer.color;
          ctx.globalAlpha = layer.opacity;
          ctx.lineWidth = 5.5 - i * 0.5;
        }
      }
    });

    ctx.globalAlpha = 1;

    // center dot
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = layers[layers.length - 1].color;
    ctx.globalAlpha = layers[layers.length - 1].opacity;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function buildLayers(result) {
    const BLUE   = "#2563eb";
    const AMBER  = "#d97706";
    const RED    = "#dc2626";
    const GREY   = "#9ca3af";

    if (result.status === "not_found" || result.status === "error") {
      return [
        { color: GREY, opacity: 0.25, broken: true },
        { color: GREY, opacity: 0.25, broken: true },
        { color: GREY, opacity: 0.2,  broken: true },
        { color: GREY, opacity: 0.2,  broken: true },
        { color: GREY, opacity: 0.15, broken: true },
      ];
    }

    const r = result.researcher;
    const scoring = result.scoring;

    // Layer 1 — Identity verification (outermost)
    const identityColor = r.orcidId ? BLUE : GREY;
    const identityBroken = !r.orcidId;

    // Layer 2 — Publication depth
    const pubColor = r.publicationCount > 10 ? BLUE
      : r.publicationCount > 2 ? AMBER : RED;
    const pubBroken = r.publicationCount === 0;

    // Layer 3 — Organism breadth
    const breadth = r.organisms.length;
    const breadthColor = breadth > 5 ? BLUE : breadth > 1 ? AMBER : GREY;
    const breadthBroken = breadth === 0;

    // Layer 4 — Direct organism match (key layer)
    const isDirectMatch = scoring.label === "EXPECTED" || scoring.label === "PLAUSIBLE";
    const directColor = isDirectMatch ? BLUE
      : scoring.label === "ADJACENT" ? AMBER
      : scoring.label === "UNUSUAL" ? AMBER
      : RED;
    const directBroken = scoring.label === "ANOMALOUS" || scoring.label === "UNVERIFIABLE";

    // Layer 5 — Collaborator network (innermost)
    const hasCollabs = r.collaboratorOrganisms?.length > 0;
    const collabColor = hasCollabs ? BLUE : GREY;
    const collabBroken = !hasCollabs;

    return [
      { color: identityColor, opacity: 0.85, broken: identityBroken },
      { color: pubColor,      opacity: 0.80, broken: pubBroken },
      { color: breadthColor,  opacity: 0.75, broken: breadthBroken },
      { color: directColor,   opacity: 0.90, broken: directBroken },
      { color: collabColor,   opacity: 0.70, broken: collabBroken },
    ];
  }

  function buildLegend(layers) {
    const labels = [
      "Identity verified",
      "Publication depth",
      "Organism breadth",
      "Direct organism match",
      "Collaborator network"
    ];
    const el = document.getElementById("locus-legend");
    el.innerHTML = layers.map((l, i) => `
      <div class="locus-legend-row">
        <span class="locus-legend-dot" style="background:${l.color};opacity:${l.broken ? 0.35 : 0.9}"></span>
        <span>${labels[i]}</span>
        <span class="locus-legend-label">${l.broken ? "not found" : "verified"}</span>
      </div>
    `).join("");
  }

  // ── TOGGLE ─────────────────────────────────────────────────────────────────

  let collapsed = false;

  function setCollapsed(val) {
    collapsed = val;
    document.getElementById("locus-body").style.display = collapsed ? "none" : "block";
    document.getElementById("locus-toggle").style.display = collapsed ? "none" : "block";
    document.getElementById("locus-logo-text").style.display = collapsed ? "none" : "inline";
    sidebar.style.width = collapsed ? "44px" : "300px";
    sidebar.style.cursor = collapsed ? "pointer" : "default";
  }

  // Minus button minimizes
  document.getElementById("locus-toggle").addEventListener("click", (e) => {
    e.stopPropagation();
    setCollapsed(true);
  });

  // Logo click expands when collapsed
  document.getElementById("locus-logo").addEventListener("click", () => {
    if (collapsed) setCollapsed(false);
  });

  // Also clicking anywhere on collapsed sidebar expands it
  sidebar.addEventListener("click", () => {
    if (collapsed) setCollapsed(false);
  });

  // ── BACK ───────────────────────────────────────────────────────────────────

  document.getElementById("locus-back").addEventListener("click", () => {
    document.getElementById("locus-result").style.display = "none";
    document.getElementById("locus-form").style.display = "block";
  });

  // ── ANALYZE ────────────────────────────────────────────────────────────────

  document.getElementById("locus-analyze").addEventListener("click", async () => {
    const name = document.getElementById("locus-name").value.trim();
    const affiliation = document.getElementById("locus-affiliation").value.trim();
    const organism = document.getElementById("locus-organism").value.trim();

    if (!name || !organism) {
      alert("Please enter a researcher name and the ordered organism.");
      return;
    }

    showLoading("Searching ORCID...");

    const { geminiKey } = await chrome.storage.sync.get("geminiKey");

    const loadingSteps = [
      { msg: "Searching ORCID...", delay: 0 },
      { msg: "Fetching publications...", delay: 2000 },
      { msg: "Mapping organisms...", delay: 4500 },
      { msg: "Scoring order...", delay: 7000 },
    ];
    let loadingTimer = null;

    function startLoadingMessages() {
      loadingSteps.forEach(({ msg, delay }) => {
        const t = setTimeout(() => {
          const el = document.getElementById("locus-loading-msg");
          if (el) el.textContent = msg;
        }, delay);
        if (!loadingTimer) loadingTimer = [];
        loadingTimer.push(t);
      });
    }

    function clearLoadingMessages() {
      if (loadingTimer) loadingTimer.forEach(clearTimeout);
      loadingTimer = null;
    }

    startLoadingMessages();

    const CACHE_KEY = `locusCache_${name.toLowerCase().replace(/\s+/g, "_")}`;
    const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

    const doAnalyze = () => {
      // Check cache first
      chrome.storage.local.get(CACHE_KEY, (cached) => {
        const entry = cached[CACHE_KEY];
        if (entry && (Date.now() - entry.cachedAt) < CACHE_TTL) {
          // Use cached profile, but re-score with current organism
          clearLoadingMessages();
          hideLoading();
          const cachedResult = entry.result;
          // Update organism for this search
          cachedResult.orderOrganism = { name: organism, taxid: null };
          // Re-score
          chrome.runtime.sendMessage(
            { type: "RESCORE", payload: { cachedResult, orderOrganism: organism, geminiKey } },
            (response) => {
              if (response && response.success) {
                renderResult(response.result);
              } else {
                // Fall through to full analysis
                runFullAnalysis();
              }
            }
          );
          return;
        }
        runFullAnalysis();
      });
    };

    const runFullAnalysis = () => {
      chrome.runtime.sendMessage(
        { type: "ANALYZE", payload: { name, affiliation, orderOrganism: organism, geminiKey } },
        (response) => {
          clearLoadingMessages();
          hideLoading();
          if (chrome.runtime.lastError) {
            showError("Could not reach extension. Try reloading the page.");
            return;
          }
          if (!response || !response.success) {
            showError(response?.error || "Unknown error");
            return;
          }
          // Cache the result
          if (response.result.status === "found") {
            chrome.storage.local.set({
              [CACHE_KEY]: { result: response.result, cachedAt: Date.now() }
            });
          }
          renderResult(response.result);
        }
      );
    };

    chrome.runtime.sendMessage({ type: "PING" }, () => {
      if (chrome.runtime.lastError) { setTimeout(doAnalyze, 300); }
      else { doAnalyze(); }
    });
  });

  // ── RENDER ─────────────────────────────────────────────────────────────────

  function renderResult(result) {
    document.getElementById("locus-form").style.display = "none";
    document.getElementById("locus-result").style.display = "block";

    const { scoring } = result;

    // Draw fingerprint
    const canvas = document.getElementById("locus-fingerprint-canvas");
    const layers = buildLayers(result);
    drawFingerprint(canvas, layers);
    buildLegend(layers);

    // Verdict
    const verdictEl = document.getElementById("locus-verdict");
    verdictEl.textContent = scoring.label;

    const verdictColors = {
      "EXPECTED":     "#1d4ed8",
      "PLAUSIBLE":    "#1d4ed8",
      "ADJACENT":     "#b45309",
      "UNUSUAL":      "#b45309",
      "ANOMALOUS":    "#b91c1c",
      "UNVERIFIABLE": "#6b7280",
      "ERROR":        "#6b7280",
      "UNKNOWN ORGANISM": "#6b7280"
    };
    verdictEl.style.color = verdictColors[scoring.label] || "#1c1917";

    document.getElementById("locus-verdict-sub").textContent = scoring.explanation;

    // Not found state
    if (result.status === "not_found" || result.status === "error") {
      document.getElementById("locus-not-found-msg").style.display = "block";
      document.getElementById("locus-not-found-msg").textContent = result.message;
      document.getElementById("locus-researcher-section").style.display = "none";
      document.getElementById("locus-organisms-section").style.display = "none";
      // Still log to history
      const inputName = document.getElementById("locus-name").value.trim();
      const inputOrg = document.getElementById("locus-organism").value.trim();
      saveToHistory(inputName, null, inputOrg, scoring.label, verdictColors[scoring.label] || "#6b7280");
      return;
    }

    // Researcher block
    const r = result.researcher;
    document.getElementById("locus-researcher-body").innerHTML = `
      <div class="locus-detail-row">
        <span class="locus-detail-key">Name</span>
        <span class="locus-detail-val">${r.name}</span>
      </div>
      <div class="locus-detail-row">
        <span class="locus-detail-key">Affiliation</span>
        <span class="locus-detail-val">${r.currentAffiliation || "Unknown"}</span>
      </div>
      <div class="locus-detail-row">
        <span class="locus-detail-key">ORCID</span>
        <span class="locus-detail-val">
          <a href="https://orcid.org/${r.orcidId}" target="_blank">${r.orcidId}</a>
        </span>
      </div>
      <div class="locus-detail-row">
        <span class="locus-detail-key">Publications</span>
        <span class="locus-detail-val">${r.publicationCount} found</span>
      </div>
    `;

    // Organisms — highlight direct match
    const list = document.getElementById("locus-organisms-list");
    const orderOrgName = result.orderOrganism?.name?.toLowerCase() || "";
    if (r.organisms.length) {
      list.innerHTML = r.organisms.map(o => {
        const isMatch = o.name.toLowerCase().includes(orderOrgName) ||
          orderOrgName.includes(o.name.toLowerCase());
        return `<span class="locus-org-tag ${isMatch ? "match" : ""}" title="TAXID: ${o.taxid}">${o.name}</span>`;
      }).join("");
    } else {
      list.innerHTML = `<span style="font-size:12px;color:#a8a29e;font-style:italic;">No organisms identified in publications</span>`;
    }

    // AI summary
    if (result.summary) {
      document.getElementById("locus-summary-section").style.display = "block";
      document.getElementById("locus-summary-text").textContent = result.summary;
    }

    // Show trajectory button if data exists
    const hasTrajectory = result.researcher?.trajectory && result.researcher.trajectory.length >= 2;
    const toggleWrap = document.getElementById("locus-trajectory-toggle-wrap");
    if (hasTrajectory) {
      toggleWrap.style.display = "block";
    } else {
      toggleWrap.style.display = "none";
    }

    // Trajectory toggle
    document.getElementById("locus-trajectory-btn").onclick = () => {
      renderTrajectory(result);
      document.getElementById("locus-trajectory-section").style.display = "block";
      document.getElementById("locus-trajectory-toggle-wrap").style.display = "none";
    };

    document.getElementById("locus-trajectory-close").onclick = () => {
      document.getElementById("locus-trajectory-section").style.display = "none";
      if (hasTrajectory) document.getElementById("locus-trajectory-toggle-wrap").style.display = "block";
    };

    // Show alternate matches if available
    const alternatesBlock = document.getElementById("locus-alternates-block");
    const alternatesList = document.getElementById("locus-alternates-list");
    if (result.alternates && result.alternates.length > 0) {
      alternatesBlock.style.display = "block";
      alternatesList.innerHTML = result.alternates.map(a => `
        <div class="locus-alternate-row" data-orcid="${a.orcid}" data-name="${a.name}" data-affiliation="${a.affiliation || ""}">
          <div class="locus-alternate-name">${a.name}</div>
          <div class="locus-alternate-aff">${a.affiliation || "Unknown affiliation"}</div>
          <a href="https://orcid.org/${a.orcid}" target="_blank" class="locus-alternate-link">View ORCID</a>
        </div>
      `).join("");
    } else {
      alternatesBlock.style.display = "none";
    }

    // Save to session history
    const historyName = result.researcher?.name || document.getElementById("locus-name").value.trim();
    const historyOrcid = result.researcher?.orcidId || null;
    const historyOrganism = result.orderOrganism?.name || document.getElementById("locus-organism").value.trim();
    saveToHistory(historyName, historyOrcid, historyOrganism, scoring.label, verdictColors[scoring.label] || "#6b7280");
  }

  // ── TRAJECTORY VISUALIZATION ──────────────────────────────────────────────

  const HIGH_RISK_TAXIDS = new Set([
    "10255","632","1392","186538","11269","1491",
    "263","234","2697049","694009","1335626","121791","10244"
  ]);

  function renderTrajectory(result) {
    const section = document.getElementById("locus-trajectory-section");
    const canvas = document.getElementById("locus-trajectory-canvas");
    const subtitle = document.getElementById("locus-trajectory-subtitle");
    const legendEl = document.getElementById("locus-trajectory-legend");

    if (!result.researcher?.trajectory || result.researcher.trajectory.length < 2) {
      section.style.display = "none";
      return;
    }

    section.style.display = "block";
    const trajectory = result.researcher.trajectory;
    const orderTaxid = result.orderOrganism?.taxid;

    // Get year range
    const years = trajectory.map(t => t.year);
    const minYear = Math.min(...years);
    const maxYear = Math.max(...years);
    const yearRange = maxYear - minYear || 1;

    // Collect all unique organisms across all years
    const allTaxids = new Set();
    for (const yr of trajectory) {
      for (const o of yr.organisms) allTaxids.add(o.taxid);
    }

    // Assign colors to organisms
    const SAFE_COLORS = ["#2563eb","#7c3aed","#0891b2","#059669","#d97706"];
    const taxidColors = {};
    const taxidNames = {};
    let colorIdx = 0;

    for (const taxid of allTaxids) {
      const isHighRisk = HIGH_RISK_TAXIDS.has(taxid);
      const isOrdered = taxid === orderTaxid;
      taxidColors[taxid] = isOrdered ? "#dc2626"
        : isHighRisk ? "#f97316"
        : SAFE_COLORS[colorIdx++ % SAFE_COLORS.length];
    }

    // Get names
    for (const yr of trajectory) {
      for (const o of yr.organisms) taxidNames[o.taxid] = o.name;
    }

    // Draw
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    const padL = 8, padR = 8, padT = 12, padB = 20;
    const chartW = W - padL - padR;
    const chartH = H - padT - padB;

    ctx.clearRect(0, 0, W, H);

    // Grid lines
    ctx.strokeStyle = "#f0ece8";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padT + (chartH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(W - padR, y);
      ctx.stroke();
    }

    // Year labels
    ctx.fillStyle = "#a8a29e";
    ctx.font = "9px -apple-system, sans-serif";
    ctx.textAlign = "center";

    const labelYears = [minYear, Math.round((minYear + maxYear) / 2), maxYear];
    for (const yr of labelYears) {
      const x = padL + ((yr - minYear) / yearRange) * chartW;
      ctx.fillText(yr, x, H - 4);
    }

    // Draw organism lines
    for (const taxid of allTaxids) {
      const color = taxidColors[taxid];
      const isOrdered = taxid === orderTaxid;

      ctx.strokeStyle = color;
      ctx.lineWidth = isOrdered ? 2.5 : 1.5;
      ctx.globalAlpha = isOrdered ? 1 : 0.6;
      ctx.setLineDash(isOrdered ? [] : []);

      let started = false;
      ctx.beginPath();

      for (const yr of trajectory) {
        const org = yr.organisms.find(o => o.taxid === taxid);
        if (!org) continue;

        const x = padL + ((yr.year - minYear) / yearRange) * chartW;
        // Use relativeFocus (0-1 proportion) so y-axis shows research focus shift
        const focus = org.relativeFocus !== undefined ? org.relativeFocus
          : (org.count || 0) / Math.max(...trajectory.map(t =>
              Math.max(...t.organisms.map(o => o.count || 1))));
        const y = padT + chartH - focus * chartH;

        if (!started) { ctx.moveTo(x, y); started = true; }
        else ctx.lineTo(x, y);
      }

      ctx.stroke();

      // Dots at each data point
      for (const yr of trajectory) {
        const org = yr.organisms.find(o => o.taxid === taxid);
        if (!org) continue;
        const x = padL + ((yr.year - minYear) / yearRange) * chartW;
        const focus2 = org.relativeFocus !== undefined ? org.relativeFocus
          : (org.count || 0) / Math.max(...trajectory.map(t =>
              Math.max(...t.organisms.map(o => o.count || 1))));
        const y = padT + chartH - focus2 * chartH;
        ctx.beginPath();
        ctx.arc(x, y, isOrdered ? 3.5 : 2.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
    ctx.setLineDash([]);

    // Subtitle
    const hasOrderedInTrajectory = trajectory.some(yr =>
      yr.organisms.some(o => o.taxid === orderTaxid)
    );

    if (hasOrderedInTrajectory && orderTaxid) {
      // Detect capability acquisition pattern:
      // organism appears only recently (last 3 years) but not before = sudden shift
      const recentYears = trajectory.filter(yr => yr.year >= maxYear - 3);
      const olderYears = trajectory.filter(yr => yr.year < maxYear - 3);
      const recentHasOrdered = recentYears.some(yr =>
        yr.organisms.some(o => o.taxid === orderTaxid)
      );
      const olderHasOrdered = olderYears.some(yr =>
        yr.organisms.some(o => o.taxid === orderTaxid)
      );

      if (recentHasOrdered && !olderHasOrdered && HIGH_RISK_TAXIDS.has(orderTaxid)) {
        // Sudden recent interest in dangerous organism — flag as acquisition pattern
        subtitle.textContent = "Recent shift toward ordered organism detected";
        subtitle.style.color = "#d97706";
      } else if (recentHasOrdered) {
        subtitle.textContent = "Active research in ordered organism detected";
        subtitle.style.color = "#2563eb";
      } else {
        subtitle.textContent = "Historical research only — no recent activity";
        subtitle.style.color = "#78716c";
      }
    } else if (orderTaxid && HIGH_RISK_TAXIDS.has(orderTaxid)) {
      subtitle.textContent = "No trajectory overlap with ordered organism";
      subtitle.style.color = "#dc2626";
    } else {
      subtitle.textContent = "Publication trajectory by organism";
      subtitle.style.color = "#78716c";
    }
    subtitle.style.fontSize = "11px";
    subtitle.style.marginBottom = "8px";
    subtitle.style.display = "block";

    // Legend — show top organisms only
    const topTaxids = [...allTaxids].slice(0, 4);
    legendEl.innerHTML = topTaxids.map(taxid => `
      <span class="locus-traj-legend-item">
        <span style="display:inline-block;width:10px;height:3px;background:${taxidColors[taxid]};border-radius:2px;vertical-align:middle;margin-right:4px;"></span>
        <span style="font-size:10px;color:#78716c;">${(taxidNames[taxid] || taxid).split(' ').slice(0,2).join(' ')}</span>
      </span>
    `).join("");
  }

  function showLoading(msg) {
    document.getElementById("locus-form").style.display = "none";
    document.getElementById("locus-result").style.display = "none";
    document.getElementById("locus-loading").style.display = "flex";
    document.getElementById("locus-loading-msg").textContent = msg;
  }

  function hideLoading() {
    document.getElementById("locus-loading").style.display = "none";
  }

  function showError(msg) {
    hideLoading();
    document.getElementById("locus-form").style.display = "block";
    alert(`Locus: ${msg}`);
  }

  // ── SESSION HISTORY ────────────────────────────────────────────────────────

  let SESSION_HISTORY = [];

  // Load persisted history on init
  chrome.storage.local.get("locusHistory", (result) => {
    if (result.locusHistory) {
      SESSION_HISTORY = result.locusHistory;
      renderHistory();
    }
  });

  function saveToHistory(name, orcid, organism, scoringLabel, color) {
    const entry = {
      name,
      orcid,
      organism,
      scoringLabel,
      color,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      date: new Date().toLocaleDateString()
    };
    SESSION_HISTORY.unshift(entry);
    // Keep last 100 entries
    if (SESSION_HISTORY.length > 100) SESSION_HISTORY.pop();
    chrome.storage.local.set({ locusHistory: SESSION_HISTORY });
    renderHistory();
  }

  function renderHistory() {
    const panel = document.getElementById("locus-history-panel");
    const list = document.getElementById("locus-history-list");

    if (SESSION_HISTORY.length === 0) {
      panel.style.display = "none";
      return;
    }

    panel.style.display = "block";

    // Check for multi-order flag: same ORCID with different organisms
    const orcidMap = {};
    for (const e of SESSION_HISTORY) {
      if (!e.orcid) continue;
      if (!orcidMap[e.orcid]) orcidMap[e.orcid] = new Set();
      orcidMap[e.orcid].add(e.organism.toLowerCase());
    }

    const multiOrderORCIDs = Object.entries(orcidMap)
      .filter(([, orgs]) => orgs.size > 1)
      .map(([orcid]) => orcid);

    list.innerHTML = SESSION_HISTORY.map((e, i) => {
      const isMulti = e.orcid && multiOrderORCIDs.includes(e.orcid);
      return `
        <div class="locus-history-row ${isMulti ? "locus-history-flag" : ""}">
          <div class="locus-history-top">
            <span class="locus-history-name">${e.name}</span>
            <span class="locus-history-score" style="color:${e.color}">${e.scoringLabel}</span>
          </div>
          <div class="locus-history-bottom">
            <span class="locus-history-org">${e.organism}</span>
            <span class="locus-history-time">${e.timestamp}</span>
          </div>
          ${isMulti ? `<div class="locus-history-warning">Multiple organisms screened this session</div>` : ""}
        </div>
      `;
    }).join("");
  }

  document.getElementById("locus-history-clear").addEventListener("click", () => {
    SESSION_HISTORY.length = 0;
    chrome.storage.local.remove("locusHistory");
    renderHistory();
  });

  document.getElementById("locus-history-export").addEventListener("click", () => {
    if (SESSION_HISTORY.length === 0) return;
    const headers = ["Date", "Time", "Researcher", "ORCID", "Organism", "Verdict"];
    const rows = SESSION_HISTORY.map(e => [
      e.date || "",
      e.timestamp,
      e.name,
      e.orcid || "Not found",
      e.organism,
      e.scoringLabel
    ]);
    const csv = [headers, ...rows].map(r => r.map(v => '"'+ v +'"').join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `locus-screening-log-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

})();
