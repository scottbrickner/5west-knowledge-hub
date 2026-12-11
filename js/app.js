/* 5 West Knowledge Hub — static site app
   No build step, no framework: fetch data/cards.json once, route on
   location.hash, render client-side. */

(() => {
  "use strict";

  const RECENT_KEY = "5west.recentlyViewed";
  const RECENT_MAX = 8;

  // Anonymous view ping. Empty string = off. Paste the Power Automate
  // "When an HTTP request is received" URL here to turn it on. Sends page,
  // slug, pathway, track and week only -- never who is viewing.
  const PING_URL = "https://07d2d1382fcae951a4c91c6e7ca2f2.05.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/26/workflows/c97421defbf9453fb5c28fb7bf10fe75/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=uen6-rFlfv4ZYdlSP5fwqQEghTE91SACPGc5WWeJbdQ";
  const DEFAULT_PATHWAY = "ct"; // short links like #/pathway/newgrad resolve here

  let DATA = null;          // { cardTypes, acuities, cards }
  let CARDS_BY_SLUG = null; // Map slug -> card
  let PATHWAYS = [];        // data/pathways.json .pathways
  let CONCEPTS = new Map(); // concept id -> concept (data/precept.json)
  let BRING_TO_CLASS = "";
  let RECOVERY = null;      // data/recovery.json

  const state = {
    query: "",
    types: new Set(),
    acuities: new Set(),
    systems: new Set(),
  };

  const appEl = document.getElementById("app");
  const searchInput = document.getElementById("global-search");
  const searchClear = document.getElementById("global-search-clear");

  // ---------- utilities ----------

  function esc(str) {
    if (str == null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function typeInfo(code) {
    return DATA.cardTypes.find((t) => t.code === code) || { label: code, color: "#757575" };
  }

  function acuityInfo(code) {
    return DATA.acuities.find((a) => a.code === code) || { label: code, code };
  }

  function acuityIcon(code) {
    if (code === "emergent") {
      return '<svg class="acuity-icon" viewBox="0 0 16 16"><path d="M8 1.5 15 14H1L8 1.5Z" fill="currentColor"/></svg>';
    }
    if (code === "urgent") {
      return '<svg class="acuity-icon" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.4" fill="currentColor"/><path d="M8 4.4V8l2.6 1.6" stroke="#fff" stroke-width="1.3" fill="none" stroke-linecap="round"/></svg>';
    }
    return '<svg class="acuity-icon" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
  }

  function acuityMark(code) {
    const info = acuityInfo(code);
    return `<span class="acuity-mark ${esc(code)}">${acuityIcon(code)}${esc(info.label)}</span>`;
  }

  function getRecent() {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function pushRecent(slug) {
    try {
      let list = getRecent().filter((s) => s !== slug);
      list.unshift(slug);
      list = list.slice(0, RECENT_MAX);
      localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    } catch (e) {
      /* localStorage unavailable -- fine, recents just won't persist */
    }
  }

  // ---------- data loading ----------

  async function loadData() {
    const res = await fetch("data/cards.json");
    DATA = await res.json();
    CARDS_BY_SLUG = new Map(DATA.cards.map((c) => [c.slug, c]));
    // pathway data is optional: if it fails, the library still works
    try {
      const [pw, pr] = await Promise.all([
        fetch("data/pathways.json").then((r) => r.json()),
        fetch("data/precept.json").then((r) => r.json()),
      ]);
      PATHWAYS = pw.pathways || [];
      CONCEPTS = new Map((pr.concepts || []).map((c) => [c.id, c]));
      BRING_TO_CLASS = pr.bringToClass || "";
      RECOVERY = await fetch("data/recovery.json").then((r) => r.json()).catch(() => null);
    } catch (e) {
      console.warn("Pathway data unavailable", e);
    }
  }

  // ---------- anonymous view ping ----------

  function ping(payload) {
    if (!PING_URL) return;
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return;
    try {
      // text/plain + no-cors = no preflight; the flow parses the JSON string
      fetch(PING_URL, {
        method: "POST",
        mode: "no-cors",
        keepalive: true,
        body: JSON.stringify({ hub: "5w", ts: new Date().toISOString(), ...payload }),
      }).catch(() => {});
    } catch (e) {
      /* never let analytics break the page */
    }
  }

  // ---------- pathway helpers ----------

  function getPathway(id) {
    return PATHWAYS.find((p) => p.id === id);
  }

  function getTrack(pathway, trackId) {
    return pathway && (pathway.tracks || []).find((t) => t.id === trackId);
  }

  function trackLink(pathway, track, n) {
    const base = `#/pathway/${pathway.id}/${track.id}`;
    return n ? `${base}/${track.unitName}/${n}` : base;
  }

  // every pathway track/unit that teaches a given card slug
  function pathwayRefsForSlug(slug) {
    const refs = [];
    for (const concept of CONCEPTS.values()) {
      if (concept.slug !== slug && !(concept.alsoSee || []).includes(slug)) continue;
      const pathway = getPathway(concept.pathway);
      if (!pathway) continue;
      const stops = [];
      for (const track of pathway.tracks || []) {
        const stage = (track.stages || pathway.stages || []).find((st) => (st.concepts || []).includes(concept.id));
        const unit = (track.units || []).find((u) => (u.concepts || []).includes(concept.id));
        if (unit) stops.push({ track, n: unit.n, label: `${track.label} · ${track.unitShort} ${unit.n}`, href: trackLink(pathway, track, unit.n) });
        else if (stage) stops.push({ track, label: `${track.label} · ${stage.label}`, href: trackLink(pathway, track) });
      }
      refs.push({ concept, pathway, stops, primary: concept.slug === slug });
    }
    return refs;
  }

  // ---------- search + filter ----------

  function matchesQuery(card, q) {
    if (!q) return true;
    const hay = [
      card.title,
      card.quickAnswer,
      ...(card.condition || []),
      ...(card.procedure || []),
      ...(card.keywords || []),
    ]
      .filter(Boolean)
      .join(" ␟ ")
      .toLowerCase();
    return hay.includes(q);
  }

  function filteredCards() {
    const q = state.query.trim().toLowerCase();
    return DATA.cards.filter((c) => {
      if (!matchesQuery(c, q)) return false;
      if (state.types.size && !state.types.has(c.type)) return false;
      if (state.acuities.size && !state.acuities.has(c.acuity)) return false;
      if (state.systems.size) {
        const cardSystems = new Set(c.system || []);
        let hit = false;
        for (const s of state.systems) if (cardSystems.has(s)) { hit = true; break; }
        if (!hit) return false;
      }
      return true;
    });
  }

  // counts a facet dimension against every OTHER active filter + the search
  // query, but not its own dimension -- lets you multi-select within one
  // facet group instead of the first click zeroing out its own siblings
  function facetCounts(dimension) {
    const q = state.query.trim().toLowerCase();
    const counts = new Map();
    for (const c of DATA.cards) {
      if (!matchesQuery(c, q)) continue;
      if (dimension !== "types" && state.types.size && !state.types.has(c.type)) continue;
      if (dimension !== "acuities" && state.acuities.size && !state.acuities.has(c.acuity)) continue;
      if (dimension !== "systems" && state.systems.size) {
        const cardSystems = new Set(c.system || []);
        let hit = false;
        for (const s of state.systems) if (cardSystems.has(s)) { hit = true; break; }
        if (!hit) continue;
      }
      if (dimension === "types") {
        counts.set(c.type, (counts.get(c.type) || 0) + 1);
      } else if (dimension === "acuities") {
        counts.set(c.acuity, (counts.get(c.acuity) || 0) + 1);
      } else if (dimension === "systems") {
        for (const s of c.system || []) counts.set(s, (counts.get(s) || 0) + 1);
      }
    }
    return counts;
  }

  // ---------- rendering: library ----------

  function renderLibrary() {
    const results = filteredCards();
    const typeCounts = facetCounts("types");
    const acuityCounts = facetCounts("acuities");
    const systemCounts = facetCounts("systems");

    const allSystems = new Set();
    DATA.cards.forEach((c) => (c.system || []).forEach((s) => allSystems.add(s)));
    const systemList = [...allSystems].sort();

    const hasActiveFilters = state.types.size || state.acuities.size || state.systems.size || state.query;

    const recent = getRecent().map((slug) => CARDS_BY_SLUG.get(slug)).filter(Boolean);

    appEl.innerHTML = `
      ${recent.length ? `
        <div class="recent-strip">
          <h3>Recently viewed</h3>
          <div class="recent-chips">
            ${recent.map((c) => `
              <a class="recent-chip" href="#/card/${esc(c.slug)}">
                <span class="dot" style="background:${esc(typeInfo(c.type).color)}"></span>
                ${esc(c.title)}
              </a>
            `).join("")}
          </div>
        </div>
      ` : ""}

      <div class="library-layout">
        <aside class="facets">
          ${hasActiveFilters ? `<button class="clear-filters-btn" id="clear-filters">Clear filters</button>` : ""}

          <div class="facet-group">
            <h3>Type</h3>
            <div class="facet-list">
              ${DATA.cardTypes.map((t) => {
                const count = typeCounts.get(t.code) || 0;
                const active = state.types.has(t.code);
                return `
                  <div class="facet-row ${active ? "active" : ""}" data-dim="types" data-value="${esc(t.code)}" data-zero="${count === 0 && !active}">
                    <span class="facet-dot" style="background:${esc(t.color)}"></span>
                    <span class="facet-name">${esc(t.label)}</span>
                    <span class="facet-count">${count}</span>
                  </div>`;
              }).join("")}
            </div>
          </div>

          <div class="facet-group">
            <h3>Acuity</h3>
            <div class="facet-list">
              ${DATA.acuities.map((a) => {
                const count = acuityCounts.get(a.code) || 0;
                const active = state.acuities.has(a.code);
                return `
                  <div class="facet-row ${active ? "active" : ""}" data-dim="acuities" data-value="${esc(a.code)}" data-zero="${count === 0 && !active}">
                    ${acuityIcon(a.code)}
                    <span class="facet-name">${esc(a.label)}</span>
                    <span class="facet-count">${count}</span>
                  </div>`;
              }).join("")}
            </div>
          </div>

          <div class="facet-group">
            <h3>System</h3>
            <div class="facet-list">
              ${systemList.map((s) => {
                const count = systemCounts.get(s) || 0;
                const active = state.systems.has(s);
                return `
                  <div class="facet-row ${active ? "active" : ""}" data-dim="systems" data-value="${esc(s)}" data-zero="${count === 0 && !active}">
                    <span class="facet-name">${esc(s)}</span>
                    <span class="facet-count">${count}</span>
                  </div>`;
              }).join("")}
            </div>
          </div>
        </aside>

        <div class="results">
          <div class="results-head">
            <div class="results-count"><strong>${results.length}</strong> of ${DATA.cards.length} cards</div>
          </div>
          <div class="card-grid">
            ${results.length ? results.map(renderCardTile).join("") : `
              <div class="empty-state">
                <p>No cards match${state.query ? ` "${esc(state.query)}"` : ""}${hasActiveFilters ? " with the current filters" : ""}.</p>
                ${hasActiveFilters ? `<button class="clear-filters-btn" id="clear-filters-empty">Clear filters</button>` : ""}
              </div>`}
          </div>
        </div>
      </div>
    `;

    appEl.querySelectorAll("[data-dim]").forEach((row) => {
      row.addEventListener("click", () => {
        const dim = row.dataset.dim;
        const value = row.dataset.value;
        const set = state[dim];
        if (set.has(value)) set.delete(value); else set.add(value);
        renderLibrary();
      });
    });
    const clearBtn = document.getElementById("clear-filters") || document.getElementById("clear-filters-empty");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.types.clear();
        state.acuities.clear();
        state.systems.clear();
        state.query = "";
        searchInput.value = "";
        toggleSearchClear();
        renderLibrary();
      });
    }
  }

  function renderCardTile(c) {
    const t = typeInfo(c.type);
    const reviewedLabel = c.lastReviewed ? new Date(c.lastReviewed).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : null;
    return `
      <a class="card-tile" href="#/card/${esc(c.slug)}">
        <div class="card-tile-top">
          <span class="type-pill" style="background:${esc(t.color)}">${esc(t.label)}</span>
          ${acuityMark(c.acuity)}
        </div>
        <h3 class="card-title">${esc(c.title)}</h3>
        ${c.system && c.system.length ? `<div class="card-system-label">${esc(c.system.join(" · "))}</div>` : ""}
        <div class="card-quick-answer">${esc(c.quickAnswer || "")}</div>
        <div class="card-tile-bottom">
          <span>${c.version ? "v" + esc(c.version) : ""}</span>
          <span>${reviewedLabel ? "Reviewed " + esc(reviewedLabel) : ""}</span>
        </div>
      </a>
    `;
  }

  // ---------- rendering: card detail ----------

  function renderCardDetail(slug) {
    const c = CARDS_BY_SLUG.get(slug);
    if (!c) {
      appEl.innerHTML = `
        <div class="empty-state">
          <p>That card isn't in the Hub.</p>
          <a class="clear-filters-btn" href="#/">Back to Library</a>
        </div>`;
      return;
    }

    pushRecent(slug);
    const t = typeInfo(c.type);
    const reviewedLabel = c.lastReviewed ? new Date(c.lastReviewed).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : null;

    const jumpItems = c.sections.map((s) => {
      const cls = s.level >= 3 ? "rail-item sub" : "rail-item";
      return `<a class="${cls}" href="#/card/${esc(slug)}/section/${esc(s.secCode)}">${esc(s.heading)}</a>`;
    }).join("");

    const refItems = (c.references || []).map((r) => `
      <div class="rail-ref">
        ${r.type ? `<span class="ref-type">${esc(r.type)}</span><br>` : ""}
        ${esc(r.citation)}
      </div>
    `).join("") || `<div class="rail-empty">No references logged for this card.</div>`;

    const relatedItems = (c.related || []).map((r) => {
      const target = CARDS_BY_SLUG.get(r.targetSlug);
      if (!target) return "";
      const tt = typeInfo(target.type);
      return `
        <a class="rail-related-item" href="#/card/${esc(target.slug)}">
          <span class="dot" style="width:7px;height:7px;border-radius:50%;background:${esc(tt.color)};flex-shrink:0"></span>
          ${esc(target.title)}
        </a>`;
    }).join("") || `<div class="rail-empty">No related cards linked.</div>`;

    appEl.innerHTML = `
      <a class="back-to-library" href="#/">&larr; Back to Library</a>
      <nav class="crumb-bar">
        <a href="#/">Library</a>
        <span class="crumb-sep">›</span>
        <a href="#/?type=${esc(c.type)}">${esc(t.label)}</a>
        <span class="crumb-sep">›</span>
        <span class="crumb-current">${esc(c.title)}</span>
      </nav>

      <div class="detail-layout">
        <div class="detail-main">
          <div class="detail-head">
            <div class="detail-head-top">
              <span class="type-pill" style="background:${esc(t.color)}">${esc(t.label)}</span>
              ${acuityMark(c.acuity)}
            </div>
            <h1 class="detail-title">${esc(c.title)}</h1>
            <div class="detail-meta">
              ${c.version ? `<span><strong>v${esc(c.version)}</strong></span>` : ""}
              ${reviewedLabel ? `<span>Reviewed <strong>${esc(reviewedLabel)}</strong></span>` : `<span>Not yet SME-reviewed</span>`}
              ${c.system && c.system.length ? `<span>${esc(c.system.join(" · "))}</span>` : ""}
            </div>
            ${c.quickAnswerHtml ? `
              <div class="qa-callout">
                <span class="qa-label">Quick Answer</span>
                <div class="qa-callout-body">${c.quickAnswerHtml}</div>
              </div>
            ` : ""}
            ${renderCardPathwayBox(slug)}
          </div>

          <div class="sections">
            ${c.sections.map((s, i) => renderSection(s, i === 0)).join("")}
          </div>

          ${c.sourcePrecedence ? `
            <div class="section-block open" data-level="2">
              <div class="section-toggle" style="cursor:default">Source precedence</div>
              <div class="section-body" style="display:block;padding-top:0">${esc(c.sourcePrecedence)}</div>
            </div>
          ` : ""}
        </div>

        <aside class="rail">
          <div class="rail-box open">
            <button class="rail-toggle" data-rail-toggle>On this card <svg class="section-chevron" viewBox="0 0 8 12"><path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
            <div class="rail-list">${jumpItems}</div>
          </div>
          <div class="rail-box">
            <button class="rail-toggle" data-rail-toggle>References (${(c.references || []).length}) <svg class="section-chevron" viewBox="0 0 8 12"><path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
            <div class="rail-list">${refItems}</div>
          </div>
          <div class="rail-box">
            <button class="rail-toggle" data-rail-toggle>Related cards (${(c.related || []).length}) <svg class="section-chevron" viewBox="0 0 8 12"><path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
            <div class="rail-list">${relatedItems}</div>
          </div>
        </aside>
      </div>
    `;

    appEl.querySelectorAll("[data-rail-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => btn.closest(".rail-box").classList.toggle("open"));
    });
    appEl.querySelectorAll(".section-toggle[data-section-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => btn.closest(".section-block").classList.toggle("open"));
    });
  }

  // cards show the Ask only; Listen for / depth / cue live on the
  // preceptor pathway pages (Phase 2 decision)
  function renderCardPathwayBox(slug) {
    const refs = pathwayRefsForSlug(slug).filter((r) => r.primary);
    if (!refs.length) return "";
    return refs.map(({ concept, pathway, stops }) => `
      <div class="pw-cardbox">
        <div class="pw-cardbox-head">
          <span class="pw-eyebrow">${esc(pathway.title)}</span>
          <span class="pw-cardbox-concept">${esc(concept.title)}</span>
        </div>
        <p class="pw-cardbox-ask"><span>Your preceptor will ask</span>${esc(concept.ask)}</p>
        ${stops.length ? `<div class="pw-cardbox-stops">
          ${stops.map((st) => `<a href="${st.href}">${esc(st.label)}</a>`).join("")}
        </div>` : ""}
        ${BRING_TO_CLASS ? `<p class="pw-cardbox-bring">${esc(BRING_TO_CLASS)}</p>` : ""}
      </div>`).join("");
  }

  // ---------- rendering: pathways ----------

  function renderPathwayIndex() {
    appEl.innerHTML = `
      <a class="back-to-library" href="#/">&larr; Back to Library</a>
      <div class="pw-index">
        <span class="pw-eyebrow">Pathways</span>
        <h1 class="pw-title">Pathways</h1>
        <p class="pw-lede">Preceptor views. Orientation pathways run by week or shift; skill pathways run by stage. Each one says what to ask at the bedside and what counts.</p>
        ${(() => {
          const shelf = (list) => list.map((p) => `
          <section class="pw-index-block">
            <h2>${esc(p.title)} <span class="pw-unit">${esc(p.longTitle || p.unit || "")}</span></h2>
            ${p.status === "draft" ? `<span class="pw-flag">Draft</span>` : ""}${p.goLive === false ? ` <span class="pw-flag pw-flag-ready">Readiness · not live on 5 West</span>` : ""}
            ${p.id === "ct" && RECOVERY ? `<a class="pw-index-recovery" href="#/recovery"><strong>${esc(RECOVERY.title)}</strong><span>The 5 West standard: primary RN and second nurse, what counts, the emergency walkthrough</span></a>` : ""}
            ${p.refresh ? `<a class="pw-index-recovery" href="#/refresh/${esc(p.id)}"><strong>${esc(refreshTitle(p))}</strong><span>${esc(p.refreshBlurb || "5-minute refresh")}</span></a>` : ""}
            <div class="pw-index-tracks">
              ${(p.tracks || []).map((t) => `
                <a class="pw-index-track" href="${trackLink(p, t)}">
                  <strong>${esc(t.longLabel || t.label)}</strong>
                  <span>${p.type === "skill" ? esc(t.benner) : `${t.length} ${esc(t.unitName)}s · ${esc(t.benner)}`}</span>
                </a>`).join("")}
            </div>
          </section>`).join("");
          const orient = PATHWAYS.filter((p) => p.type !== "skill");
          const skills = PATHWAYS.filter((p) => p.type === "skill");
          if (!PATHWAYS.length) return `<div class="empty-state"><p>No pathways published yet.</p></div>`;
          return `${orient.length ? `<div class="pw-shelf-label">Orientation pathways</div>${shelf(orient)}` : ""}
                  ${skills.length ? `<div class="pw-shelf-label">Skill pathways</div><p class="pw-lede" style="margin-bottom:0">One skill at any point in a career: Learn → See → Assist → Do with a preceptor → Validated.</p>${shelf(skills)}` : ""}`;
        })()}
      </div>`;
  }

  function renderConceptBlock(concept, track, pathway) {
    if (!concept) return "";
    const neverSkip = (track.neverSkip || []).some((n) => n.concept === concept.id);
    const card = concept.slug ? CARDS_BY_SLUG.get(concept.slug) : null;
    const cardHref = card ? `#/card/${esc(card.slug)}?from=${esc(track.id)}` : null;
    const also = (concept.alsoSee || []).map((s) => CARDS_BY_SLUG.get(s)).filter(Boolean);
    const depth = concept.depth && concept.depth[track.id];
    const xlinks = (concept.seeAlsoConcepts || []).map((x) => {
      const xp = getPathway(x.pathway);
      const xc = CONCEPTS.get(x.concept);
      if (!xp || !xc) return "";
      const xt = getTrack(xp, track.id) || xp.tracks[0];
      return `<a href="#/pathway/${esc(xp.id)}/${esc(xt.id)}?at=${esc(xc.id)}">${esc(xp.title)}: ${esc(xc.title)}</a>`;
    }).filter(Boolean);
    return `
      <article class="pw-concept">
        <header class="pw-concept-head">
          <h4>${esc(concept.title)}${neverSkip ? ` <span class="pw-ns-tag">Never skip</span>` : ""}</h4>
          ${cardHref ? `<a class="pw-cardlink" href="${cardHref}">Open card →</a>` : `<span class="pw-nocard">${esc(concept.slugNote || "No card yet")}</span>`}
        </header>
        ${concept.held ? `<div class="pw-held"><strong>On hold.</strong> ${esc(concept.held)}</div>` : ""}
        <p class="pw-why">${esc(concept.why)}</p>
        <dl class="pw-prompts">
          <div><dt>Ask</dt><dd>${esc(concept.ask)}</dd></div>
          <div><dt>Listen for</dt><dd>${esc(concept.listenFor)}</dd></div>
          ${depth ? `<div class="pw-depth"><dt>${esc(track.depthLabel || `Enough for ${track.label.toLowerCase()}`)}</dt><dd>${esc(depth)}</dd></div>` : ""}
          <div><dt>If stuck, cue</dt><dd>${esc(concept.cue)}</dd></div>
        </dl>
        ${xlinks.length ? `<div class="pw-also">Related skill: ${xlinks.join(" · ")}</div>` : ""}
        ${also.length ? `<div class="pw-also">Also see: ${also.map((c) => `<a href="#/card/${esc(c.slug)}?from=${esc(track.id)}">${esc(c.title)}</a>`).join(" · ")}</div>` : ""}
        ${(concept.unverified || []).length ? `
          <details class="pw-unverified">
            <summary>Unverified (${concept.unverified.length})</summary>
            <ul>${concept.unverified.map((u) => `<li>${esc(u)}</li>`).join("")}</ul>
          </details>` : ""}
      </article>`;
  }

  function renderPathway(pathway, track, focusN) {
    const phases = new Map((pathway.phases || []).map((p) => [p.id, p]));
    const L = track.length;
    const pct = (n) => ((n - 1) / L) * 100;

    // phase spine: one shared order of phases, positioned on this track's own scale
    const spine = `
      <div class="pw-spine" style="--units:${L}">
        <div class="pw-spine-ticks">
          ${Array.from({ length: L }, (_, i) => `<a href="${trackLink(pathway, track, i + 1)}" class="pw-tick ${focusN === i + 1 ? "on" : ""}">${i + 1}</a>`).join("")}
        </div>
        <div class="pw-spine-bars">
          ${(track.phaseSpans || []).map((s) => {
            const ph = phases.get(s.phase) || { label: s.phase };
            return `<div class="pw-bar pw-bar-${esc(s.phase)}" style="left:${pct(s.from)}%;width:${((s.to - s.from + 1) / L) * 100}%" title="${esc(ph.role || "")}">
              <span>${esc(ph.label)}</span><em>${esc(s.label)}</em>
            </div>`;
          }).join("")}
        </div>
      </div>`;

    const phaseFor = (n) => (track.phaseSpans || []).find((s) => n >= s.from && n <= s.to);
    const unitFor = (n) => n && (track.units || []).find((u) => n >= u.n && n <= (u.to || u.n));
    const focusUnit = unitFor(focusN);
    const conceptLabel = track.conceptLabel || "Class covers, then precept at the bedside";
    const emptyLabel = track.emptyLabel || "No new concepts. Keep rating what class has covered.";

    // checklist tracks (new hire): pinned never-skip items, linked to their concept
    const extraBoxes = (track.boxes || []).map((bx) => `
      <div class="pw-neverskip pw-box-${esc(bx.style || "plain")}">
        <span class="pw-week-label">${esc(bx.title)}</span>
        <ul>${(bx.items || []).map((n) => {
          const c = CONCEPTS.get(n.concept);
          const u = c && (track.units || []).find((x) => (x.concepts || []).includes(c.id));
          return `<li><strong>${esc(n.item)}</strong>${c ? ` <a href="${trackLink(pathway, track, u ? u.n : null)}">${esc(c.title)}</a>` : ""}</li>`;
        }).join("")}</ul>
        ${bx.note ? `<p class="pw-side-note">${esc(bx.note)}</p>` : ""}
      </div>`).join("");
    const neverSkipBox = (track.neverSkip || []).length ? `
      <div class="pw-neverskip">
        <span class="pw-week-label">Never skip on 5 West, whatever they've done before</span>
        <ul>${track.neverSkip.map((n) => {
          const c = CONCEPTS.get(n.concept);
          const u = c && (track.units || []).find((x) => (x.concepts || []).includes(c.id));
          return `<li><strong>${esc(n.item)}</strong>${c ? ` <a href="${trackLink(pathway, track, u ? u.n : null)}">${esc(c.title)}</a>` : ""}</li>`;
        }).join("")}</ul>
        ${track.signOffRule ? `<p class="pw-side-note">${esc(track.signOffRule)}</p>` : ""}
      </div>` : "";

    const rows = (track.units || []).map((u) => {
      const span = phaseFor(u.n);
      const ph = span && phases.get(span.phase);
      const concepts = (u.concepts || []).map((id) => CONCEPTS.get(id)).filter(Boolean);
      return `
        <section class="pw-week ${focusUnit === u ? "focus" : ""}" id="pw-${esc(track.unitName)}-${u.n}">
          <div class="pw-week-num">
            <span>${esc(track.unitPrefix || "")}${esc(u.to ? (track.unitShortPlural || track.unitShort) : track.unitShort)}</span><strong>${u.to ? `${u.n}–${u.to}` : u.n}</strong>
            ${ph ? `<em class="pw-phase-tag pw-bar-${esc(span.phase)}">${esc(ph.label)}</em>` : ""}
          </div>
          <div class="pw-week-body">
            ${u.milestone ? `<div class="pw-week-milestone"><span class="pw-week-label">Recovery milestone</span><p>${esc(u.milestone)}</p></div>` : ""}
            ${u.note ? `<p class="pw-week-note">${esc(u.note)}</p>` : ""}
            ${concepts.length ? `
              <div class="pw-week-label">${esc(conceptLabel)}</div>
              ${concepts.map((c) => renderConceptBlock(c, track, pathway)).join("")}
            ` : `<p class="pw-week-empty">${esc(emptyLabel)}</p>`}
          </div>
        </section>`;
    }).join("");

    appEl.innerHTML = `
      <a class="back-to-library" href="#/pathways">&larr; All pathways</a>
      <nav class="crumb-bar">
        <a href="#/">Library</a><span class="crumb-sep">›</span>
        <a href="#/pathways">Pathways</a><span class="crumb-sep">›</span>
        <span class="crumb-current">${esc(pathway.title)} · ${esc(track.label)}</span>
      </nav>

      <header class="pw-head">
        <div>
          <span class="pw-eyebrow">${esc(pathway.audience || "Preceptor view")} · ${esc(pathway.unit || "")}</span>
          <h1 class="pw-title">${esc(pathway.title)}: ${esc(track.longLabel || track.label)}</h1>
          <div class="pw-tracks">
            ${(pathway.tracks || []).map((t) => `<a href="${trackLink(pathway, t)}" class="${t.id === track.id ? "on" : ""}">${esc(t.label)}</a>`).join("")}
          </div>
        </div>
        <dl class="pw-facts">
          <div><dt>Benner level</dt><dd>${esc(track.benner)}</dd></div>
          <div><dt>Length</dt><dd>${track.length} ${esc(track.unitName)}s on 5 West</dd></div>
          <div><dt>Focus</dt><dd>${esc(track.focus)}</dd></div>
          <div><dt>Rating</dt><dd>${esc(track.ratingRule || "")}</dd></div>
        </dl>
      </header>

      ${pathway.status === "draft" ? `<div class="pw-draft"><strong>Draft.</strong> ${esc(pathway.draftNote || "")}</div>` : ""}

      <div class="pw-section-label">Fresh post-op recovery <a class="pw-label-link" href="#/recovery">How to run one →</a></div>
      ${spine}

      <div class="pw-layout">
        <div class="pw-weeks">${neverSkipBox}${extraBoxes}${rows}</div>
        <aside class="pw-side">
          <div class="pw-sidebox">
            <h3>How to use this page</h3>
            <ul>${(track.principles || pathway.principles || []).map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
          </div>
          <div class="pw-sidebox">
            <h3>Recovery roles <a class="pw-label-link" href="#/recovery">Full standard →</a></h3>
            <dl class="pw-roles">${(pathway.phases || []).map((p) => `<div><dt>${esc(p.label)}</dt><dd>${esc(p.role)}</dd></div>`).join("")}</dl>
          </div>
          ${pathway.release ? `
            <div class="pw-sidebox">
              <h3>${esc(pathway.release.title)}</h3>
              <ul>${pathway.release.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>
              <p class="pw-side-note">${esc(pathway.release.note)}</p>
            </div>` : ""}
          ${BRING_TO_CLASS ? `<div class="pw-sidebox"><h3>Every concept</h3><p class="pw-side-note">${esc(BRING_TO_CLASS)}</p></div>` : ""}
        </aside>
      </div>`;

    if (focusN) {
      requestAnimationFrame(() => {
        const el = focusUnit && document.getElementById(`pw-${track.unitName}-${focusUnit.n}`);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    } else {
      window.scrollTo(0, 0);
    }
  }

  // ---------- skill pathways ----------

  // teaching waveform for IABP timing on 1:2: three beats, the first diastole augmented
  function iabpWave(mode) {
    const B = [[0,60],[0.06,64],[0.12,108],[0.18,120],[0.26,108],[0.33,92],[0.35,86]];
    const runoff = (t0) => [[t0 + 0.02, 90], [t0 + 0.2, 80], [t0 + 0.45, 70], [t0 + 0.65, 62]];
    let aug, inflT, deflT;
    if (mode === "early-inflation") {
      aug = [[0,60],[0.06,64],[0.12,108],[0.18,120],[0.24,121],[0.29,134],[0.4,133],[0.6,124],[0.85,110],[0.93,62],[0.97,52]];
      inflT = 0.24; deflT = 0.97;
    } else if (mode === "late-inflation") {
      aug = [...B,[0.38,90],[0.43,82],[0.47,84],[0.53,122],[0.65,118],[0.85,106],[0.93,60],[0.97,52]];
      inflT = 0.47; deflT = 0.97;
    } else if (mode === "early-deflation") {
      aug = [...B,[0.37,124],[0.42,134],[0.55,128],[0.66,120],[0.71,56],[0.78,54],[0.9,58],[0.97,60]];
      inflT = 0.35; deflT = 0.73;
    } else if (mode === "late-deflation") {
      aug = [...B,[0.37,124],[0.42,134],[0.6,126],[0.85,114],[0.98,100],[1.02,86]];
      inflT = 0.35; deflT = 1.02;
    } else {
      aug = [...B,[0.37,124],[0.42,134],[0.6,126],[0.85,112],[0.93,62],[0.97,52]];
      inflT = 0.35; deflT = 0.97;
    }
    const shift = (pts, dt) => pts.map(([t, v]) => [t + dt, v]);
    const lateDef = mode === "late-deflation";
    const eDef = mode === "early-deflation";
    const assistedSys = lateDef
      ? [[1.06,96],[1.14,108],[1.2,114],[1.28,108],[1.34,92],[1.36,86]]
      : [[1.06,eDef ? 70 : 62],[1.12,eDef ? 112 : 100],[1.18,eDef ? 122 : 110],[1.26,100],[1.33,88],[1.35,84]];
    const pts = [...aug, ...assistedSys, ...runoff(1.35).slice(0, 4), ...shift(B, 2), ...runoff(2.35)];
    const W = 640, H = 230, x0 = 34, x1 = W - 10, y = (v) => H - 24 - (v - 40) * ((H - 44) / 100);
    const X = (t) => x0 + (t / 3) * (x1 - x0);
    // Catmull-Rom to Bezier
    const P = pts.map(([t, v]) => [X(t), y(v)]);
    let d = `M${P[0][0].toFixed(1)},${P[0][1].toFixed(1)}`;
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    const valAt = (t) => { let best = pts[0]; for (const q of pts) if (Math.abs(q[0] - t) < Math.abs(best[0] - t)) best = q; return best[1]; };
    const ref = (v, label, below) => `<line x1="${x0}" x2="${x1}" y1="${y(v)}" y2="${y(v)}" class="iw-ref"/><text x="${x1}" y="${y(v) + (below ? 13 : -4)}" class="iw-reflabel" text-anchor="end">${label}</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="iw-svg" role="img" aria-label="Arterial waveform on 1:2, ${mode.replace("-", " ")}">
      ${ref(120, "unassisted systole")}${ref(60, "unassisted end-diastolic", true)}
      <rect x="${X(0.3)}" y="12" width="${X(1.05) - X(0.3)}" height="${H - 36}" class="iw-band"/>
      <text x="${X(0.32)}" y="24" class="iw-bandlabel">balloon cycle (1:2)</text>
      <path d="${d}" class="iw-line"/>
      <circle cx="${X(inflT)}" cy="${y(valAt(inflT))}" r="5" class="iw-infl"/>
      <circle cx="${X(deflT)}" cy="${y(valAt(deflT))}" r="5" class="iw-defl"/>
      <text x="${X(0.06)}" y="${H - 6}" class="iw-axis">unassisted beat</text>
      <text x="${X(1.08)}" y="${H - 6}" class="iw-axis">assisted beat</text>
      <text x="${X(2.06)}" y="${H - 6}" class="iw-axis">unassisted beat</text>
    </svg>`;
  }

  function mountTimingWidget(root, timing) {
    const box = root.querySelector("[data-iabp-timing]");
    if (!box || !timing) return;
    const show = (id) => {
      const m = timing.modes.find((x) => x.id === id) || timing.modes[0];
      box.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m.id)));
      box.querySelector(".iw-fig").innerHTML = iabpWave(m.id);
      box.querySelector(".iw-info").innerHTML = `
        <div><span class="pw-week-label">What you see</span><ul>${m.see.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></div>
        <div><span class="pw-week-label">What it does</span><p>${esc(m.does)}</p></div>
        <div><span class="pw-week-label">Fix</span><p>${esc(m.fix)}</p></div>`;
    };
    box.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => show(b.dataset.mode)));
    show("normal");
  }

  function timingWidgetHtml(timing) {
    if (!timing) return "";
    return `
      <div class="iw" data-iabp-timing>
        <div class="iw-head"><span class="pw-week-label">Timing on 1:2</span><p>${esc(timing.intro)}</p></div>
        <div class="iw-modes">${timing.modes.map((m) => `<button type="button" data-mode="${esc(m.id)}">${esc(m.label)}</button>`).join("")}</div>
        <div class="iw-fig"></div>
        <div class="iw-key"><span class="iw-dot infl"></span>inflation <span class="iw-dot defl"></span>deflation</div>
        <div class="iw-info"></div>
        <p class="pw-side-note">${esc(timing.source)}</p>
      </div>`;
  }

  function refreshTitle(p) { return p.refreshTitle || "Before the next case"; }

  // go/no-go card: every item must be yes before the pull
  function goNoGoHtml(g) {
    return `
      <div class="gg">
        <div class="gg-head"><span class="pw-week-label">${esc(g.title)}</span>${g.note ? `<p>${esc(g.note)}</p>` : ""}</div>
        <div class="gg-cols">${g.groups.map((gr) => `
          <div class="gg-col"><h4>${esc(gr.label)}</h4><ul>${gr.items.map((i) => `<li><span class="gg-box" aria-hidden="true"></span>${esc(i)}</li>`).join("")}</ul></div>`).join("")}
        </div>
        ${g.stop ? `<p class="gg-stop"><strong>Any box empty?</strong> ${esc(g.stop)}</p>` : ""}
        ${g.source ? `<p class="pw-side-note">${esc(g.source)}</p>` : ""}
      </div>`;
  }

  // pressure-time ladder: minimum manual pressure by sheath type
  function ladderHtml(l) {
    const max = Math.max(...l.rungs.map((r) => r.min));
    return `
      <div class="lad">
        <span class="pw-week-label">${esc(l.title)}</span>
        ${l.intro ? `<p class="lad-intro">${esc(l.intro)}</p>` : ""}
        <div class="lad-rows">${l.rungs.map((r) => `
          <div class="lad-row">
            <div class="lad-label"><strong>${esc(r.label)}</strong>${r.sub ? `<span>${esc(r.sub)}</span>` : ""}</div>
            <div class="lad-track"><div class="lad-bar lad-${esc(r.tone || "art")}" style="width:${(r.min / max) * 100}%"><span>${esc(r.text)}</span></div></div>
          </div>`).join("")}
        </div>
        ${l.foot ? `<p class="lad-foot">${esc(l.foot)}</p>` : ""}
        ${l.source ? `<p class="pw-side-note">${esc(l.source)}</p>` : ""}
      </div>`;
  }

  // check-schedule strip: blocks sized by elapsed time
  function scheduleHtml(sc) {
    const total = sc.blocks.reduce((a, b) => a + b.every * b.times, 0);
    return `
      <div class="sch">
        <span class="pw-week-label">${esc(sc.title)}</span>
        <div class="sch-strip">${sc.blocks.map((b) => `
          <div class="sch-block" style="flex:${b.every * b.times}">
            <div class="sch-ticks">${Array.from({ length: b.times }, () => `<i></i>`).join("")}</div>
            <strong>${esc(b.label)}</strong><span>${esc(b.sub || "")}</span>
          </div>`).join("")}
        </div>
        <div class="sch-axis"><span>${esc(sc.start || "Pull")}</span><span>${esc(sc.end || `~${Math.round(total / 60)} h`)}</span></div>
        ${sc.checks ? `<p class="sch-checks"><strong>Each check:</strong> ${esc(sc.checks)}</p>` : ""}
        ${sc.note ? `<p class="pw-side-note">${esc(sc.note)}</p>` : ""}
      </div>`;
  }

  function stageWidget(name, pathway, track) {
    const get = (k) => (track && track[k]) || pathway[k];
    if (name === "waveform") return timingWidgetHtml(pathway.timing);
    if (name === "gonogo" && get("goNoGo")) return goNoGoHtml(get("goNoGo"));
    if (name === "ladder" && get("ladder")) return ladderHtml(get("ladder"));
    if (name === "schedule" && get("schedule")) return scheduleHtml(get("schedule"));
    if (name === "schedule2" && get("schedule2")) return scheduleHtml(get("schedule2"));
    if (name === "femostop" && get("femostop")) return femoStopHtml(get("femostop"));
    if (name === "deflate" && get("deflate")) return deflateHtml(get("deflate"));
    if (name === "crrtcalc" && get("crrtcalc")) return crrtCalcHtml(get("crrtcalc"));
    if (name === "circuit" && get("circuit")) return circuitHtml(get("circuit"));
    if (name === "box" && get("doseBox")) return boxHtml(get("doseBox"));
    if (name === "positions" && get("positions")) return positionsHtml(get("positions"));
    if (name === "purgedrill" && get("purgeDrill")) return purgeDrillHtml(get("purgeDrill"));
    if (name === "devstrip" && get("devStrip")) return devStripHtml(get("devStrip"));
    return "";
  }

  // ---------- Impella: stylized position patterns ----------
  function impTrace(kind, W, H) {
    const pts = [];
    const beats = 3, per = W / beats;
    for (let x = 0; x <= W; x += 2) {
      const ph = (x % per) / per; // 0..1 within beat
      let v;
      const sys = ph < 0.35 ? Math.sin(Math.PI * ph / 0.35) : 0; // systolic hump
      if (kind === "aortic") v = 0.45 + 0.45 * sys - (ph > 0.35 ? 0.12 * (ph - 0.35) : 0) + (ph > 0.36 && ph < 0.42 ? -0.05 : 0);
      else if (kind === "ventricular") v = 0.05 + 0.85 * sys;
      else if (kind === "extrapeak") v = 0.45 + 0.4 * sys + (ph > 0.06 && ph < 0.14 ? 0.18 * Math.sin(Math.PI * (ph - 0.06) / 0.08) : 0) - (ph > 0.35 ? 0.12 * (ph - 0.35) : 0);
      else if (kind === "damped") v = 0.5 + 0.1 * sys;
      else if (kind === "pulsatile") v = 0.4 + 0.35 * sys;
      else if (kind === "flat") v = 0.55 + 0.015 * Math.sin(x / 3);
      else if (kind === "lowpuls") v = 0.5 + 0.08 * sys;
      pts.push(`${x},${(H - 4 - v * (H - 8)).toFixed(1)}`);
    }
    return pts.join(" ");
  }
  function positionsHtml(c) {
    const W = 240, H = 64;
    return `
      <div class="iw ip">
        <div class="iw-head"><span class="pw-week-label">${esc(c.title)}</span><p>${esc(c.intro)}</p></div>
        <div class="ip-grid">${c.patterns.map((p) => `
          <div class="ip-card ${p.ok ? "ok" : ""}">
            <h4>${esc(p.label)}</h4>
            <div class="ip-pair">
              <div><span>Placement signal</span><svg viewBox="0 0 ${W} ${H}" class="ip-svg"><polyline points="${impTrace(p.placement, W, H)}" class="ip-l ip-ps"/></svg></div>
              <div><span>Motor current</span><svg viewBox="0 0 ${W} ${H}" class="ip-svg"><polyline points="${impTrace(p.motor, W, H)}" class="ip-l ip-mc"/></svg></div>
            </div>
            <p>${esc(p.text)}</p>
            ${p.act ? `<p class="ip-act"><strong>Do:</strong> ${esc(p.act)}</p>` : ""}
          </div>`).join("")}</div>
        <p class="ip-label">Illustration, not a console capture.</p>
        <p class="pw-side-note">${esc(c.source)}</p>
      </div>`;
  }

  // ---------- Impella: 90-second purge change drill ----------
  function purgeDrillHtml(d) {
    return `<div class="iw pd" data-purgedrill="${esc(JSON.stringify(d))}">
      <div class="iw-head"><span class="pw-week-label">${esc(d.title)}</span><p>${esc(d.intro)}</p></div>
      <div class="pd-top"><div class="pd-clock" aria-live="polite">90</div><div class="pd-status">Clock starts when you disconnect the luer.</div><button type="button" class="pd-reset">Start over</button></div>
      <div class="pd-cols"><div><h4>Steps (shuffled)</h4><div class="pd-pool"></div></div><div><h4>Your order</h4><ol class="pd-done"></ol></div></div>
      <div class="pd-fb" aria-live="polite"></div>
      <p class="pw-side-note">${esc(d.source)}</p></div>`;
  }
  function mountPurgeDrill(root) {
    root.querySelectorAll("[data-purgedrill]").forEach((box) => {
      let d; try { d = JSON.parse(box.dataset.purgedrill); } catch (e) { return; }
      const pool = box.querySelector(".pd-pool"), done = box.querySelector(".pd-done"), fb = box.querySelector(".pd-fb"), clock = box.querySelector(".pd-clock"), status = box.querySelector(".pd-status");
      let next = 0, timer = null, t0 = 0, misses = 0;
      const stop = () => { if (timer) { clearInterval(timer); timer = null; } };
      const reset = () => {
        stop(); next = 0; misses = 0; done.innerHTML = ""; fb.textContent = ""; clock.textContent = "90"; clock.className = "pd-clock";
        status.textContent = "Clock starts when you disconnect the luer.";
        const order = d.steps.map((s, i) => i).sort(() => Math.random() - 0.5);
        pool.innerHTML = order.map((i) => `<button type="button" data-i="${i}">${esc(d.steps[i].text)}</button>`).join("");
        pool.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => pick(Number(b.dataset.i), b)));
      };
      const left = () => 90 - (Date.now() - t0) / 1000;
      const pick = (i, btn) => {
        if (i !== next) { misses++; fb.innerHTML = `<strong>Not yet.</strong> ${esc(d.steps[next].hint || "Think about what the controller asks for next.")}`; btn.classList.add("pd-miss"); setTimeout(() => btn.classList.remove("pd-miss"), 600); return; }
        fb.textContent = "";
        btn.remove();
        const li = document.createElement("li"); li.textContent = d.steps[i].text; done.appendChild(li);
        if (d.steps[i].startsClock) {
          t0 = Date.now(); status.textContent = "Luer disconnected: the 90 seconds are running.";
          timer = setInterval(() => { const l = left(); clock.textContent = Math.max(0, Math.ceil(l)); if (l <= 15) clock.classList.add("warn"); if (l <= 0) { clock.classList.add("over"); stop(); fb.innerHTML = "<strong>Over 90 seconds.</strong> VAD-208: the catheter may be damaged past 90 seconds from luer disconnect. Start over and move faster."; } }, 200);
        }
        if (d.steps[i].stopsClock && timer) { const used = Math.round(90 - left()); stop(); status.textContent = `Luer reconnected at ${used} seconds.`; }
        next++;
        if (next === d.steps.length) {
          stop();
          fb.innerHTML = clock.classList.contains("over") ? "Order right, clock blown. Run it again." : `<strong>Done in order${misses ? ` with ${misses} wrong pick${misses > 1 ? "s" : ""}` : " with no wrong picks"}.</strong> The console demo is where the 90 seconds really count.`;
        }
      };
      box.querySelector(".pd-reset").addEventListener("click", reset);
      reset();
    });
  }

  function devStripHtml(ds) {
    return `<div class="iw dv"><div class="iw-head"><span class="pw-week-label">${esc(ds.title)}</span></div>
      <div class="dv-wrap"><table class="dv-t"><thead><tr><th></th>${ds.devices.map((d) => `<th>${esc(d.name)}</th>`).join("")}</tr></thead>
      <tbody>${ds.rows.map((r) => `<tr><th scope="row">${esc(r.label)}</th>${r.values.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="pw-side-note">${esc(ds.source)}</p></div>`;
  }

  function boxHtml(bx) {
    return `<div class="pw-neverskip pw-box-${esc(bx.style || "policy")}"><span class="pw-week-label">${esc(bx.title)}</span>
      <ul>${bx.items.map((i) => `<li><strong>${esc(i.item)}</strong></li>`).join("")}</ul>
      ${bx.note ? `<p class="pw-side-note">${esc(bx.note)}</p>` : ""}</div>`;
  }

  // ---------- CRRT practice calculator (KeckCare fields, in order) ----------
  const CRRT_FIELDS = [
    ["hourly", "Hourly fluid balance"],
    ["vni", "Volume not included in calculation"],
    ["adjusted", "Adjusted hourly balance"],
    ["lastCont", "Continuous balance from last hour"],
    ["cont", "Continuous fluid balance"],
    ["ordRate", "Ordered fluid removal rate"],
    ["ordBal", "Ordered fluid removal balance"],
    ["target", "Target removal rate"],
    ["programmed", "Programmed pump removal rate"]
  ];
  function crrtAnswers(sc) {
    const hourly = Math.round(sc.ioBalance);
    const vni = sc.vni;
    const adjusted = hourly - vni;
    const lastCont = sc.reset ? 0 : sc.lastCont;
    const cont = adjusted + lastCont;
    const ordRate = sc.ordRate;
    const ordBal = (sc.reset ? 0 : sc.ordBalPrev) + ordRate;
    const target = cont - ordBal;
    return { hourly, vni, adjusted, lastCont, cont, ordRate, ordBal, target };
  }
  function crrtCalcHtml(c) {
    return `
      <div class="iw cc" data-crrtcalc="${esc(JSON.stringify(c.scenarios))}">
        <div class="iw-head"><span class="pw-week-label">${esc(c.title)}</span><p>${esc(c.intro)}</p></div>
        <div class="iw-modes cc-scen">${c.scenarios.map((sc, i) => `<button type="button" data-scen="${i}">${esc(sc.label)}</button>`).join("")}</div>
        <div class="cc-body"></div>
        <p class="pw-side-note">${esc(c.source)}</p>
      </div>`;
  }
  function mountCrrtCalc(root) {
    root.querySelectorAll("[data-crrtcalc]").forEach((box) => {
      let scen; try { scen = JSON.parse(box.dataset.crrtcalc); } catch (e) { return; }
      const body = box.querySelector(".cc-body");
      const show = (i) => {
        const sc = scen[i];
        box.querySelectorAll("[data-scen]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.scen === String(i) ? "true" : "false"));
        body.innerHTML = `
          <div class="cc-case">
            <div class="cc-time">${esc(sc.time)}</div>
            <div><p class="cc-story">${esc(sc.story)}</p>
            <ul class="cc-givens">${sc.givens.map((g) => `<li>${esc(g)}</li>`).join("")}</ul></div>
          </div>
          <form class="cc-form" autocomplete="off">
            ${CRRT_FIELDS.map(([k, label], n) => `
              <div class="cc-row" data-k="${k}">
                <label for="cc-${k}"><span class="cc-n">${n + 1}</span>${esc(label)}</label>
                <input id="cc-${k}" name="${k}" type="text" placeholder="mL">
                <div class="cc-fb" aria-live="polite"></div>
              </div>`).join("")}
            <div class="cc-actions"><button type="submit" class="cc-check">Check my hour</button><button type="button" class="cc-show">Show the worked answer</button></div>
          </form>`;
        const form = body.querySelector("form");
        const ans = crrtAnswers(sc);
        const why = {
          hourly: `The I/O balance for the previous hour (${sc.ioBalance}), rounded to a whole number.`,
          vni: sc.vni === 0 ? "Nothing excluded: enter 0. Cerner won't calculate on a blank." : (sc.vni > 0 ? "Excluded intake is entered as a positive number." : "Excluded output is entered as a negative number."),
          adjusted: `Hourly fluid balance − volume not included: ${ans.hourly} − (${ans.vni}) = ${ans.adjusted}.`,
          lastCont: sc.reset ? "0700 or a new episode: enter 0." : "Copy last hour's continuous fluid balance.",
          cont: `Adjusted hourly balance + continuous balance from last hour: ${ans.adjusted} + ${ans.lastCont} = ${ans.cont}.`,
          ordRate: "The ordered removal rate, entered as a negative number.",
          ordBal: sc.reset ? `First column of the period: it matches the ordered rate (${ans.ordRate}).` : `Sum of ordered rates since 0700 or the start: ${sc.ordBalPrev} + (${ans.ordRate}) = ${ans.ordBal}.`,
          target: `Continuous fluid balance − ordered fluid removal balance: ${ans.cont} − (${ans.ordBal}) = ${ans.target}.`
        };
        const progRule = () => {
          if (sc.rule === "0600") return { ok: (v) => v === Math.abs(sc.ordRate), exp: `${Math.abs(sc.ordRate)}`, why: "At 0600, program the ordered rate instead of the target (SCU 10-904)." };
          if (ans.target === 0) return { ok: (v) => v === 10, exp: "10", why: "Target is 0: program 10 mL/hr (SCU 10-904)." };
          if (ans.target < 0) return { ok: () => null, exp: "—", why: "Negative target: neither SCU 10-904 nor the KeckCare lesson says what to program. Call nephrology. (Unverified)" };
          return { ok: (v) => v > 0 && v <= ans.target, exp: `any rate up to ${ans.target}`, why: `Never more than the target (${ans.target}); less when the patient can't tolerate it. Don't chase the goal within the hour.` };
        };
        const mark = (reveal) => {
          let right = 0;
          CRRT_FIELDS.forEach(([k]) => {
            const row = form.querySelector(`[data-k="${k}"]`);
            const inp = row.querySelector("input");
            const fb = row.querySelector(".cc-fb");
            const raw = inp.value.trim().replace(/,/g, "");
            const v = raw === "" ? NaN : Number(raw);
            let ok, exp, w;
            if (k === "programmed") { const r = progRule(); ok = Number.isNaN(v) ? false : r.ok(v); exp = r.exp; w = r.why; }
            else { ok = v === ans[k]; exp = String(ans[k]); w = why[k]; }
            if (reveal && k !== "programmed") inp.value = exp;
            row.classList.remove("ok", "no", "na");
            if (reveal) { row.classList.add("na"); fb.innerHTML = `<strong>${esc(exp)}</strong> ${esc(w)}`; return; }
            if (ok === null) { row.classList.add("na"); fb.innerHTML = esc(w); return; }
            row.classList.add(ok ? "ok" : "no");
            if (ok) right++;
            fb.innerHTML = ok ? `Right. ${esc(w)}` : `${Number.isNaN(v) ? "Blank." : "Not quite."} Expected <strong>${esc(exp)}</strong>. ${esc(w)}`;
          });
          if (!reveal) {
            let sum = form.querySelector(".cc-sum");
            if (!sum) { sum = document.createElement("p"); sum.className = "cc-sum"; form.appendChild(sum); }
            sum.textContent = `${right} of ${CRRT_FIELDS.length} fields right.${sc.note ? " " + sc.note : ""}`;
          }
        };
        form.addEventListener("submit", (e) => { e.preventDefault(); mark(false); });
        form.querySelector(".cc-show").addEventListener("click", () => mark(true));
      };
      box.querySelectorAll("[data-scen]").forEach((b) => b.addEventListener("click", () => show(Number(b.dataset.scen))));
      show(0);
    });
  }

  // ---------- CRRT circuit and pressure map ----------
  function circuitHtml(c) {
    const pts = c.points;
    const svg = `<svg viewBox="0 0 640 200" class="cx-svg" role="img" aria-label="CRRT circuit: access, filter, effluent, return">
      <rect x="12" y="70" width="90" height="94" class="cx-pt"/><text x="57" y="121" text-anchor="middle" class="cx-t">Patient</text>
      <path d="M102 85 H210" class="cx-line cx-acc"/><path d="M210 85 V62 H300" class="cx-line cx-acc"/>
      <rect x="300" y="40" width="120" height="44" rx="20" class="cx-filter"/><text x="360" y="67" text-anchor="middle" class="cx-t">Filter</text>
      <path d="M380 40 V16 H560" class="cx-line cx-eff"/><text x="566" y="20" class="cx-s">effluent bag</text>
      <path d="M420 62 H520 V150 H102" class="cx-line cx-ret"/>
      <circle cx="210" cy="85" r="11" class="cx-pump"/><text x="210" y="89" text-anchor="middle" class="cx-s">BP</text>
      ${pts.map((p) => `<g class="cx-hot" data-pt="${esc(p.id)}" tabindex="0" role="button" aria-label="${esc(p.label)}"><circle cx="${p.x}" cy="${p.y}" r="14"/><text x="${p.x}" y="${p.y + 4}" text-anchor="middle">${esc(p.short)}</text></g>`).join("")}
    </svg>`;
    return `
      <div class="iw cx" data-circuit="${esc(JSON.stringify(pts.map(({ id, label, where, sign, high, low, act }) => ({ id, label, where, sign, high, low, act }))))}">
        <div class="iw-head"><span class="pw-week-label">${esc(c.title)}</span><p>${esc(c.intro)}</p></div>
        <div class="iw-modes">${pts.map((p) => `<button type="button" data-pt="${esc(p.id)}">${esc(p.label)}</button>`).join("")}</div>
        <div class="iw-fig">${svg}</div>
        <div class="cx-info"></div>
        <div class="pw-neverskip pw-box-policy cx-rules"><span class="pw-week-label">Keck rules on top of the screen</span><ul>${c.rules.map((r) => `<li><strong>${esc(r)}</strong></li>`).join("")}</ul></div>
        <p class="pw-side-note">${esc(c.source)}</p>
      </div>`;
  }
  function mountCircuit(root) {
    root.querySelectorAll("[data-circuit]").forEach((box) => {
      let pts; try { pts = JSON.parse(box.dataset.circuit); } catch (e) { return; }
      const info = box.querySelector(".cx-info");
      const show = (id) => {
        const p = pts.find((x) => x.id === id) || pts[0];
        box.querySelectorAll("button[data-pt]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.pt === p.id ? "true" : "false"));
        box.querySelectorAll("g[data-pt]").forEach((g) => g.classList.toggle("on", g.dataset.pt === p.id));
        info.innerHTML = `<dl class="fs-dl">
          <div><dt>Where</dt><dd>${esc(p.where)}</dd></div>
          <div><dt>Normally</dt><dd>${esc(p.sign)}</dd></div>
          <div><dt>Going up</dt><dd>${esc(p.high)}</dd></div>
          <div><dt>Going down</dt><dd>${esc(p.low)}</dd></div>
          <div class="fs-clock"><dt>First moves</dt><dd>${esc(p.act)}</dd></div></dl>`;
      };
      box.querySelectorAll("[data-pt]").forEach((b) => {
        b.addEventListener("click", () => show(b.dataset.pt));
        b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(b.dataset.pt); } });
      });
      show(pts[0].id);
    });
  }

  // FemoStop click-through: pressure over time on an example patient, one step at a time
  function femoStopHtml(fs) {
    const W = 640, H = 230, padL = 44, padR = 16, padT = 16, padB = 30;
    const tMax = fs.ceiling + 3, pMax = 160;
    const X = (t) => padL + (t / tMax) * (W - padL - padR);
    const Y = (mm) => padT + (1 - mm / pMax) * (H - padT - padB);
    let t = 0;
    const segs = fs.steps.map((st) => {
      const a = t; t += st.dur;
      const pts = (st.p.length === 1 ? [[a, st.p[0]], [t, st.p[0]]] : [[a, st.p[0]], [t, st.p[1]]]);
      return { id: st.id, a, b: t, pts };
    });
    const line = segs.map((sg) => sg.pts.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(" ")).join(" ");
    const grid = [0, 40, 80, 120, 160].map((v) => `<line x1="${padL}" x2="${W - padR}" y1="${Y(v)}" y2="${Y(v)}" class="fs-grid"/><text x="${padL - 6}" y="${Y(v) + 4}" class="fs-axis" text-anchor="end">${v}</text>`).join("");
    const xt = [0, 10, 20, 30, 40].map((v) => `<text x="${X(v)}" y="${H - 10}" class="fs-axis" text-anchor="middle">${v}</text>`).join("");
    const svg = `<svg viewBox="0 0 ${W} ${H}" class="fs-svg" role="img" aria-label="FemoStop pressure over time, example patient">
      ${grid}${xt}
      <text x="${W - padR}" y="${H - 10}" class="fs-axis" text-anchor="end">min</text>
      <line x1="${padL}" x2="${W - padR}" y1="${Y(fs.sbp)}" y2="${Y(fs.sbp)}" class="fs-sbp"/>
      <text x="${W - padR}" y="${Y(fs.sbp) - 5}" class="fs-lbl" text-anchor="end">SBP ${fs.sbp} (example)</text>
      <line x1="${X(fs.ceiling)}" x2="${X(fs.ceiling)}" y1="${padT}" y2="${H - padB}" class="fs-ceiling"/>
      <text x="${X(fs.ceiling) - 4}" y="${padT + 10}" class="fs-lbl fs-ceil-lbl" text-anchor="end">${fs.ceiling} min total</text>
      ${segs.map((sg) => `<rect data-seg="${esc(sg.id)}" x="${X(sg.a)}" y="${padT}" width="${Math.max(1, X(sg.b) - X(sg.a))}" height="${H - padT - padB}" class="fs-band"/>`).join("")}
      <polyline points="${line}" class="fs-line"/>
    </svg>`;
    return `
      <div class="iw fs" data-femostop="${esc(JSON.stringify(fs.steps.map((s) => ({ id: s.id, label: s.label, pressure: s.pressure, time: s.time, check: s.check, clock: s.clock || "" }))))}">
        <div class="iw-head"><span class="pw-week-label">${esc(fs.title)}</span><p>${esc(fs.intro)}</p></div>
        <div class="iw-modes fs-steps">${fs.steps.map((s, i) => `<button type="button" data-step="${esc(s.id)}"><span>${i + 1}</span> ${esc(s.label)}</button>`).join("")}</div>
        <div class="iw-fig">${svg}</div>
        <div class="fs-info"></div>
        ${fs.branches ? `<div class="fs-branches">${fs.branches.map((b) => `<div><strong>${esc(b.label)}</strong><p>${esc(b.text)}</p></div>`).join("")}</div>` : ""}
        <p class="pw-side-note">${esc(fs.source)}</p>
      </div>`;
  }

  function mountFemoStop(root) {
    root.querySelectorAll("[data-femostop]").forEach((box) => {
      let steps;
      try { steps = JSON.parse(box.dataset.femostop); } catch (e) { return; }
      const info = box.querySelector(".fs-info");
      const show = (id) => {
        const st = steps.find((x) => x.id === id) || steps[0];
        box.querySelectorAll("[data-step]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.step === st.id ? "true" : "false"));
        box.querySelectorAll("[data-seg]").forEach((r) => r.classList.toggle("on", r.dataset.seg === st.id));
        info.innerHTML = `
          <dl class="fs-dl">
            <div><dt>Pressure</dt><dd>${esc(st.pressure)}</dd></div>
            <div><dt>How long</dt><dd>${esc(st.time)}</dd></div>
            <div><dt>Check</dt><dd>${esc(st.check)}</dd></div>
            ${st.clock ? `<div class="fs-clock"><dt>Clock</dt><dd>${esc(st.clock)}</dd></div>` : ""}
          </dl>`;
      };
      box.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => show(b.dataset.step)));
      show(steps[0].id);
    });
  }

  // TR band deflation: a short chain with a re-inflate loop
  function deflateHtml(d) {
    return `
      <div class="lad dfl">
        <span class="pw-week-label">${esc(d.title)}</span>
        <ol class="dfl-chain">${d.steps.map((s) => `<li class="${s.loop ? "loop" : ""}"><strong>${esc(s.label)}</strong><span>${esc(s.text)}</span></li>`).join("")}</ol>
        ${d.source ? `<p class="pw-side-note">${esc(d.source)}</p>` : ""}
      </div>`;
  }

  function renderSkill(pathway, track, atId) {
    const allStages = track.stages || pathway.stages || [];
    const locked = pathway.goLive === false;
    const visibleStages = locked ? allStages.slice(0, 1) : allStages;
    const visibleConcepts = new Set(visibleStages.flatMap((st) => st.concepts || []));
    const nsBox = (track.neverSkip || []).length ? `
      <div class="pw-neverskip">
        <span class="pw-week-label">Never skip</span>
        <ul>${track.neverSkip.map((n) => {
          const c = CONCEPTS.get(n.concept);
          return `<li><strong>${esc(n.item)}</strong>${c && visibleConcepts.has(c.id) ? ` <a href="#/pathway/${esc(pathway.id)}/${esc(track.id)}" data-jump="sk-${esc(c.id)}">${esc(c.title)}</a>` : ""}</li>`;
        }).join("")}</ul>
      </div>` : "";

    const stageBox = (bx) => bx ? `
      <div class="pw-neverskip pw-box-${esc(bx.style || "policy")}">
        <span class="pw-week-label">${esc(bx.title)}</span>
        <ul>${bx.items.map((i) => `<li><strong>${esc(i.item)}</strong></li>`).join("")}</ul>
        ${bx.note ? `<p class="pw-side-note">${esc(bx.note)}</p>` : ""}
        ${bx.link ? `<a class="pw-label-link sk-boxlink" href="${esc(bx.link.href)}">${esc(bx.link.label)}</a>` : ""}
      </div>` : "";

    const stageList = allStages;
    const lockBar = locked && allStages.length > 1 ? `
      <section class="sk-stage sk-locked" id="sk-stage-locked">
        <div class="pw-week-num"><span>Stages</span><strong>2–${allStages.length}</strong><em class="pw-phase-tag">Locked</em></div>
        <div class="pw-week-body"><div class="pw-held"><strong>Unlocks when 5 West goes live.</strong> ${esc(pathway.goLiveNote || "")}</div>
        <ul class="sk-locklist">${allStages.slice(1).map((st) => `<li><strong>${esc(st.label)}:</strong> ${esc(st.counts)}</li>`).join("")}</ul></div>
      </section>` : "";
    const stages = visibleStages.map((st, i) => `
      <section class="sk-stage" id="sk-stage-${esc(st.id)}">
        <div class="pw-week-num"><span>Stage</span><strong>${i + 1}</strong><em class="pw-phase-tag sk-tag-${esc(st.id)}">${esc(st.label)}</em></div>
        <div class="pw-week-body">
          <dl class="sk-counts">
            <div><dt>Counts when</dt><dd>${esc(st.counts)}</dd></div>
            <div><dt>Where</dt><dd>${esc(st.where)}</dd></div>
          </dl>
          ${[].concat(st.widget || []).map((w) => stageWidget(w, pathway, track)).join("")}
          ${st.watchFor ? `<div class="pw-neverskip pw-box-draft"><span class="pw-week-label">${esc(st.watchFor.title)}</span><ul>${st.watchFor.items.map((x) => `<li><strong>${esc(x)}</strong></li>`).join("")}</ul></div>` : ""}
          ${stageBox(st.box)}
          ${(st.concepts || []).map((id) => {
            const c = CONCEPTS.get(id);
            return c ? `<div id="sk-${esc(c.id)}" class="sk-anchor">${renderConceptBlock(c, track, pathway)}</div>` : "";
          }).join("")}
        </div>
      </section>`).join("") + lockBar;

    appEl.innerHTML = `
      <a class="back-to-library" href="#/pathways">&larr; All pathways</a>
      <nav class="crumb-bar">
        <a href="#/">Library</a><span class="crumb-sep">›</span>
        <a href="#/pathways">Pathways</a><span class="crumb-sep">›</span>
        <span class="crumb-current">${esc(pathway.title)} · ${esc(track.label)}</span>
      </nav>
      <header class="pw-head">
        <div>
          <span class="pw-eyebrow">${esc(pathway.audience)} · ${esc(pathway.unit)}</span>
          <h1 class="pw-title">${esc(pathway.longTitle || pathway.title)}</h1>
          <div class="pw-tracks">${pathway.tracks.map((t) => `<a href="${trackLink(pathway, t)}" class="${t.id === track.id ? "on" : ""}">${esc(t.label)}</a>`).join("")}</div>
          <p class="rc-lede" style="margin-top:12px">${esc(track.intro || pathway.intro)}${pathway.introLink && !track.intro ? ` <a href="${esc(pathway.introLink.href)}">${esc(pathway.introLink.label)}</a>` : ""}</p>
        </div>
        <dl class="pw-facts">
          <div><dt>Benner level</dt><dd>${esc(track.benner)}</dd></div>
          <div><dt>Focus</dt><dd>${esc(track.focus)}</dd></div>
          <div><dt>Policy</dt><dd>${esc(pathway.policy)}</dd></div>
          ${pathway.prereq ? `<div><dt>Prerequisite</dt><dd><a href="${esc(pathway.prereq.href)}">${esc(pathway.prereq.label)}</a></dd></div>` : ""}
        </dl>
      </header>
      ${pathway.status === "draft" ? `<div class="pw-draft"><strong>Draft.</strong> ${esc(pathway.draftNote)}</div>` : ""}

      <div class="pw-section-label">Stages ${pathway.refresh ? `<a class="pw-label-link" href="#/refresh/${esc(pathway.id)}">${esc(refreshTitle(pathway))} →</a>` : ""}</div>
      <div class="sk-spine" style="--n:${stageList.length}">${stageList.map((st, i) => `<a href="#/pathway/${esc(pathway.id)}/${esc(track.id)}" data-jump="${locked && i > 0 ? "sk-stage-locked" : `sk-stage-${esc(st.id)}`}" class="sk-step sk-tag-${esc(st.id)} ${locked && i > 0 ? "sk-step-locked" : ""}"><span>${i + 1}</span>${esc(st.label)}${locked && i > 0 ? " · locked" : ""}</a>`).join("")}</div>

      <div class="pw-layout">
        <div class="pw-weeks">${nsBox}${stages}</div>
        <aside class="pw-side">
          <div class="pw-sidebox"><h3>How to use this page</h3><ul>${(track.principles || pathway.principles || []).map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>
          ${pathway.evidenceNote ? `<div class="pw-sidebox"><h3>Context</h3><p class="pw-side-note" style="margin-top:0">${esc(pathway.evidenceNote)}</p></div>` : ""}
          <div class="pw-sidebox"><h3>Sources</h3><ol class="rc-refs">${(pathway.references || []).map((r) => `<li>${esc(r)}</li>`).join("")}</ol></div>
        </aside>
      </div>`;

    appEl.querySelectorAll("[data-jump]").forEach((a) => a.addEventListener("click", (e) => {
      e.preventDefault();
      const el = document.getElementById(a.dataset.jump);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }));
    mountTimingWidget(appEl, pathway.timing);
    mountFemoStop(appEl);
    mountCrrtCalc(appEl);
    mountCircuit(appEl);
    mountPurgeDrill(appEl);
    const target = atId && document.getElementById(`sk-${atId}`);
    if (target) setTimeout(() => target.scrollIntoView({ block: "start" }), 0);
    else window.scrollTo(0, 0);
  }

  function renderRefresh(pathway) {
    appEl.innerHTML = `
      <a class="back-to-library" href="${trackLink(pathway, pathway.tracks[0])}">&larr; ${esc(pathway.title)} pathway</a>
      <div class="pw-index">
        <span class="pw-eyebrow">Just in time · ${esc(pathway.title)}</span>
        <h1 class="pw-title">${esc(refreshTitle(pathway))}</h1>
        <p class="pw-lede">${esc(pathway.refreshLede || "Five minutes before the next case.")} ${esc(pathway.refreshSource || `${pathway.policy.split(",")[0]} is the source.`)}</p>
        ${pathway.goNoGo ? goNoGoHtml(pathway.goNoGo) : ""}
        <div class="jt-grid">${(pathway.refreshItems || []).map((r, i) => `
          <div class="jt-item"><span class="rc-num">${i + 1}</span><div><h3>${esc(r.title)}</h3><p>${esc(r.text)}</p></div></div>`).join("")}</div>
        ${pathway.tracks.filter((t) => t.refreshItems).map((t) => `
          <section class="jt-section">
            <h2 class="jt-h2">${esc(t.label)} <a class="pw-label-link" href="${trackLink(pathway, t)}">Full track →</a></h2>
            <div class="jt-grid">${t.refreshItems.map((r, i) => `
              <div class="jt-item"><span class="rc-num">${i + 1}</span><div><h3>${esc(r.title)}</h3><p>${esc(r.text)}</p></div></div>`).join("")}</div>
            ${(t.refreshWidgets || []).map((w) => stageWidget(w, pathway, t)).join("")}
          </section>`).join("")}
        ${timingWidgetHtml(pathway.timing)}
        ${pathway.ladder ? ladderHtml(pathway.ladder) : ""}
        ${pathway.schedule ? scheduleHtml(pathway.schedule) : ""}
      </div>`;
    mountTimingWidget(appEl, pathway.timing);
    mountFemoStop(appEl);
    mountCrrtCalc(appEl);
    mountCircuit(appEl);
    mountPurgeDrill(appEl);
    window.scrollTo(0, 0);
  }

  function renderRecovery() {
    const R = RECOVERY;
    if (!R) {
      appEl.innerHTML = `<div class="empty-state"><p>The recovery standard isn't loaded.</p><a class="clear-filters-btn" href="#/pathways">All pathways</a></div>`;
      return;
    }
    const item = (it, i) => {
      const card = it.card && CARDS_BY_SLUG.get(it.card);
      return `<li class="rc-item ${it.star ? "star" : ""}">
        <span class="rc-mark">${it.star ? "★" : ""}</span>
        <div>
          <p>${esc(it.text)}</p>
          <div class="rc-meta">
            ${it.often ? `<span class="rc-often">Often handed to the second nurse</span>` : ""}
            ${it.draft ? `<span class="rc-draft">Draft: check with preceptors</span>` : ""}
            ${card ? `<a href="#/card/${esc(card.slug)}">${esc(card.title)} →</a>` : ""}
          </div>
        </div>
      </li>`;
    };
    let n = 0;
    const phases = R.phases.map((ph) => {
      const prim = ph.primary.filter((it) => R.showUnstarred || it.star);
      n += 1;
      return `
        <section class="rc-phase" id="rc-${esc(ph.id)}">
          <header class="rc-phase-head"><span class="rc-num">${n}</span><h2>${esc(ph.title)}</h2></header>
          <div class="rc-cols">
            <div class="rc-col">
              <span class="pw-week-label">Primary RN</span>
              <ul class="rc-list">${prim.map(item).join("")}</ul>
            </div>
            <div class="rc-col rc-col-second">
              <span class="pw-week-label">Second nurse (suggested)</span>
              <ul class="rc-list">${ph.second.map(item).join("")}</ul>
            </div>
          </div>
          ${(ph.evidence || []).length ? `
            <details class="rc-evidence"><summary>Why this step</summary>
              <ul>${ph.evidence.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>
            </details>` : ""}
        </section>`;
    }).join("");

    // recovery timeline, read live from every pathway track
    const timeline = PATHWAYS.flatMap((p) => (p.tracks || []).map((t) => {
      const span = (id) => (t.phaseSpans || []).find((s) => s.phase === id);
      const cell = (id) => { const s = span(id); return s ? esc(s.label) : "–"; };
      return `<tr><th><a href="${trackLink(p, t)}">${esc(t.longLabel || t.label)}</a></th><td>${cell("watch")}</td><td>${cell("help")}</td><td>${cell("lead1")}</td><td>${cell("lead2")}</td><td>${cell("grace")}</td></tr>`;
    })).join("");

    const starCount = R.phases.reduce((a, ph) => a + ph.primary.filter((i) => i.star).length, 0);
    const allCount = R.phases.reduce((a, ph) => a + ph.primary.length, 0);

    appEl.innerHTML = `
      <a class="back-to-library" href="#/pathways">&larr; All pathways</a>
      <nav class="crumb-bar">
        <a href="#/">Library</a><span class="crumb-sep">›</span>
        <a href="#/pathways">Pathways</a><span class="crumb-sep">›</span>
        <span class="crumb-current">${esc(R.title)}</span>
      </nav>
      <header class="pw-head rc-head">
        <div>
          <span class="pw-eyebrow">The 5 West standard · ${esc(R.unit)}</span>
          <h1 class="pw-title">${esc(R.title)}</h1>
          <p class="rc-lede">${esc(R.lede)}</p>
        </div>
        <dl class="pw-facts">
          <div><dt>Routine</dt><dd>${esc(R.routine)}</dd></div>
          <div><dt>Checklist</dt><dd>${allCount} items, ${starCount} starred (★). Every ★ must happen without direction.</dd></div>
          <div><dt>Release</dt><dd>${esc(R.release)}</dd></div>
        </dl>
      </header>
      ${R.status === "draft" ? `<div class="pw-draft"><strong>Draft.</strong> ${esc(R.draftNote)}</div>` : ""}

      <div class="rc-layout">
        <div class="rc-main">
          <nav class="rc-jump">${R.phases.map((ph, i) => `<a href="#/recovery" data-jump="rc-${esc(ph.id)}">${i + 1}. ${esc(ph.title)}</a>`).join("")}</nav>
          ${phases}
          <p class="pw-side-note">${esc(R.oftenNote)}</p>

          <section class="rc-block">
            <h2>Where each recovery fits</h2>
            <div class="rc-table-wrap"><table class="rc-table">
              <thead><tr><th>Track</th><th>Watch</th><th>Second nurse</th><th>Primary RN, 1st</th><th>Primary RN, 2nd</th><th>Grace</th></tr></thead>
              <tbody>${timeline}</tbody>
            </table></div>
            <p class="pw-side-note">${esc(R.scheduling)} Read live from the pathway pages.</p>
          </section>

          <section class="rc-block">
            <h2>${esc(R.walkthrough.title)}</h2>
            <p class="rc-sub">${esc(R.walkthrough.intro)}</p>
            <ul class="rc-checks">${R.walkthrough.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>
            <p class="pw-side-note">${esc(R.walkthrough.policy)}</p>
          </section>

          <section class="rc-block">
            <h2>Sources</h2>
            <ol class="rc-refs">${R.references.map((r) => `<li>${esc(r)}</li>`).join("")}</ol>
          </section>
        </div>

        <aside class="pw-side">
          <div class="pw-sidebox">
            <h3>${esc(R.counts.title)}</h3>
            <ul>${R.counts.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>
            <p class="pw-side-note">${esc(R.counts.ifNot)}</p>
          </div>
          <div class="pw-sidebox">
            <h3>How much help did they need?</h3>
            <dl class="rc-levels">${R.levels.map((l) => `<div><dt>${l.n}</dt><dd>${esc(l.text)}</dd></div>`).join("")}</dl>
          </div>
          <div class="pw-sidebox">
            <h3>As second nurse</h3>
            <p class="pw-side-note" style="margin-top:0">${esc(R.secondNurse.intro)}</p>
            <p class="rc-debrief">${esc(R.secondNurse.debrief)}</p>
            <p class="pw-side-note">${esc(R.secondNurse.draftNote)}</p>
          </div>
        </aside>
      </div>`;

    appEl.querySelectorAll("[data-jump]").forEach((a) => a.addEventListener("click", (e) => {
      e.preventDefault();
      const el = document.getElementById(a.dataset.jump);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }));
    window.scrollTo(0, 0);
  }

  function renderSection(s, isFirst) {
    // collapsible flag from the data, but always force the first section
    // open on arrival so a card never opens as a wall of chevrons
    const startOpen = isFirst || !s.collapsible;
    return `
      <div class="section-block ${startOpen ? "open" : ""}" data-level="${s.level}" id="sec-${esc(s.secCode)}">
        <button class="section-toggle" data-section-toggle>
          <svg class="section-chevron" viewBox="0 0 8 12"><path d="M1 1l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          ${esc(s.heading)}
        </button>
        <div class="section-body">${s.bodyHtml}</div>
      </div>
    `;
  }

  // ---------- routing ----------

  function parseHash() {
    const hash = location.hash.replace(/^#/, "") || "/";
    const [path, queryStr] = hash.split("?");
    const params = new URLSearchParams(queryStr || "");
    return { path, params };
  }

  function applyQueryParams(params) {
    state.types.clear();
    state.acuities.clear();
    state.systems.clear();
    if (params.get("type")) state.types.add(params.get("type"));
    if (params.get("acuity")) state.acuities.add(params.get("acuity"));
    if (params.get("system")) state.systems.add(params.get("system"));
  }

  function route() {
    const { path, params } = parseHash();
    const cardMatch = path.match(/^\/card\/([^/]+)(?:\/section\/([^/]+))?$/);

    const rfMatch = path.match(/^\/refresh\/([^/]+)$/);
    if (rfMatch) {
      const p = getPathway(rfMatch[1]);
      if (p && p.refresh) { renderRefresh(p); ping({ page: "refresh", pathway: p.id }); return; }
    }

    if (path === "/recovery") {
      renderRecovery();
      ping({ page: "recovery" });
      return;
    }

    if (path === "/pathways" || path === "/pathway") {
      renderPathwayIndex();
      window.scrollTo(0, 0);
      ping({ page: "pathways" });
      return;
    }

    // #/pathway/<pathway>/<track>[/<week|shift>/<n>]
    // alias: #/pathway/<track>[/<unit>/<n>] resolves to DEFAULT_PATHWAY
    const pwMatch = path.match(/^\/pathway\/([^/]+)(?:\/([^/]+))?(?:\/(?:week|shift)\/(\d+))?$/);
    if (pwMatch) {
      let pathway = getPathway(pwMatch[1]);
      let trackId = pwMatch[2];
      if (!pathway) {
        pathway = getPathway(DEFAULT_PATHWAY);
        trackId = pwMatch[1];
      }
      const unitN = pwMatch[3] ? parseInt(pwMatch[3], 10) : null;
      const track = pathway && (getTrack(pathway, trackId) || (!trackId && pathway.tracks && pathway.tracks[0]));
      if (pathway && track && pathway.type === "skill") {
        renderSkill(pathway, track, params.get("at"));
        ping({ page: "pathway", pathway: pathway.id, track: track.id });
      } else if (pathway && track) {
        renderPathway(pathway, track, unitN);
        ping({ page: "pathway", pathway: pathway.id, track: track.id, unit: unitN });
      } else {
        appEl.innerHTML = `<div class="empty-state"><p>That pathway isn't in the Hub yet.</p><a class="clear-filters-btn" href="#/pathways">All pathways</a></div>`;
      }
      return;
    }

    if (cardMatch) {
      ping({ page: "card", slug: decodeURIComponent(cardMatch[1]), track: params.get("from") || null });
      renderCardDetail(decodeURIComponent(cardMatch[1]));
      if (cardMatch[2]) {
        requestAnimationFrame(() => {
          const el = document.getElementById(`sec-${cardMatch[2]}`);
          if (el) {
            el.classList.add("open");
            el.scrollIntoView({ behavior: "smooth", block: "start" });
          }
        });
      } else {
        window.scrollTo(0, 0);
      }
      return;
    }

    applyQueryParams(params);
    renderLibrary();
    window.scrollTo(0, 0);
  }

  // ---------- search box wiring ----------

  function toggleSearchClear() {
    searchClear.hidden = !searchInput.value;
  }

  searchInput.addEventListener("input", () => {
    state.query = searchInput.value;
    toggleSearchClear();
    if (parseHash().path === "/") renderLibrary();
  });
  searchClear.addEventListener("click", () => {
    searchInput.value = "";
    state.query = "";
    toggleSearchClear();
    searchInput.focus();
    if (parseHash().path === "/") renderLibrary();
    else location.hash = "#/";
  });

  window.addEventListener("hashchange", route);

  // ---------- boot ----------

  loadData()
    .then(route)
    .catch((err) => {
      appEl.innerHTML = `<div class="empty-state"><p>Couldn't load the card data (${esc(err.message)}). Try refreshing.</p></div>`;
      console.error(err);
    });
})();
