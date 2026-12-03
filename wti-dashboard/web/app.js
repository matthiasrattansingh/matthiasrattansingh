/* WTI dashboard front end - no build step. Chart.js 4 from CDN. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const css = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();
  const CT = "America/Chicago";
  const fmtTime = new Intl.DateTimeFormat("en-US", { timeZone: CT, hour: "numeric", minute: "2-digit" });
  const fmtTimeS = new Intl.DateTimeFormat("en-US", { timeZone: CT, hour: "numeric", minute: "2-digit", second: "2-digit" });
  const fmtDay = new Intl.DateTimeFormat("en-US", { timeZone: CT, weekday: "short", month: "short", day: "numeric" });
  const usd = (v, d = 2) => (v == null || isNaN(v) ? "—" : "$" + Number(v).toFixed(d));
  const pct = (v, d = 0) => (v == null ? "—" : (v * 100).toFixed(d) + "%");
  const signed = (v) => (v == null ? "—" : (v >= 0 ? "+" : "−") + "$" + Math.abs(v).toFixed(2));

  let mode = "live";           // "live" or a YYYY-MM-DD string
  let lastState = null;
  let lastHistKey = null;
  let liveCache = { date: null, rows: [], settle: null };
  let mainChart = null, pmfChart = null;
  let settleTs = null;

  // ------------------------------------------------------------------ charts
  const settleLinePlugin = {
    id: "settleLine",
    afterDatasetsDraw(chart) {
      if (settleTs == null) return;
      const x = chart.scales.x.getPixelForValue(settleTs);
      const { top, bottom, left, right } = chart.chartArea;
      if (x < left || x > right) return;
      const ctx = chart.ctx;
      ctx.save();
      ctx.strokeStyle = css("--settle");
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.fillStyle = css("--text-secondary");
      ctx.font = "12px system-ui, sans-serif";
      ctx.textAlign = x > right - 90 ? "right" : "left";
      ctx.fillText("1:30 PM CT settle", x + (ctx.textAlign === "right" ? -6 : 6), top + 12);
      ctx.restore();
    },
  };

  function baseScaleOpts() {
    return {
      grid: { color: css("--grid") },
      border: { color: css("--border") },
      ticks: { color: css("--text-secondary"), font: { size: 11.5 } },
    };
  }

  function makeMainChart() {
    const ctx = $("main");
    mainChart = new Chart(ctx, {
      type: "line",
      data: { datasets: [
        { label: "WTI spot", data: [], borderColor: css("--series-spot"), backgroundColor: css("--series-spot"),
          borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, spanGaps: true, tension: 0 },
        { label: "Implied mean", data: [], borderColor: css("--series-mean"), backgroundColor: css("--series-mean"),
          borderWidth: 2, pointRadius: 0, pointHoverRadius: 4, spanGaps: true, tension: 0,
          fill: { target: 0, above: css("--gap-above"), below: css("--gap-below") } },
        { label: "Implied median", data: [], borderColor: css("--text-secondary"), backgroundColor: css("--text-secondary"),
          borderWidth: 1.5, borderDash: [2, 3], pointRadius: 0, pointHoverRadius: 3, spanGaps: true, hidden: true },
        { label: "Actual settle", data: [], borderColor: css("--settle"), backgroundColor: css("--settle"),
          borderWidth: 1.5, borderDash: [8, 4], pointRadius: 0, pointHoverRadius: 0 },
      ] },
      options: {
        animation: false, maintainAspectRatio: false, parsing: false, normalized: true,
        interaction: { mode: "index", intersect: false, axis: "x" },
        scales: {
          x: { type: "linear", ...baseScaleOpts(),
               ticks: { ...baseScaleOpts().ticks, maxTicksLimit: 10, callback: (v) => fmtTime.format(v) } },
          y: { ...baseScaleOpts(), grace: "8%", ticks: { ...baseScaleOpts().ticks, callback: (v) => "$" + Number(v).toFixed(2) } },
        },
        plugins: {
          legend: { labels: { color: css("--text-primary"), boxWidth: 14, boxHeight: 3, font: { size: 12 },
                              filter: (item, data) => data.datasets[item.datasetIndex].data.length > 0 } },
          tooltip: {
            callbacks: {
              title: (items) => items.length ? fmtDay.format(items[0].parsed.x) + " · " + fmtTimeS.format(items[0].parsed.x) + " CT" : "",
              label: (it) => ` ${it.dataset.label}: ${usd(it.parsed.y, 3)}`,
              afterBody: (items) => {
                const s = items.find((i) => i.datasetIndex === 0), m = items.find((i) => i.datasetIndex === 1);
                return s && m ? ` Gap: ${signed(m.parsed.y - s.parsed.y)}` : "";
              },
            },
          },
        },
      },
      plugins: [settleLinePlugin],
    });
  }

  function makePmfChart() {
    pmfChart = new Chart($("pmf"), {
      type: "bar",
      data: { labels: [], datasets: [{ label: "P(settle in band)", data: [], backgroundColor: [], borderRadius: { topLeft: 4, topRight: 4 },
                                       borderSkipped: "bottom", categoryPercentage: 0.9, barPercentage: 0.92 }] },
      options: {
        animation: false, maintainAspectRatio: false,
        scales: {
          x: { ...baseScaleOpts(), grid: { display: false }, ticks: { ...baseScaleOpts().ticks, maxRotation: 60, minRotation: 45 } },
          y: { ...baseScaleOpts(), beginAtZero: true, ticks: { ...baseScaleOpts().ticks, callback: (v) => v + "%" } },
        },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (it) => ` ${it.parsed.y.toFixed(1)}% chance of settling in this band` } },
        },
      },
    });
  }

  // ------------------------------------------------------------------ render
  function renderMain(rows, settleValue) {
    const spot = [], mean = [], median = [];
    for (const r of rows) {
      if (r.spot != null) spot.push({ x: r.t, y: r.spot });
      if (r.mean != null) mean.push({ x: r.t, y: r.mean });
      if (r.median != null) median.push({ x: r.t, y: r.median });
    }
    const ds = mainChart.data.datasets;
    ds[0].data = spot; ds[1].data = mean; ds[2].data = median;
    // keep the shaded gap aligned: fill needs equal-length, same-x arrays
    if (spot.length !== mean.length) ds[1].fill = false;
    else ds[1].fill = { target: 0, above: css("--gap-above"), below: css("--gap-below") };

    let xmin = rows.length ? rows[0].t : settleTs - 6 * 3600e3;
    let xmax = rows.length ? rows[rows.length - 1].t : settleTs;
    if (settleTs != null) { xmax = Math.max(xmax, settleTs + 10 * 60e3); xmin = Math.min(xmin, settleTs - 60 * 60e3); }
    ds[3].data = settleValue != null ? [{ x: xmin, y: settleValue }, { x: xmax, y: settleValue }] : [];
    mainChart.options.scales.x.min = xmin;
    mainChart.options.scales.x.max = xmax;
    mainChart.update();
    $("main-empty").hidden = rows.length > 0;
  }

  function renderLadder(ladder, stats, when) {
    const tbody = $("ladder").querySelector("tbody");
    tbody.innerHTML = "";
    $("ladder-time").textContent = when ? "as of " + fmtTimeS.format(when) + " CT" : "";
    if (!ladder || !ladder.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty">No ladder available.</td></tr>';
      pmfChart.data.labels = []; pmfChart.data.datasets[0].data = []; pmfChart.update();
      return;
    }
    const lo = stats && stats.band_low, hi = stats && stats.band_high;
    for (const r of ladder) {
      const tr = document.createElement("tr");
      if (r.strike === lo || r.strike === hi) tr.className = "hi";
      else if (r.p >= 0.985 || r.p <= 0.015) tr.className = "dim";
      tr.innerHTML =
        `<td>${usd(r.strike)}</td><td>${r.bid.toFixed(2)}</td><td>${r.ask.toFixed(2)}</td>` +
        `<td class="pcol"><div class="pbar"><span>${pct(r.p, 1)}</span><i style="width:${Math.round(r.p * 80)}px"></i></div></td>` +
        `<td>${r.drop == null ? "—" : pct(r.drop, 1)}</td>` +
        `<td>${Math.round(r.volume).toLocaleString()}</td><td>${Math.round(r.oi).toLocaleString()}</td>`;
      tbody.appendChild(tr);
    }
    // keep the most likely band in view (only when the user has not scrolled away)
    const wrap = tbody.closest(".table-wrap"), hiRow = tbody.querySelector("tr.hi");
    if (hiRow && !wrap.dataset.userScrolled) {
      wrap.scrollTop = hiRow.offsetTop - wrap.clientHeight / 2 + hiRow.offsetHeight;
    }
    // band chart: trim to the region that carries probability
    const bands = ladder.slice(0, -1).map((r, i) => ({ lo: r.strike, hi: ladder[i + 1].strike, p: r.drop }));
    let a = bands.findIndex((b) => b.p > 0.004), z = bands.length - 1 - [...bands].reverse().findIndex((b) => b.p > 0.004);
    if (a < 0) { a = 0; z = bands.length - 1; }
    a = Math.max(0, a - 1); z = Math.min(bands.length - 1, z + 1);
    const shown = bands.slice(a, z + 1);
    pmfChart.data.labels = shown.map((b) => `${b.lo.toFixed(2)}–${b.hi.toFixed(2)}`);
    pmfChart.data.datasets[0].data = shown.map((b) => Math.max(0, b.p * 100));
    pmfChart.data.datasets[0].backgroundColor = shown.map((b) => (b.lo === lo ? css("--bar-hi") : css("--bar")));
    pmfChart.update();
  }

  function renderTiles(s) {
    // s: {spot, mean, median, median_note, band_low, band_high, band_prob, gap, spotStale, spotSub, lastK, last, lastSub, lastStale}
    $("t-spot").textContent = usd(s.spot);
    $("t-spot-s").textContent = s.spotSub || "";
    $("t-spot-s").className = "s" + (s.spotStale ? " stale" : "");
    $("t-mean").textContent = usd(s.mean);
    $("t-median").textContent = s.median != null ? usd(s.median) : (s.median_note || "—");
    $("t-band").textContent = s.band_low != null ? `${usd(s.band_low)}–${s.band_high.toFixed(2)}` : "—";
    $("t-band-s").textContent = s.band_prob != null ? `${pct(s.band_prob, 1)} implied probability` : "";
    const g = s.gap;
    $("t-gap").textContent = g == null ? "—" : (g >= 0 ? "▲ " : "▼ ") + signed(g);
    $("t-gap-s").textContent = g == null ? "" : g >= 0 ? "market prices settle above spot" : "market prices settle below spot";
    $("t-last-k").textContent = s.lastK || "Last poll";
    $("t-last").textContent = s.last || "—";
    $("t-last-s").textContent = s.lastSub || "";
    $("t-last-s").className = "s" + (s.lastStale ? " stale" : "");
  }

  function setStatus(text, cls) { const b = $("status"); b.textContent = text; b.className = "badge " + (cls || ""); }
  function banner(msg) { const b = $("banner"); b.hidden = !msg; b.textContent = msg || ""; }

  function tickCountdown() {
    const el = $("countdown");
    if (mode !== "live" || settleTs == null) { el.textContent = ""; return; }
    const ms = settleTs - Date.now();
    if (ms <= 0) { el.textContent = "· settling"; return; }
    const h = Math.floor(ms / 3600e3), m = Math.floor((ms % 3600e3) / 60e3), sec = Math.floor((ms % 60e3) / 1e3);
    el.textContent = `· in ${h ? h + "h " : ""}${m}m ${h ? "" : sec + "s"}`;
  }

  // ------------------------------------------------------------------ data
  async function getJSON(url, headers) {
    const r = await fetch(url, { cache: "no-store", headers });
    if (!r.ok) throw new Error(url.split("?")[0] + " → " + r.status);
    return r.json();
  }

  // ---- data layer: local Python server (/api/*) or hosted Supabase (window.WTI_CONFIG)
  const CFG = window.WTI_CONFIG || null;
  const MONTHS = ["JAN","FEB","MAR","APR","MAY","JUN","JUL","AUG","SEP","OCT","NOV","DEC"];
  const etHour = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hour: "numeric", hourCycle: "h23" });
  function settleMs(ds) {           // 2:30 PM ET on date ds
    const [y, m, d] = ds.split("-").map(Number);
    const est = Date.UTC(y, m - 1, d, 19, 30);
    return Number(etHour.format(est)) === 15 ? est - 3600e3 : est;
  }
  const tickerFor = (ds) => { const [y, m, d] = ds.split("-"); return `KXWTI-${y.slice(2)}${MONTHS[+m - 1]}${d}14`; };
  function sb(path) {
    return getJSON(CFG.supabaseUrl + "/rest/v1/" + path, { apikey: CFG.key, Authorization: "Bearer " + CFG.key });
  }
  const POLL_COLS = "t,event,spot,spot_stale,mean,median,band_low,band_high,band_prob,gap";
  const toRow = (r) => ({ ...r, t: Date.parse(r.t) });

  const api = CFG ? {
    async state() {
      const [row] = await sb("wti_state?id=eq.1&select=payload,updated_at");
      const st = (row && row.payload) || {};
      st.updated_at = row ? Date.parse(row.updated_at) : null;
      return st;
    },
    async dates() {
      const days = await sb("wti_days?select=event_date,settle,final&order=event_date.desc");
      return { current: lastState && lastState.event_date,
               dates: days.map((d) => ({ date: d.event_date, settle: d.settle, final: d.final })) };
    },
    async history(ds, sinceMs) {
      const rows = [];
      const since = sinceMs ? "&t=gt." + encodeURIComponent(new Date(sinceMs).toISOString()) : "";
      for (let off = 0; ; off += 1000) {           // PostgREST caps responses at 1000 rows
        const page = await sb(`wti_polls?select=${POLL_COLS}&event_date=eq.${ds}${since}&order=t.asc&limit=1000&offset=${off}`);
        rows.push(...page.map(toRow));
        if (page.length < 1000) break;
      }
      const [lad] = sinceMs ? [null] : await sb(`wti_ladders?event_date=eq.${ds}&select=event,t,ladder,stats`);
      const [st] = await sb(`wti_settles?event_date=eq.${ds}&select=settle,final`);
      return { date: ds, event: tickerFor(ds), settle_ts: settleMs(ds), settle: st ? st.settle : null,
               settle_final: st ? st.final : false, rows,
               ladder: lad ? { ...lad, t: Date.parse(lad.t) } : null, incremental: !!sinceMs };
    },
  } : {
    state: () => getJSON("/api/state"),
    dates: () => getJSON("/api/dates"),
    history: (ds) => getJSON("/api/history?date=" + ds),
  };

  // Stale flags, computed the same way in both modes.
  function markStale(st) {
    const now = Date.now(), limit = (st.poll_interval || 60) * 2.5 * 1000;
    const poller_down = st.updated_at != null && now - st.updated_at > limit;
    if (st.kalshi_stale == null || CFG)
      st.kalshi_stale = !!st.kalshi_error || !st.kalshi_fetched_at || now - st.kalshi_fetched_at > limit;
    if (st.spot_stale == null || CFG)
      st.spot_stale = !!st.spot_error || !st.spot_fetched_at || now - st.spot_fetched_at > limit;
    if (poller_down && !st.message) st.message = "The cloud poller hasn't reported for a few minutes — showing the last data it saved.";
    return st;
  }

  async function refreshDates() {
    try {
      const d = await api.dates();
      const sel = $("day"), keep = sel.value;
      sel.innerHTML = '<option value="live">Live</option>';
      for (const it of d.dates) {
        if (it.date === d.current) continue;
        const o = document.createElement("option");
        o.value = it.date;
        o.textContent = it.date + (it.settle != null ? `  (settled $${Number(it.settle).toFixed(2)})` : "");
        sel.appendChild(o);
      }
      sel.value = [...sel.options].some((o) => o.value === keep) ? keep : "live";
    } catch (e) { /* keep the old list */ }
  }

  async function refreshLive() {
    if (mode !== "live") return;
    let st;
    try {
      st = markStale(await api.state());
    } catch (e) {
      setStatus("server unreachable — showing last data", "stale");
      return;
    }
    lastState = st;
    settleTs = st.settle_ts;
    $("event").textContent = st.event ? `${st.event} · ${st.event_date}` : "—";

    const stale = st.kalshi_stale || st.spot_stale;
    if (st.status === "no_event") setStatus("no event", "stale");
    else if (stale) setStatus("stale data", "stale");
    else setStatus("live", "live");

    const errs = [];
    if (st.kalshi_error) errs.push("Kalshi: " + st.kalshi_error);
    if (st.spot_error) errs.push("Yahoo: " + st.spot_error);
    banner(st.message || (errs.length ? "Last poll failed, showing last good data. " + errs.join(" · ") : null));

    const s = st.stats || {};
    const gap = s.mean != null && st.spot != null ? s.mean - st.spot : null;
    renderTiles({
      ...s, spot: st.spot, gap,
      spotStale: st.spot_stale,
      spotSub: st.spot_ts ? "quote " + fmtTime.format(st.spot_ts) + " CT" + (st.spot_stale ? " · stale" : "") : (st.spot_stale ? "stale" : ""),
      lastK: "Last poll",
      last: st.last_poll ? fmtTimeS.format(st.last_poll) + " CT" : "—",
      lastSub: st.kalshi_fetched_at
        ? "Kalshi " + fmtTimeS.format(st.kalshi_fetched_at) + (st.kalshi_stale ? " · stale" : "") + (st.next_poll ? " · next " + fmtTimeS.format(st.next_poll) : "")
        : "",
      lastStale: st.kalshi_stale,
    });
    renderLadder(st.ladder, s, st.kalshi_fetched_at);

    const key = st.event_date + "|" + st.kalshi_fetched_at;
    if (st.event_date && key !== lastHistKey) {
      lastHistKey = key;
      try {
        // hosted: fetch only rows newer than what we already have for this day
        const cached = liveCache.date === st.event_date ? liveCache.rows : [];
        const since = CFG && cached.length ? cached[cached.length - 1].t : null;
        const h = await api.history(st.event_date, since);
        liveCache = { date: st.event_date, rows: h.incremental ? cached.concat(h.rows) : h.rows, settle: h.settle };
        if (mode === "live") renderMain(liveCache.rows, liveCache.settle);
      } catch (e) { /* keep last chart */ }
    }
  }

  async function showDay(ds) {
    let h;
    try { h = await api.history(ds); }
    catch (e) { banner("Could not load " + ds + ": " + e.message); return; }
    settleTs = h.settle_ts;
    $("event").textContent = `${h.event} · ${h.date}`;
    setStatus("historical", "hist");
    banner(null);
    const last = h.rows[h.rows.length - 1] || {};
    renderTiles({
      ...last,
      spotSub: last.t ? "last poll " + fmtTime.format(last.t) + " CT" : "",
      lastK: "Actual settle",
      last: h.settle != null ? usd(h.settle) : "unknown",
      lastSub: h.settle != null
        ? (last.mean != null ? `final mean − settle: ${signed(last.mean - h.settle)}` : "") + (h.settle_final ? "" : " · provisional")
        : "not yet finalized on Kalshi",
    });
    renderMain(h.rows, h.settle);
    renderLadder(h.ladder && h.ladder.ladder, h.ladder && h.ladder.stats, h.ladder && h.ladder.t);
  }

  // ------------------------------------------------------------------ boot
  function boot() {
    makeMainChart();
    makePmfChart();
    $("day").addEventListener("change", (e) => {
      mode = e.target.value;
      lastHistKey = null;
      liveCache = { date: null, rows: [], settle: null };
      delete document.querySelector(".table-wrap").dataset.userScrolled;
      if (mode === "live") refreshLive(); else showDay(mode);
    });
    const wrap = document.querySelector(".table-wrap");
    wrap.addEventListener("wheel", () => { wrap.dataset.userScrolled = "1"; }, { passive: true });
    wrap.addEventListener("touchmove", () => { wrap.dataset.userScrolled = "1"; }, { passive: true });
    refreshLive().then(refreshDates);
    setInterval(refreshLive, 15e3);
    setInterval(refreshDates, 5 * 60e3);
    setInterval(tickCountdown, 1e3);
    window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => location.reload());
  }
  if (window.Chart) boot();
  else {
    banner("Chart library failed to load from the CDN — check your internet connection.");
    window.addEventListener("load", () => window.Chart && (banner(null), boot()));
  }
})();
