document.addEventListener('DOMContentLoaded', () => {
  // ===== ЗАГРУЗКА ФИЛЬТРОВ =====

  
  // Загружаем фильтры
  loadFilterOptions();
  
  // ===== ОСТАЛЬНОЙ КОД =====
  const applyBtn = document.getElementById('analyticsApply');
  const clearBtn = document.getElementById('analyticsClear');
  const shownInfo = document.getElementById('shownInfo');
  const canvas = document.getElementById('pieChart');
  const legendContainer = document.getElementById('chartLegend');

  if (!canvas || !legendContainer || !shownInfo) {
    console.error('analytics.js: Не найдены ключевые элементы.');
    return;
  }

  const ctx = canvas.getContext('2d');
  const SIZE = canvas.width || 450;
  canvas.width = SIZE;
  canvas.height = SIZE;

  let totalCount = 0;

  async function initTotalCount() {
    try {
      const all = await loadAllSSD();
      totalCount = Array.isArray(all) ? all.length : 0;
      updateShownInfo(0);
      drawEmpty();
    } catch {
      totalCount = 0;
      updateShownInfo(0);
      drawEmpty();
    }
  }
  initTotalCount();

  function updateShownInfo(shown) {
    const pct = totalCount ? Math.round((shown / totalCount) * 100) : 0;
    shownInfo.textContent = `Показано ${shown} из ${totalCount} записей (${pct}%)`;
  }

  function baseGray() {
    return '#E6E9EE';
  }

  function palette(i) {
    const fallback = ['#6B21A8','#4F46E5','#291152','#8B5CF6','#1E40AF','#A78BFA','#0EA5E9','#6EE7B7','#60A5FA','#d885f4'];
    return fallback[i % fallback.length];
  }

  function drawEmpty() {
    const cx = SIZE / 2, cy = SIZE / 2, r = SIZE / 2 - 6;
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = baseGray();
    ctx.fill();
    legendContainer.innerHTML = '<div style="color:#6B7280">Нет данных для отображения</div>';
  }

  function drawPieWithRest(ctxLocal, entriesArray, totalCountLocal) {
    const cx = SIZE / 2, cy = SIZE / 2, r = SIZE / 2 - 6;
    const filteredTotal = entriesArray.reduce((s, e) => s + (Number(e[1]) || 0), 0);
    const remainder = Math.max(0, totalCountLocal - filteredTotal);

    const data = [];
    entriesArray.forEach((pair, idx) => {
      const label = pair[0];
      const value = Number(pair[1]);
      if (value > 0) data.push({ label, value, color: palette(idx) });
    });
    if (remainder > 0) data.push({ label: "Остальные", value: remainder, color: baseGray() });

    ctxLocal.clearRect(0, 0, SIZE, SIZE);
    const tot = data.reduce((s, d) => s + d.value, 0);
    if (!tot) return [];

    let start = -Math.PI / 2;
    data.forEach(item => {
      const angle = (item.value / tot) * Math.PI * 2;
      ctxLocal.beginPath();
      ctxLocal.moveTo(cx, cy);
      ctxLocal.arc(cx, cy, r, start, start + angle);
      ctxLocal.closePath();
      ctxLocal.fillStyle = item.color;
      ctxLocal.fill();
      start += angle;
    });

    return data.map(d => ({
      label: d.label,
      value: d.value,
      percent: totalCountLocal ? (d.value / totalCountLocal) * 100 : 0,
      color: d.color
    }));
  }

  function getSelectedFiltersForAPI() {
    const f = {};
    const q = id => Array.from(document.querySelectorAll(`#${id} input:checked`)).map(i => i.value);
    const m = q('manufacturer-options'); if (m.length) f.manufacturer = m.join(',');
    const c = q('capacity-options'); if (c.length) f.capacity = c.join(',');
    const mt = q('memoryType-options'); if (mt.length) f.memory_type = mt.join(',');
    const tp = q('techProcess-options'); if (tp.length) f.tech_process = tp.join(',');
    const mm = q('memoryManufacturer-options'); if (mm.length) f.memory_manufacturer = mm.join(',');
    return f;
  }

  async function updateAnalytics() {
    const filters = getSelectedFiltersForAPI();
    let rows = [];
    try { rows = await loadAllSSD(); } catch { rows = []; }

    const filteredRows = filterRowsClient(rows, filters);
    const counts = {};
    filteredRows.forEach(r => counts[r.manufacturer] = (counts[r.manufacturer] || 0) + 1);

    const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const filteredSum = entries.reduce((s, e) => s + e[1], 0);

    const legendData = drawPieWithRest(ctx, entries, totalCount);
    renderLegend(legendData);
    updateShownInfo(filteredSum);
  }

  function renderLegend(legendArray) {
    legendContainer.innerHTML = '';
    if (!legendArray.length) {
      legendContainer.innerHTML = '<div style="color:#6B7280">Нет данных</div>';
      return;
    }
    legendArray.forEach(item => {
      const div = document.createElement('div');
      div.className = "legend-item";
      div.innerHTML = `<div class="legend-color" style="background:${item.color}"></div>
                       <div>${item.label} <span class="percent">(${item.percent.toFixed(1)}%)</span></div>`;
      legendContainer.appendChild(div);
    });
  }

  if (applyBtn) applyBtn.addEventListener('click', async e => { e.preventDefault(); updateAnalytics(); });
  if (clearBtn) clearBtn.addEventListener('click', async e => {
    e.preventDefault();
    document.querySelectorAll('.filter-option input').forEach(ch => ch.checked = false);
    updateAnalytics();
  });

 

  setTimeout(() => updateAnalytics(), 120);
});