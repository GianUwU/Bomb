// BombParty Admin Dashboard JavaScript
(function () {
  'use strict';

  const state = {
    lang: 'en',
    autoRefresh: true,
    refreshInterval: null,
    searchQuery: '',
    filter: 'all',
    len: '',
    sort: 'delta_desc',
    page: 1,
    limit: 30,
    selectedSyllable: null
  };

  // DOM Elements
  const DOM = {
    // Header & Controls
    adminUserName: document.getElementById('admin-user-name'),
    langButtons: document.querySelectorAll('.btn-lang'),
    toggleAutoRefresh: document.getElementById('toggle-autorefresh'),
    btnManualRefresh: document.getElementById('btn-manual-refresh'),
    btnAdminSoloPlay: document.getElementById('btn-admin-solo-play'),

    // KPI
    kpiTotalSyllables: document.getElementById('kpi-total-syllables'),
    kpiPlayedSyllables: document.getElementById('kpi-played-syllables'),
    kpiTotalRounds: document.getElementById('kpi-total-rounds'),
    kpiRoundStats: document.getElementById('kpi-round-stats'),
    kpiGainingCount: document.getElementById('kpi-gaining-count'),
    kpiLosingCount: document.getElementById('kpi-losing-count'),

    // Charts
    topGainersContainer: document.getElementById('top-gainers-container'),
    topLosingContainer: document.getElementById('top-losing-container'),
    activityFeedContainer: document.getElementById('activity-feed-container'),

    // Table Controls
    inputSearch: document.getElementById('input-search'),
    filterButtons: document.querySelectorAll('.btn-filter'),
    selectLen: document.getElementById('select-len'),
    selectSort: document.getElementById('select-sort'),
    tableBody: document.getElementById('table-body'),
    tablePageInfo: document.getElementById('table-page-info'),
    btnPrevPage: document.getElementById('btn-prev-page'),
    btnNextPage: document.getElementById('btn-next-page'),
    currentPageDisplay: document.getElementById('current-page-display'),

    // Modal
    detailModal: document.getElementById('detail-modal'),
    btnCloseModal: document.getElementById('btn-close-modal'),
    modalSyllableText: document.getElementById('modal-syllable-text'),
    modalSyllableMeta: document.getElementById('modal-syllable-meta'),
    modalBaseDiff: document.getElementById('modal-base-diff'),
    modalDeltaBadge: document.getElementById('modal-delta-badge'),
    modalCurrentRating: document.getElementById('modal-current-rating'),
    modalPrompted: document.getElementById('modal-prompted'),
    modalPassed: document.getElementById('modal-passed'),
    modalFailed: document.getElementById('modal-failed'),
    modalFailRate: document.getElementById('modal-failrate'),
    modalProgressionChart: document.getElementById('modal-progression-chart'),
    modalSampleWords: document.getElementById('modal-sample-words'),
    btnSimPass: document.getElementById('btn-sim-pass'),
    btnSimFail: document.getElementById('btn-sim-fail'),
    btnResetRating: document.getElementById('btn-reset-rating')
  };

  // Helper formatting
  function formatNum(n) {
    if (n === null || n === undefined) return '0';
    return Number(n).toLocaleString();
  }

  function formatDelta(delta) {
    const d = Math.round(Number(delta) * 10) / 10;
    if (d > 0) return `+${d.toFixed(1)} 📈`;
    if (d < 0) return `${d.toFixed(1)} 📉`;
    return `0.0 ➖`;
  }

  function getDeltaClass(delta) {
    const d = Math.round(Number(delta) * 10) / 10;
    if (d > 0.05) return 'delta-pos';
    if (d < -0.05) return 'delta-neg';
    return 'delta-zero';
  }

  // --- API CALLS ---
  async function fetchStats() {
    try {
      const res = await fetch(`/api/admin/stats?lang=${state.lang}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      renderStats(data);
    } catch (err) {
      console.error('Failed to fetch admin stats:', err);
    }
  }

  async function fetchTableData() {
    try {
      const params = new URLSearchParams({
        lang: state.lang,
        q: state.searchQuery,
        filter: state.filter,
        sort: state.sort,
        page: state.page,
        limit: state.limit
      });
      if (state.len) params.set('len', state.len);

      const res = await fetch(`/api/admin/syllables?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      renderTable(data);
    } catch (err) {
      console.error('Failed to fetch table data:', err);
      DOM.tableBody.innerHTML = `<tr><td colspan="10" class="table-loading" style="color:var(--accent-red)">Failed to load syllables. Please refresh.</td></tr>`;
    }
  }

  async function openDetailModal(text) {
    try {
      const res = await fetch(`/api/admin/syllable-detail?lang=${state.lang}&text=${encodeURIComponent(text)}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      state.selectedSyllable = data;
      renderModal(data);
      DOM.detailModal.classList.add('open');
    } catch (err) {
      console.error('Failed to fetch syllable detail:', err);
      alert(`Could not load details for '${text}'`);
    }
  }

  // --- RENDERING ---

  function renderStats(data) {
    if (data.displayName || data.admin) {
      DOM.adminUserName.textContent = data.displayName || data.admin;
    }

    const s = data.summary || {};
    DOM.kpiTotalSyllables.textContent = formatNum(s.totalSyllables);
    DOM.kpiPlayedSyllables.textContent = `${formatNum(s.playedCount || 0)} prompted in matches`;

    DOM.kpiTotalRounds.textContent = formatNum(s.totalPrompted || 0);
    DOM.kpiRoundStats.textContent = `${formatNum(s.totalPassed || 0)} passed • ${formatNum(s.totalFailed || 0)} failed (${s.overallFailRate || 0}% fail)`;

    DOM.kpiGainingCount.textContent = formatNum(s.gainingCount || 0);
    DOM.kpiLosingCount.textContent = formatNum(s.losingCount || 0);

    // Top Gainers Bars
    renderBarChart(DOM.topGainersContainer, data.topGaining || [], 'gain');

    // Top Losers Bars
    renderBarChart(DOM.topLosingContainer, data.topLosing || [], 'loss');

    // Activity Feed
    renderActivityFeed(data.recentActivity || []);
  }

  function renderBarChart(container, items, type) {
    if (!items || items.length === 0) {
      container.innerHTML = `<div class="chart-empty-state">No strings have shifted in difficulty yet.</div>`;
      return;
    }

    // Max delta for scaling width
    const maxDelta = Math.max(...items.map(it => Math.abs(it.delta)), 1.0);

    container.innerHTML = items.map(item => {
      const widthPct = Math.min(100, Math.max(12, Math.round((Math.abs(item.delta) / maxDelta) * 100)));
      const isGain = type === 'gain';
      const fillClass = isGain ? 'fill-red' : 'fill-green';
      const deltaClass = isGain ? 'delta-pos' : 'delta-neg';
      const sign = item.delta > 0 ? `+${item.delta.toFixed(1)}` : item.delta.toFixed(1);

      return `
        <div class="diff-bar-item" onclick="window.adminInspectSyllable('${item.text}')">
          <span class="diff-bar-text">${item.text.toUpperCase()}</span>
          <div class="diff-bar-track-wrap">
            <div class="diff-bar-track">
              <div class="diff-bar-fill ${fillClass}" style="width: ${widthPct}%"></div>
            </div>
            <div class="diff-bar-meta">
              <span>Base: ${item.baseDifficulty.toFixed(1)} ➔ Rating: <strong>${item.rating.toFixed(1)}</strong></span>
              <span>${item.prompted} played (${item.failRate}% fail)</span>
            </div>
          </div>
          <span class="diff-bar-delta ${deltaClass}">${sign}</span>
        </div>
      `;
    }).join('');
  }

  function renderActivityFeed(feed) {
    if (!feed || feed.length === 0) {
      DOM.activityFeedContainer.innerHTML = `<div class="chart-empty-state">Waiting for game rounds...</div>`;
      return;
    }

    DOM.activityFeedContainer.innerHTML = feed.map(item => {
      const isPass = item.success;
      const feedClass = isPass ? 'feed-pass' : 'feed-fail';
      const badgeClass = isPass ? 'badge-pass' : 'badge-fail';
      const badgeText = isPass ? 'Passed' : 'Exploded';
      const deltaSign = item.delta > 0 ? `+${item.delta.toFixed(1)}` : item.delta.toFixed(1);
      const timeStr = new Date(item.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

      return `
        <div class="feed-item ${feedClass}">
          <div class="feed-left">
            <span class="feed-badge ${badgeClass}">${badgeText}</span>
            <span class="feed-text">${item.text.toUpperCase()}</span>
            <span class="feed-rating-shift">${item.oldRating.toFixed(1)} ➔ <strong>${item.newRating.toFixed(1)}</strong> (Δ ${deltaSign})</span>
          </div>
          <span class="feed-time">${timeStr}</span>
        </div>
      `;
    }).join('');
  }

  function renderTable(data) {
    const { items, total, page, totalPages, limit } = data;

    // Update pagination display
    const startCount = total === 0 ? 0 : (page - 1) * limit + 1;
    const endCount = Math.min(total, page * limit);
    DOM.tablePageInfo.textContent = `Showing ${startCount}-${endCount} of ${formatNum(total)} syllables`;
    DOM.currentPageDisplay.textContent = `Page ${page} of ${Math.max(1, totalPages)}`;
    DOM.btnPrevPage.disabled = page <= 1;
    DOM.btnNextPage.disabled = page >= totalPages;

    if (!items || items.length === 0) {
      DOM.tableBody.innerHTML = `<tr><td colspan="10" class="table-loading">No syllables found matching criteria.</td></tr>`;
      return;
    }

    DOM.tableBody.innerHTML = items.map(item => {
      const deltaClass = getDeltaClass(item.delta);
      const deltaText = formatDelta(item.delta);

      // Pass/Fail ratio
      const totalRounds = item.prompted || 0;
      let ratioHtml = '<span class="ratio-counts">-</span>';
      if (totalRounds > 0) {
        const passPct = Math.round(((item.passed || 0) / totalRounds) * 100);
        const failPct = 100 - passPct;
        ratioHtml = `
          <div class="ratio-bar-wrap" title="${item.passed} passed, ${item.failed} failed">
            <div class="ratio-bar">
              <div class="ratio-fill-pass" style="width: ${passPct}%"></div>
              <div class="ratio-fill-fail" style="width: ${failPct}%"></div>
            </div>
            <span class="ratio-counts">${item.passed}/${item.failed}</span>
          </div>
        `;
      }

      // Sparkline SVG
      const sparklineHtml = renderSparklineSvg(item.baseDifficulty, item.history || [], item.rating);

      return `
        <tr>
          <td class="td-string">${item.text.toUpperCase()}</td>
          <td class="td-number">${item.len}</td>
          <td class="td-number">${formatNum(item.words)}</td>
          <td class="td-number">${item.baseDifficulty.toFixed(1)}</td>
          <td class="td-number"><strong>${item.rating.toFixed(1)}</strong></td>
          <td><span class="delta-pill ${deltaClass}">${deltaText}</span></td>
          <td>${ratioHtml}</td>
          <td class="td-number">${totalRounds > 0 ? item.failRate + '%' : '-'}</td>
          <td>${sparklineHtml}</td>
          <td>
            <button class="btn-inspect" onclick="window.adminInspectSyllable('${item.text}')">
              Inspect
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  // Draw clean mini SVG sparkline
  function renderSparklineSvg(baseDiff, history, currentRating) {
    if (!history || history.length < 2) {
      return '<span style="color:var(--text-dim); font-size:0.75rem;">—</span>';
    }

    const points = [{ rating: baseDiff }, ...history];
    const ratings = points.map(p => p.rating);
    const min = Math.min(...ratings, baseDiff - 0.2);
    const max = Math.max(...ratings, baseDiff + 0.2);
    const range = Math.max(0.4, max - min);

    const width = 64;
    const height = 20;

    const coords = points.map((p, idx) => {
      const x = Math.round((idx / (points.length - 1)) * width);
      const y = Math.round(height - ((p.rating - min) / range) * (height - 4) - 2);
      return `${x},${y}`;
    });

    const isRising = currentRating > baseDiff;
    const strokeColor = isRising ? '#ff4757' : (currentRating < baseDiff ? '#2ed573' : '#8892b0');

    return `
      <svg class="sparkline-svg" viewBox="0 0 ${width} ${height}">
        <polyline fill="none" stroke="${strokeColor}" stroke-width="2" points="${coords.join(' ')}" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="${coords[coords.length - 1].split(',')[0]}" cy="${coords[coords.length - 1].split(',')[1]}" r="2.5" fill="${strokeColor}" />
      </svg>
    `;
  }

  // Detail Modal rendering
  function renderModal(item) {
    DOM.modalSyllableText.textContent = item.text.toUpperCase();
    DOM.modalSyllableMeta.textContent = `${item.len} letters • ${formatNum(item.words)} dictionary words`;

    DOM.modalBaseDiff.textContent = item.baseDifficulty.toFixed(1);
    DOM.modalCurrentRating.textContent = item.rating.toFixed(1);

    const deltaClass = getDeltaClass(item.delta);
    DOM.modalDeltaBadge.className = `delta-pill ${deltaClass}`;
    DOM.modalDeltaBadge.textContent = formatDelta(item.delta);

    DOM.modalPrompted.textContent = formatNum(item.prompted || 0);
    DOM.modalPassed.textContent = formatNum(item.passed || 0);
    DOM.modalFailed.textContent = formatNum(item.failed || 0);
    DOM.modalFailRate.textContent = (item.prompted || 0) > 0 ? `${item.failRate}%` : '0%';

    // Render Progression Timeline SVG Chart
    renderModalTimelineChart(item);

    // Render Sample Matching Words
    if (item.sampleWords && item.sampleWords.length > 0) {
      const cleanPrompt = item.text.toLowerCase();
      DOM.modalSampleWords.innerHTML = item.sampleWords.map(w => {
        const highlighted = escapeHtml(w).replace(
          new RegExp(`(${cleanPrompt})`, 'i'),
          '<mark>$1</mark>'
        );
        return `<span class="word-pill">${highlighted}</span>`;
      }).join('');
    } else {
      DOM.modalSampleWords.innerHTML = `<span style="color:var(--text-muted); font-size:0.8rem;">No sample words found</span>`;
    }
  }

  function renderModalTimelineChart(item) {
    const history = item.history || [];
    if (history.length === 0) {
      DOM.modalProgressionChart.innerHTML = `<div class="chart-empty-state">No game rounds recorded yet for "${item.text.toUpperCase()}". Use the simulator below to test!</div>`;
      return;
    }

    const dataPoints = [{ t: 'Initial', rating: item.baseDifficulty }, ...history];
    const ratings = dataPoints.map(d => d.rating);
    const minVal = Math.min(...ratings, item.baseDifficulty - 0.4);
    const maxVal = Math.max(...ratings, item.baseDifficulty + 0.4);
    const range = Math.max(0.6, maxVal - minVal);

    const width = 480;
    const height = 120;
    const paddingX = 40;
    const paddingY = 20;

    const coords = dataPoints.map((pt, i) => {
      const x = paddingX + (i / (dataPoints.length - 1)) * (width - paddingX * 2);
      const y = height - paddingY - ((pt.rating - minVal) / range) * (height - paddingY * 2);
      return { x, y, rating: pt.rating, success: pt.success };
    });

    const polylinePoints = coords.map(c => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const isGain = item.rating > item.baseDifficulty;
    const lineColor = isGain ? '#ff4757' : (item.rating < item.baseDifficulty ? '#2ed573' : '#3742fa');

    // Baseline horizontal line
    const baseY = height - paddingY - ((item.baseDifficulty - minVal) / range) * (height - paddingY * 2);

    const dotsSvg = coords.map((c, i) => {
      if (i === 0) {
        return `<circle cx="${c.x}" cy="${c.y}" r="4" fill="#8892b0" title="Baseline: ${c.rating}" />`;
      }
      const dotColor = c.success ? '#2ed573' : '#ff4757';
      return `<circle cx="${c.x}" cy="${c.y}" r="4.5" fill="${dotColor}" stroke="#111" stroke-width="1.5" title="Round ${i}: ${c.rating} (${c.success ? 'Pass' : 'Fail'})" />`;
    }).join('');

    DOM.modalProgressionChart.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" style="width: 100%; height: 130px; overflow: visible;">
        <!-- Base line -->
        <line x1="${paddingX}" y1="${baseY}" x2="${width - paddingX}" y2="${baseY}" stroke="rgba(255,255,255,0.15)" stroke-dasharray="4,4" />
        <text x="${paddingX - 6}" y="${baseY + 4}" fill="#8892b0" font-size="10" text-anchor="end">Base</text>

        <!-- Progression Line -->
        <polyline fill="none" stroke="${lineColor}" stroke-width="2.5" points="${polylinePoints}" stroke-linecap="round" stroke-linejoin="round" />

        <!-- Round Data Dots -->
        ${dotsSvg}

        <!-- Labels -->
        <text x="${coords[0].x}" y="${height - 2}" fill="#57606f" font-size="10" text-anchor="middle">Start</text>
        <text x="${coords[coords.length - 1].x}" y="${height - 2}" fill="#57606f" font-size="10" text-anchor="middle">Now (${item.rating.toFixed(1)})</text>
      </svg>
    `;
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Global inspect callback for row click
  window.adminInspectSyllable = function (text) {
    openDetailModal(text);
  };

  // --- EVENT LISTENERS ---

  // Language Switch
  DOM.langButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const lang = btn.dataset.lang;
      if (lang === state.lang) return;
      state.lang = lang;
      DOM.langButtons.forEach(b => b.classList.toggle('active', b.dataset.lang === lang));
      state.page = 1;
      fetchStats();
      fetchTableData();
      fetchUnknownWords();
    });
  });

  // Manual Refresh
  DOM.btnManualRefresh.addEventListener('click', () => {
    DOM.btnManualRefresh.textContent = 'Refreshing...';
    Promise.all([fetchLiveOps(), fetchStats(), fetchTableData(), fetchUnknownWords()]).finally(() => {
      DOM.btnManualRefresh.textContent = 'Refresh';
    });
  });

  // Launch Solo Training directly from Admin Panel
  if (DOM.btnAdminSoloPlay) {
    DOM.btnAdminSoloPlay.addEventListener('click', async () => {
      try {
        const res = await fetch('/api/rooms/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            isPublic: false,
            settings: {
              isSoloTraining: true,
              language: state.lang,
              lives: 3
            }
          })
        });
        const data = await res.json();
        if (data.code) {
          window.location.href = `/${data.code}?autoqueue=1`;
        }
      } catch (err) {
        console.error('Failed to create solo room from admin:', err);
      }
    });
  }

  // Auto Refresh Toggle
  DOM.toggleAutoRefresh.addEventListener('change', (e) => {
    state.autoRefresh = e.target.checked;
    setupAutoRefresh();
  });

  function setupAutoRefresh() {
    if (state.refreshInterval) {
      clearInterval(state.refreshInterval);
      state.refreshInterval = null;
    }
    if (state.autoRefresh) {
      state.refreshInterval = setInterval(() => {
        fetchLiveOps();
        fetchStats();
        fetchTableData();
        // Don't re-render the review list while the admin is clicking buttons in it
        if (!document.querySelector('#uw-table-body .btn-uw:disabled')) fetchUnknownWords();
      }, 10000);
    }
  }

  // Filter buttons
  DOM.filterButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const filter = btn.dataset.filter;
      state.filter = filter;
      DOM.filterButtons.forEach(b => b.classList.toggle('active', b.dataset.filter === filter));
      state.page = 1;
      fetchTableData();
    });
  });

  // Search input with debounce
  let searchTimer = null;
  DOM.inputSearch.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.searchQuery = e.target.value.trim();
      state.page = 1;
      fetchTableData();
    }, 250);
  });

  // Length filter
  DOM.selectLen.addEventListener('change', (e) => {
    state.len = e.target.value;
    state.page = 1;
    fetchTableData();
  });

  // Sort dropdown
  DOM.selectSort.addEventListener('change', (e) => {
    state.sort = e.target.value;
    state.page = 1;
    fetchTableData();
  });

  // Pagination
  DOM.btnPrevPage.addEventListener('click', () => {
    if (state.page > 1) {
      state.page--;
      fetchTableData();
    }
  });

  DOM.btnNextPage.addEventListener('click', () => {
    state.page++;
    fetchTableData();
  });

  // Modal Close
  DOM.btnCloseModal.addEventListener('click', () => {
    DOM.detailModal.classList.remove('open');
    state.selectedSyllable = null;
  });

  DOM.detailModal.addEventListener('click', (e) => {
    if (e.target === DOM.detailModal) {
      DOM.detailModal.classList.remove('open');
      state.selectedSyllable = null;
    }
  });

  // Simulator: Simulate Pass
  DOM.btnSimPass.addEventListener('click', async () => {
    if (!state.selectedSyllable) return;
    try {
      const res = await fetch('/api/admin/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang: state.lang,
          text: state.selectedSyllable.text,
          success: true
        })
      });
      const data = await res.json();
      if (data.ok) {
        await openDetailModal(state.selectedSyllable.text);
        fetchStats();
        fetchTableData();
      }
    } catch (err) {
      console.error('Simulation failed:', err);
    }
  });

  // Simulator: Simulate Fail
  DOM.btnSimFail.addEventListener('click', async () => {
    if (!state.selectedSyllable) return;
    try {
      const res = await fetch('/api/admin/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang: state.lang,
          text: state.selectedSyllable.text,
          success: false
        })
      });
      const data = await res.json();
      if (data.ok) {
        await openDetailModal(state.selectedSyllable.text);
        fetchStats();
        fetchTableData();
      }
    } catch (err) {
      console.error('Simulation failed:', err);
    }
  });

  // Reset Rating
  DOM.btnResetRating.addEventListener('click', async () => {
    if (!state.selectedSyllable) return;
    if (!confirm(`Reset rating for '${state.selectedSyllable.text.toUpperCase()}' back to base difficulty (${state.selectedSyllable.baseDifficulty})?`)) {
      return;
    }

    try {
      const res = await fetch('/api/admin/reset-rating', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang: state.lang,
          text: state.selectedSyllable.text
        })
      });
      const data = await res.json();
      if (data.ok) {
        await openDetailModal(state.selectedSyllable.text);
        fetchStats();
        fetchTableData();
      }
    } catch (err) {
      console.error('Reset failed:', err);
    }
  });

  // --- UNRECOGNIZED SUBMITTED WORDS ---
  const UW = {
    body: document.getElementById('uw-table-body'),
    search: document.getElementById('uw-search'),
    totals: document.getElementById('uw-totals'),
    langPill: document.getElementById('uw-lang-pill'),
    query: ''
  };

  function formatAgo(ts) {
    if (!ts) return '-';
    const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 60) return `${s}s ago`;
    const m = Math.round(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.round(m / 60);
    if (h < 48) return `${h}h ago`;
    return `${Math.round(h / 24)}d ago`;
  }

  async function fetchUnknownWords() {
    if (!UW.body) return;
    try {
      const params = new URLSearchParams({ lang: state.lang, limit: 200, q: UW.query });
      const res = await fetch(`/api/admin/unknown-words?${params.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      renderUnknownWords(await res.json());
    } catch (err) {
      console.error('Failed to load unknown words:', err);
      UW.body.innerHTML = `<tr><td colspan="6" class="table-loading">Failed to load submitted words.</td></tr>`;
    }
  }

  function renderUnknownWords(data) {
    if (UW.langPill) UW.langPill.textContent = data.lang === 'de' ? '🇩🇪 German' : '🇬🇧 English';
    if (UW.totals) {
      const t = data.totals || {};
      UW.totals.textContent = `${formatNum(data.total)} unrecognized • ${formatNum(t.submitted)} submitted (${formatNum(t.valid)} valid / ${formatNum(t.invalid)} invalid) • ${formatNum(data.customCount)} added • ${formatNum(data.ignoredCount)} ignored`;
    }

    if (!data.words || data.words.length === 0) {
      UW.body.innerHTML = `<tr><td colspan="6" class="table-loading">No unrecognized words submitted yet 🎉</td></tr>`;
      return;
    }

    UW.body.innerHTML = data.words.map(item => {
      const word = escapeHtml(item.word);
      const players = item.players.map(escapeHtml).join(', ');
      const prompts = item.prompts.map(p => `<span class="uw-prompt">${escapeHtml(p)}</span>`).join('');
      return `
        <tr data-word="${word}">
          <td class="uw-word">${word}</td>
          <td class="uw-count">${formatNum(item.count)}×</td>
          <td class="uw-players" title="${players}">${item.playerCount} • ${players}</td>
          <td>${prompts}</td>
          <td class="uw-time">${formatAgo(item.lastAt)}</td>
          <td>
            <div class="uw-actions">
              <button class="btn-uw btn-uw-add" data-action="add" data-word="${word}">＋ Add</button>
              <button class="btn-uw btn-uw-ignore" data-action="ignore" data-word="${word}">Ignore</button>
            </div>
          </td>
        </tr>`;
    }).join('');
  }

  if (UW.body) {
    UW.body.addEventListener('click', async (e) => {
      const btn = e.target.closest('.btn-uw');
      if (!btn) return;
      const word = btn.dataset.word;
      const action = btn.dataset.action;
      const row = btn.closest('tr');
      row.querySelectorAll('.btn-uw').forEach(b => { b.disabled = true; });
      try {
        const res = await fetch(`/api/admin/unknown-words/${action}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lang: state.lang, word })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        row.style.transition = 'opacity 0.2s';
        row.style.opacity = '0';
        setTimeout(fetchUnknownWords, 200);
      } catch (err) {
        console.error(`Failed to ${action} word:`, err);
        alert(`Failed to ${action} "${word}": ${err.message}`);
        row.querySelectorAll('.btn-uw').forEach(b => { b.disabled = false; });
      }
    });
  }

  if (UW.search) {
    let uwTimer = null;
    UW.search.addEventListener('input', (e) => {
      clearTimeout(uwTimer);
      uwTimer = setTimeout(() => {
        UW.query = e.target.value.trim();
        fetchUnknownWords();
      }, 250);
    });
  }

  // --- LIVE OPERATIONS DASHBOARD (#16) ---
  const LIVE = {
    playersOnline: document.getElementById('live-players-online'),
    playersInRooms: document.getElementById('live-players-in-rooms'),
    activeRooms: document.getElementById('live-active-rooms'),
    activeGames: document.getElementById('live-active-games'),
    gamesHour: document.getElementById('live-games-hour'),
    gamesTotal: document.getElementById('live-games-total'),
    roomsBody: document.getElementById('live-rooms-body'),
    btnOpenAddBot: document.getElementById('btn-open-add-bot')
  };

  let liveRoomsCache = [];

  const SETTINGS_GEAR_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`;

  async function fetchLiveOps() {
    if (!LIVE.roomsBody) return;
    try {
      const res = await fetch('/api/admin/live');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      renderLiveOps(await res.json());
    } catch (err) {
      console.error('Failed to load live ops:', err);
      LIVE.roomsBody.innerHTML = `<tr><td colspan="5" class="table-loading">Failed to load live operations.</td></tr>`;
    }
  }

  function renderLiveOps(data) {
    liveRoomsCache = Array.isArray(data.rooms) ? data.rooms : [];

    if (LIVE.playersOnline) LIVE.playersOnline.textContent = formatNum(data.playersOnline);
    if (LIVE.playersInRooms) LIVE.playersInRooms.textContent = `${formatNum(data.playersInRooms)} in rooms`;
    if (LIVE.activeRooms) LIVE.activeRooms.textContent = formatNum(data.activeRoomsCount);
    if (LIVE.activeGames) LIVE.activeGames.textContent = `${formatNum(data.activeGamesCount)} in game`;
    if (LIVE.gamesHour) LIVE.gamesHour.textContent = formatNum(data.gamesLastHour);
    if (LIVE.gamesTotal) LIVE.gamesTotal.textContent = `${formatNum(data.totalGamesSinceBoot)} since boot`;

    const eligibleRooms = liveRoomsCache.filter(r => !r.isSoloTraining);
    if (LIVE.btnOpenAddBot) {
      LIVE.btnOpenAddBot.disabled = eligibleRooms.length === 0;
      LIVE.btnOpenAddBot.title = eligibleRooms.length === 0
        ? 'No active lobbies yet'
        : 'Add a bot player to a lobby';
    }

    if (liveRoomsCache.length === 0) {
      LIVE.roomsBody.innerHTML = `<tr><td colspan="5" class="table-loading">No active rooms right now.</td></tr>`;
      return;
    }

    LIVE.roomsBody.innerHTML = liveRoomsCache.map(r => {
      const code = escapeHtml(r.code);
      const visibility = r.isSoloTraining ? 'Solo' : (r.isPublic ? 'Public' : 'Private');
      const langFlag = r.language === 'de' ? '🇩🇪 DE' : '🇬🇧 EN';
      const diffText = r.autoDifficulty
        ? `Auto ★${Number(r.effectiveDifficulty).toFixed(1)}`
        : `Manual ★${r.targetDifficulty}`;
      const promptBit = r.currentPrompt ? ` • "${escapeHtml(r.currentPrompt.toUpperCase())}"` : '';

      const playersHtml = r.players.length === 0
        ? `<span style="color:var(--text-dim); font-size:0.8rem;">Empty (expiring)</span>`
        : `<div class="live-players-list">${r.players.map(p => {
            const pName = escapeHtml(p.name);
            const crown = p.isHost ? '👑 ' : '';
            const dc = p.disconnected ? ' 📡' : '';
            const hearts = p.inGame ? (p.isAlive ? ` ❤️${p.lives}` : ' 💀') : (p.isQueued ? ' 🚀' : '');
            const botBadge = p.isBot ? `<span class="live-bot-tag">BOT</span>` : '';
            const skill = typeof p.skill === 'number' ? `<span class="live-player-skill">S:${p.skill.toFixed(1)}</span>` : '';
            const removeTitle = p.isBot ? `Disconnect bot ${pName}` : `Kick ${pName}`;
            return `
              <span class="live-player-chip ${p.disconnected ? 'disconnected' : ''} ${p.isBot ? 'is-bot' : ''}">
                ${botBadge}
                <span>${crown}${pName}${hearts}${dc}</span>
                ${skill}
                <button class="btn-kick-player" data-code="${code}" data-player-id="${escapeHtml(p.id)}" data-player-name="${pName}" data-is-bot="${p.isBot ? '1' : '0'}" title="${removeTitle}">✕</button>
              </span>`;
          }).join('')}</div>`;

      const addBotBtnHtml = r.isSoloTraining
        ? ''
        : `<button class="btn-live-bot" type="button" data-code="${code}" title="Add bot to ${code}">+ Bot</button>`;

      return `
        <tr>
          <td>
            <div class="live-room-code">${code}</div>
            <div class="live-room-meta">${visibility} • ${r.playerCount} player${r.playerCount === 1 ? '' : 's'}</div>
          </td>
          <td>
            <span class="live-status-pill ${escapeHtml(r.status)}">${escapeHtml(r.status.replace('_', ' '))}</span>
            <div class="live-room-meta">${promptBit ? promptBit.slice(3) : `${r.queuedCount} queued`}</div>
          </td>
          <td>
            <div style="font-weight: 600;">${langFlag}</div>
            <div class="live-room-meta">${diffText}</div>
          </td>
          <td>${playersHtml}</td>
          <td style="text-align: right;">
            <div class="live-room-actions">
              ${addBotBtnHtml}
              <button class="btn-live-settings" type="button" data-code="${code}" title="Edit room settings" aria-label="Edit room settings">${SETTINGS_GEAR_SVG}</button>
              <button class="btn-close-room" type="button" data-code="${code}">Close</button>
            </div>
          </td>
        </tr>`;
    }).join('');
  }

  if (LIVE.roomsBody) {
    LIVE.roomsBody.addEventListener('click', async (e) => {
      const kickBtn = e.target.closest('.btn-kick-player');
      if (kickBtn) {
        const { code, playerId, playerName, isBot } = kickBtn.dataset;
        if (isBot !== '1' && !confirm(`Kick "${playerName}" from room ${code}?`)) return;
        kickBtn.disabled = true;
        try {
          const res = await fetch(`/api/admin/rooms/${encodeURIComponent(code)}/kick`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ playerId })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
          fetchLiveOps();
        } catch (err) {
          alert(`Failed to remove player: ${err.message}`);
          kickBtn.disabled = false;
        }
        return;
      }

      const addBotBtn = e.target.closest('.btn-live-bot');
      if (addBotBtn) {
        openAddBotModal(addBotBtn.dataset.code);
        return;
      }

      const settingsBtn = e.target.closest('.btn-live-settings');
      if (settingsBtn) {
        openRoomSettingsModal(settingsBtn.dataset.code);
        return;
      }

      const closeBtn = e.target.closest('.btn-close-room');
      if (closeBtn) {
        const { code } = closeBtn.dataset;
        if (!confirm(`Close room ${code} and disconnect all players inside it?`)) return;
        closeBtn.disabled = true;
        try {
          const res = await fetch(`/api/admin/rooms/${encodeURIComponent(code)}/close`, {
            method: 'POST'
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
          fetchLiveOps();
        } catch (err) {
          alert(`Failed to close room: ${err.message}`);
          closeBtn.disabled = false;
        }
      }
    });
  }

  // --- ADD BOT MODAL ---
  const BOT_MODAL = {
    overlay: document.getElementById('add-bot-modal'),
    form: document.getElementById('add-bot-form'),
    btnClose: document.getElementById('btn-close-add-bot'),
    btnCancel: document.getElementById('btn-cancel-add-bot'),
    btnSubmit: document.getElementById('btn-submit-add-bot'),
    roomSelect: document.getElementById('bot-room-select'),
    nameInput: document.getElementById('bot-name-input'),
    btnRandomName: document.getElementById('btn-random-bot-name'),
    diffInput: document.getElementById('bot-difficulty-input'),
    diffDisplay: document.getElementById('bot-difficulty-display'),
    avatarPreview: document.getElementById('bot-avatar-preview'),
    shapeSelect: document.getElementById('bot-avatar-shape'),
    faceSelect: document.getElementById('bot-avatar-face'),
    colorSwatches: document.getElementById('bot-avatar-colors'),
    btnRandomAvatar: document.getElementById('btn-random-bot-avatar'),
    errorBox: document.getElementById('add-bot-error')
  };

  const BOT_NAME_POOL = [
    'Lukas', 'Mia', 'Noah', 'Lena', 'Finn', 'Emma', 'Leon', 'Hannah',
    'Jonas', 'Sofia', 'Felix', 'Maja', 'Ben', 'Chloe', 'Nico', 'Clara',
    'Max', 'Ella', 'Sam', 'Nora', 'Tobi', 'Jule', 'Kai', 'Lara',
    'Milo', 'Zoe', 'Owen', 'Kira', 'Theo', 'Maya', 'Leo', 'Nina',
    'jannik', 'melli', 'kris', 'dani', 'alex99', 'lulu', 'marv', 'svenja',
    'benni', 'tina', 'fabi', 'jules', 'pat', 'chris', 'vivi', 'domi',
    'kaito', 'mika', 'sora', 'remy', 'eli', 'jaden', 'riley', 'avery',
    'tobias', 'nadia', 'oliver', 'paula', 'lukas_', 'emi', 'matt', 'sarah'
  ];

  const DIFF_LABELS = {
    1: 'Beginner',
    2: 'Novice',
    3: 'Relaxed',
    4: 'Casual',
    5: 'Average',
    6: 'Solid',
    7: 'Skilled',
    8: 'Sharp',
    9: 'Expert',
    10: 'Sweaty'
  };

  let botAvatarState = {
    shape: 'blob',
    color: '#1E90FF',
    face: 'happy',
    hat: 'none'
  };

  function pickRandomBotName() {
    const existing = new Set();
    const code = BOT_MODAL.roomSelect?.value;
    const room = liveRoomsCache.find(r => r.code === code);
    if (room) {
      for (const p of room.players) existing.add(p.name.toLowerCase());
    }
    const available = BOT_NAME_POOL.filter(n => !existing.has(n.toLowerCase()));
    const pool = available.length > 0 ? available : BOT_NAME_POOL;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function updateBotDiffLabel() {
    if (!BOT_MODAL.diffInput || !BOT_MODAL.diffDisplay) return;
    const val = parseInt(BOT_MODAL.diffInput.value, 10) || 4;
    BOT_MODAL.diffDisplay.textContent = `${val} — ${DIFF_LABELS[val] || ''}`;
  }

  function renderBotAvatarPreview() {
    if (!BOT_MODAL.avatarPreview || typeof renderAvatarSvg !== 'function') return;
    BOT_MODAL.avatarPreview.innerHTML = renderAvatarSvg(botAvatarState, 66, false);
    if (BOT_MODAL.shapeSelect) BOT_MODAL.shapeSelect.value = botAvatarState.shape;
    if (BOT_MODAL.faceSelect) BOT_MODAL.faceSelect.value = botAvatarState.face;
    if (BOT_MODAL.colorSwatches) {
      BOT_MODAL.colorSwatches.querySelectorAll('.bot-color-swatch').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.color === botAvatarState.color);
      });
    }
  }

  function initBotAvatarBuilder() {
    if (!BOT_MODAL.shapeSelect || typeof AVATAR_SHAPES === 'undefined') return;

    BOT_MODAL.shapeSelect.innerHTML = AVATAR_SHAPES.map(s =>
      `<option value="${s}">${s.charAt(0).toUpperCase() + s.slice(1)}</option>`
    ).join('');

    BOT_MODAL.faceSelect.innerHTML = AVATAR_FACES.map(f =>
      `<option value="${f}">${f.charAt(0).toUpperCase() + f.slice(1)}</option>`
    ).join('');

    BOT_MODAL.colorSwatches.innerHTML = AVATAR_COLORS.map(c =>
      `<button type="button" class="bot-color-swatch" data-color="${c}" style="background:${c}" title="${c}"></button>`
    ).join('');

    BOT_MODAL.shapeSelect.addEventListener('change', (e) => {
      botAvatarState.shape = e.target.value;
      renderBotAvatarPreview();
    });

    BOT_MODAL.faceSelect.addEventListener('change', (e) => {
      botAvatarState.face = e.target.value;
      renderBotAvatarPreview();
    });

    BOT_MODAL.colorSwatches.addEventListener('click', (e) => {
      const btn = e.target.closest('.bot-color-swatch');
      if (!btn) return;
      botAvatarState.color = btn.dataset.color;
      renderBotAvatarPreview();
    });
  }

  function randomizeBotAvatar() {
    if (typeof generateRandomAvatar === 'function') {
      botAvatarState = generateRandomAvatar();
    }
    renderBotAvatarPreview();
  }

  function openAddBotModal(preselectCode = null) {
    if (!BOT_MODAL.overlay) return;
    const eligible = liveRoomsCache.filter(r => !r.isSoloTraining);
    if (eligible.length === 0) {
      alert('No active multiplayer lobbies right now. Create a room first.');
      return;
    }

    BOT_MODAL.roomSelect.innerHTML = eligible.map(r => {
      const vis = r.isPublic ? 'Public' : 'Private';
      const lang = (r.language || 'en').toUpperCase();
      return `<option value="${escapeHtml(r.code)}">${escapeHtml(r.code)} — ${vis} • ${lang} • ${r.playerCount}p (${escapeHtml(r.status.replace('_', ' '))})</option>`;
    }).join('');

    if (preselectCode && eligible.some(r => r.code === preselectCode)) {
      BOT_MODAL.roomSelect.value = preselectCode;
    }

    BOT_MODAL.nameInput.value = pickRandomBotName();
    BOT_MODAL.diffInput.value = String(3 + Math.floor(Math.random() * 4)); // 3-6 default
    updateBotDiffLabel();
    randomizeBotAvatar();

    BOT_MODAL.errorBox.style.display = 'none';
    BOT_MODAL.btnSubmit.disabled = false;
    BOT_MODAL.btnSubmit.textContent = 'Add Bot';
    BOT_MODAL.overlay.classList.add('open');
  }

  function closeAddBotModal() {
    if (BOT_MODAL.overlay) BOT_MODAL.overlay.classList.remove('open');
  }

  if (LIVE.btnOpenAddBot) {
    LIVE.btnOpenAddBot.addEventListener('click', () => openAddBotModal(null));
  }
  if (BOT_MODAL.btnClose) BOT_MODAL.btnClose.addEventListener('click', closeAddBotModal);
  if (BOT_MODAL.btnCancel) BOT_MODAL.btnCancel.addEventListener('click', closeAddBotModal);
  if (BOT_MODAL.overlay) {
    BOT_MODAL.overlay.addEventListener('click', (e) => {
      if (e.target === BOT_MODAL.overlay) closeAddBotModal();
    });
  }
  if (BOT_MODAL.btnRandomName) {
    BOT_MODAL.btnRandomName.addEventListener('click', () => {
      BOT_MODAL.nameInput.value = pickRandomBotName();
    });
  }
  if (BOT_MODAL.btnRandomAvatar) {
    BOT_MODAL.btnRandomAvatar.addEventListener('click', randomizeBotAvatar);
  }
  if (BOT_MODAL.diffInput) {
    BOT_MODAL.diffInput.addEventListener('input', updateBotDiffLabel);
  }
  if (BOT_MODAL.form) {
    BOT_MODAL.form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const code = BOT_MODAL.roomSelect.value;
      if (!code) return;

      BOT_MODAL.errorBox.style.display = 'none';
      BOT_MODAL.btnSubmit.disabled = true;
      BOT_MODAL.btnSubmit.textContent = 'Adding...';

      try {
        const res = await fetch(`/api/admin/rooms/${encodeURIComponent(code)}/bots`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: BOT_MODAL.nameInput.value.trim(),
            difficulty: parseInt(BOT_MODAL.diffInput.value, 10) || 4,
            avatar: { ...botAvatarState }
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        closeAddBotModal();
        fetchLiveOps();
      } catch (err) {
        BOT_MODAL.errorBox.textContent = err.message || 'Failed to add bot';
        BOT_MODAL.errorBox.style.display = 'block';
        BOT_MODAL.btnSubmit.disabled = false;
        BOT_MODAL.btnSubmit.textContent = 'Add Bot';
      }
    });
  }

  // --- ADMIN ROOM SETTINGS MODAL ---
  const ARS = {
    overlay: document.getElementById('admin-room-settings-modal'),
    title: document.getElementById('ars-modal-title'),
    form: document.getElementById('ars-form'),
    btnClose: document.getElementById('btn-close-ars'),
    btnCancel: document.getElementById('btn-cancel-ars'),
    btnSave: document.getElementById('btn-save-ars'),
    publicRow: document.getElementById('ars-public-row'),
    isPublic: document.getElementById('ars-public'),
    lives: document.getElementById('ars-lives'),
    turnTime: document.getElementById('ars-turn-time'),
    decayRate: document.getElementById('ars-decay-rate'),
    penalty: document.getElementById('ars-penalty'),
    repeats: document.getElementById('ars-repeats'),
    language: document.getElementById('ars-language'),
    places: document.getElementById('ars-places'),
    names: document.getElementById('ars-names'),
    autoDiff: document.getElementById('ars-auto-diff'),
    diffRow: document.getElementById('ars-diff-row'),
    targetDiff: document.getElementById('ars-target-diff'),
    targetDiffVal: document.getElementById('ars-target-diff-val'),
    maxLen: document.getElementById('ars-max-len'),
    maxPasses: document.getElementById('ars-max-passes'),
    specChat: document.getElementById('ars-spec-chat'),
    errorBox: document.getElementById('ars-error')
  };

  let editingRoomCode = null;

  function syncArsAutoDiff() {
    if (!ARS.autoDiff || !ARS.diffRow) return;
    ARS.diffRow.classList.toggle('disabled', ARS.autoDiff.checked);
  }

  function openRoomSettingsModal(code) {
    const room = liveRoomsCache.find(r => r.code === code);
    if (!room || !ARS.overlay) return;

    editingRoomCode = room.code;
    const s = room.settings || {};

    ARS.title.textContent = `Room Settings — ${room.code}`;
    ARS.publicRow.classList.toggle('disabled', Boolean(room.isSoloTraining));
    ARS.isPublic.checked = Boolean(room.isPublic);
    ARS.lives.value = String(s.lives ?? 2);
    ARS.turnTime.value = String(s.turnTime ?? 15);
    ARS.decayRate.value = String(s.decayRate ?? 3);
    ARS.penalty.checked = Boolean(s.penalty);
    ARS.repeats.checked = Boolean(s.allowRepeats);
    ARS.language.value = s.language === 'de' ? 'de' : 'en';
    ARS.places.checked = s.allowPlaces !== false;
    ARS.names.checked = s.allowNames !== false;
    ARS.autoDiff.checked = Boolean(s.autoDifficulty);
    ARS.targetDiff.value = String(s.targetDifficulty ?? 3);
    ARS.targetDiffVal.textContent = ARS.targetDiff.value;
    ARS.maxLen.value = String(s.maxPromptLength ?? 3);
    ARS.maxPasses.value = String(s.maxPromptPasses ?? 1);
    ARS.specChat.checked = s.spectatorChat !== false;

    syncArsAutoDiff();
    ARS.errorBox.style.display = 'none';
    ARS.btnSave.disabled = false;
    ARS.btnSave.textContent = 'Save Settings';
    ARS.overlay.classList.add('open');
  }

  function closeRoomSettingsModal() {
    if (ARS.overlay) ARS.overlay.classList.remove('open');
    editingRoomCode = null;
  }

  if (ARS.btnClose) ARS.btnClose.addEventListener('click', closeRoomSettingsModal);
  if (ARS.btnCancel) ARS.btnCancel.addEventListener('click', closeRoomSettingsModal);
  if (ARS.overlay) {
    ARS.overlay.addEventListener('click', (e) => {
      if (e.target === ARS.overlay) closeRoomSettingsModal();
    });
  }
  if (ARS.autoDiff) ARS.autoDiff.addEventListener('change', syncArsAutoDiff);
  if (ARS.targetDiff) {
    ARS.targetDiff.addEventListener('input', () => {
      ARS.targetDiffVal.textContent = ARS.targetDiff.value;
    });
  }
  if (ARS.form) {
    ARS.form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!editingRoomCode) return;

      ARS.errorBox.style.display = 'none';
      ARS.btnSave.disabled = true;
      ARS.btnSave.textContent = 'Saving...';

      const payload = {
        isPublic: ARS.isPublic.checked,
        lives: parseInt(ARS.lives.value, 10),
        turnTime: parseInt(ARS.turnTime.value, 10),
        decayRate: parseInt(ARS.decayRate.value, 10),
        penalty: ARS.penalty.checked,
        allowRepeats: ARS.repeats.checked,
        language: ARS.language.value,
        allowPlaces: ARS.places.checked,
        allowNames: ARS.names.checked,
        autoDifficulty: ARS.autoDiff.checked,
        targetDifficulty: parseInt(ARS.targetDiff.value, 10),
        maxPromptLength: parseInt(ARS.maxLen.value, 10),
        maxPromptPasses: parseInt(ARS.maxPasses.value, 10),
        spectatorChat: ARS.specChat.checked
      };

      try {
        const res = await fetch(`/api/admin/rooms/${encodeURIComponent(editingRoomCode)}/settings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
        closeRoomSettingsModal();
        fetchLiveOps();
      } catch (err) {
        ARS.errorBox.textContent = err.message || 'Failed to update room settings';
        ARS.errorBox.style.display = 'block';
        ARS.btnSave.disabled = false;
        ARS.btnSave.textContent = 'Save Settings';
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAddBotModal();
      closeRoomSettingsModal();
    }
  });

  // Initialize
  initBotAvatarBuilder();
  fetchLiveOps();
  fetchStats();
  fetchTableData();
  fetchUnknownWords();
  setupAutoRefresh();

})();
