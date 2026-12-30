(function () {
  'use strict';
  const $ = id => document.getElementById(id);

  function parseCSV(raw) {
    return raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(line => {
      const p = line.split(',').map(s => s.trim());
      if (p.length < 5) throw new Error('Each candle row needs time,open,high,low,close.');
      const n = p.slice(1, 5).map(Number);
      if (n.some(v => !Number.isFinite(v))) throw new Error('Invalid OHLC number in: ' + line);
      if (n[2] > Math.max(n[0], n[3]) || n[3] < Math.min(n[0], n[2])) {
        // Basic sanity is checked below without rejecting valid candles.
      }
      if (n[2] < Math.max(n[0], n[3]) || n[3] > Math.min(n[0], n[2])) throw new Error('Invalid high/low values in: ' + line);
      return { time: p[0], open: n[0], high: n[1], low: n[2], close: n[3] };
    });
  }

  function ema(values, period) {
    if (values.length < period) return null;
    const k = 2 / (period + 1);
    let value = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
    for (let i = period; i < values.length; i++) value = values[i] * k + value * (1 - k);
    return value;
  }

  function pivots(candles, kind, span = 2) {
    const out = [];
    for (let i = span; i < candles.length - span; i++) {
      const v = candles[i][kind];
      let ok = true;
      for (let j = i - span; j <= i + span; j++) {
        if (j === i) continue;
        if ((kind === 'high' && candles[j].high >= v) || (kind === 'low' && candles[j].low <= v)) { ok = false; break; }
      }
      if (ok) out.push({ i, v });
    }
    return out;
  }

  function near(a, b, fraction = 0.0018) {
    return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(Math.abs(a) * fraction, 1e-8);
  }

  function analyze(c) {
    if (!Array.isArray(c) || c.length < 205) throw new Error('At least 205 closed candles are needed for EMA 200 and structure analysis.');
    const closes = c.map(x => x.close), last = c[c.length - 1], e = ema(closes, 200);
    const highs = pivots(c, 'high'), lows = pivots(c, 'low');
    const lh = highs[highs.length - 1], ph = highs[highs.length - 2];
    const ll = lows[lows.length - 1], pl = lows[lows.length - 2];
    const bullStructure = !!(lh && ph && ll && pl && lh.v > ph.v && ll.v > pl.v);
    const bearStructure = !!(lh && ph && ll && pl && lh.v < ph.v && ll.v < pl.v);
    const trendUp = !!(ll && pl && ll.v > pl.v), trendDown = !!(lh && ph && lh.v < ph.v);
    const support = ll ? ll.v : Math.min(...c.slice(-30).map(x => x.low));
    const resistance = lh ? lh.v : Math.max(...c.slice(-30).map(x => x.high));

    const up = last.close > e, down = last.close < e;
    const checks = [];
    checks.push(['EMA 200', up ? 'Price above EMA 200' : 'Price below EMA 200', up, down]);
    checks.push(['Market structure', bullStructure ? 'Higher highs + higher lows' : bearStructure ? 'Lower highs + lower lows' : 'Mixed / unclear', bullStructure, bearStructure]);
    checks.push(['Trendline', trendUp ? 'Rising swing-low line' : trendDown ? 'Falling swing-high line' : 'No clear slope', trendUp, trendDown]);

    let fibText = 'Not enough confirmed swing points', fibBull = false, fibBear = false, fibLevel = null;
    if (lh && ll) {
      const bullishLeg = lh.i > ll.i;
      const lo = Math.min(lh.v, ll.v), hi = Math.max(lh.v, ll.v), range = hi - lo;
      if (range > 0) {
        const levels = [0.382, 0.5, 0.618, 0.786].map(r => ({ r, p: bullishLeg ? hi - range * r : lo + range * r }));
        const match = levels.find(x => near(last.close, x.p, 0.0015));
        fibLevel = match ? match.p : null;
        fibText = match ? `Near ${(match.r * 100).toFixed(1)}% retracement (${match.p.toFixed(5)})` : levels.map(x => `${(x.r * 100).toFixed(1)}% ${x.p.toFixed(5)}`).join(' • ');
        fibBull = !!match && bullishLeg;
        fibBear = !!match && !bullishLeg;
      }
    }
    checks.push(['Fibonacci', fibText, fibBull, fibBear]);

    const prior = c.slice(-25, -1);
    const priorLow = Math.min(...prior.map(x => x.low)), priorHigh = Math.max(...prior.map(x => x.high));
    const bullSweep = last.low < priorLow && last.close > priorLow;
    const bearSweep = last.high > priorHigh && last.close < priorHigh;
    checks.push(['Liquidity sweep', bullSweep ? 'Sell-side liquidity swept' : bearSweep ? 'Buy-side liquidity swept' : 'No confirmed sweep', bullSweep, bearSweep]);

    const bullBreak = !!lh && last.close > lh.v, bearBreak = !!ll && last.close < ll.v;
    checks.push(['BOS', bullBreak ? 'Bullish structure break' : bearBreak ? 'Bearish structure break' : 'No fresh confirmed break', bullBreak, bearBreak]);
    const srBull = near(last.close, support), srBear = near(last.close, resistance);
    checks.push(['Support / resistance', srBull ? 'Near latest support' : srBear ? 'Near latest resistance' : 'Away from latest pivot', srBull, srBear]);

    const buy = checks.reduce((n, x) => n + (x[2] ? 1 : 0), 0);
    const sell = checks.reduce((n, x) => n + (x[3] ? 1 : 0), 0);
    const side = buy >= 4 && buy > sell ? 'BUY' : sell >= 4 && sell > buy ? 'SELL' : 'WAIT';
    const entry = last.close;
    const risk = side === 'BUY' ? Math.max(entry - support, entry * 0.001) : side === 'SELL' ? Math.max(resistance - entry, entry * 0.001) : null;
    const sl = side === 'BUY' ? entry - risk : side === 'SELL' ? entry + risk : null;
    const tp = side === 'BUY' ? entry + risk * 2 : side === 'SELL' ? entry - risk * 2 : null;
    return { checks, side, score: Math.max(buy, sell), buy, sell, e, support, resistance, fibLevel, last, entry, sl, tp };
  }

  function render(r) {
    $('bias').textContent = r.side;
    $('bias').className = 'badge ' + (r.side === 'BUY' ? 'buy' : r.side === 'SELL' ? 'sell' : 'neutral');
    $('headline').textContent = r.side === 'WAIT' ? 'NO CLEAR SETUP' : r.side === 'BUY' ? 'BULLISH CONFLUENCE — WAIT FOR ENTRY CONFIRMATION' : 'BEARISH CONFLUENCE — WAIT FOR ENTRY CONFIRMATION';
    $('score').textContent = `Confluence: ${r.score}/7 • BUY ${r.buy}/7 • SELL ${r.sell}/7 • Signal threshold: 4/7`;
    $('checks').innerHTML = r.checks.map(x => `<div class="check"><b>${x[0]}</b><span class="${x[2] ? 'yes' : x[3] ? 'bad' : 'no'}">${x[1]}</span></div>`).join('');
    $('entry').textContent = r.side === 'WAIT' ? 'Wait for confirmation' : r.entry.toFixed(5);
    $('sl').textContent = r.sl == null ? '—' : r.sl.toFixed(5);
    $('tp').textContent = r.tp == null ? '—' : r.tp.toFixed(5);
    $('ema').textContent = r.e.toFixed(5);
    $('explain').textContent = 'Rule-based educational analysis. Trendline is inferred from confirmed swing points; Fibonacci uses the latest swing pair. SL/TP are illustrative 1:2 risk-reward levels, not trade instructions. Validate manually.';
  }

  window.TradeAnalyzer = { parseCSV, analyze, render };
})();
