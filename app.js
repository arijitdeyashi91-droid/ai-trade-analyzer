(function () {
  'use strict';
  const API = 'https://biquote.io/api';
  const $ = id => document.getElementById(id);
  const names = { XAUUSD: 'Gold — XAUUSD', XAGUSD: 'Silver — XAGUSD', EURUSD: 'EUR/USD', GBPUSD: 'GBP/USD', USDJPY: 'USD/JPY', BTCUSDT: 'Bitcoin — BTC/USDT', ETHUSDT: 'Ethereum — ETH/USDT', NAS100: 'NASDAQ 100 — NAS100', US30: 'Dow Jones — US30' };
  let busy = false;

  async function getJSON(url) {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error(`API returned HTTP ${response.status}`);
    return response.json();
  }

  async function loadPrice() {
    const symbol = $('market').value;
    $('marketName').textContent = names[symbol] || symbol;
    try {
      const data = await getJSON(`${API}/${encodeURIComponent(symbol)}?allowStale=false`);
      if (data.mid == null || !Number.isFinite(Number(data.mid))) throw new Error('Price field not provided by API');
      $('price').textContent = Number(data.mid).toLocaleString(undefined, { maximumFractionDigits: 5 });
      $('marketStatus').textContent = `Market: ${data.marketState || 'status unavailable'} • Quote age: ${data.quoteAgeSeconds ?? '—'} sec`;
      $('connectionBadge').textContent = 'API CONNECTED';
      $('connectionBadge').className = 'badge live';
    } catch (err) {
      $('price').textContent = 'Unavailable';
      $('marketStatus').textContent = `${symbol}: ${err.message}. This symbol may not be supported by the current API.`;
      $('connectionBadge').textContent = 'DATA UNAVAILABLE';
      $('connectionBadge').className = 'badge neutral';
    }
  }

  async function loadCandles() {
    if (busy) return;
    busy = true;
    const symbol = $('market').value, timeframe = $('timeframe').value;
    $('status').textContent = `Loading ${symbol} ${timeframe} candles…`;
    $('dataBadge').textContent = 'LOADING';
    try {
      const result = await getJSON(`${API}/${encodeURIComponent(symbol)}/ohlc?interval=${encodeURIComponent(timeframe)}&limit=350`);
      if (!Array.isArray(result.bars) || !result.bars.length) throw new Error('No candle data returned for this market/timeframe.');
      const bars = result.bars.filter(b => !b.isOpen).sort((a, b) => new Date(a.openTime) - new Date(b.openTime));
      const csv = bars.map(b => [b.openTime, b.open, b.high, b.low, b.close].join(',')).join('\n');
      $('candles').value = csv;
      const candles = window.TradeAnalyzer.parseCSV(csv);
      const analysis = window.TradeAnalyzer.analyze(candles);
      window.TradeAnalyzer.render(analysis);
      $('status').textContent = `Analyzed ${candles.length} closed ${timeframe} candles for ${symbol}.`;
      $('dataBadge').textContent = 'LIVE CANDLES';
      $('dataBadge').className = 'badge live';
    } catch (err) {
      $('status').textContent = `Could not analyze ${symbol}: ${err.message}`;
      $('dataBadge').textContent = 'NO DATA';
      $('dataBadge').className = 'badge neutral';
      $('bias').textContent = 'WAITING';
      $('headline').textContent = 'No analysis available';
    } finally { busy = false; }
  }

  $('loadLive').addEventListener('click', async () => { await loadPrice(); await loadCandles(); });
  $('market').addEventListener('change', async () => { await loadPrice(); await loadCandles(); });
  $('timeframe').addEventListener('change', loadCandles);
  loadPrice();
  loadCandles();
  setInterval(loadPrice, 15000);
})();
