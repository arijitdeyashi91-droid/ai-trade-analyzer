# AI Trade Analyzer

A static educational XAUUSD price-action analysis prototype.

## Included
- EMA 200 direction
- Swing-structure / trendline proxy
- Fibonacci retracement proximity (38.2%, 50%, 61.8%, 78.6%)
- Liquidity sweep proxy
- BOS / support / resistance checks
- Confluence summary and illustrative entry / SL / TP levels

## Important limitations
This starter does **not** connect to live TradingView or broker data, does not provide a real AI model, and cannot execute trades. Paste OHLC candles as CSV rows in this format:

`time,open,high,low,close`

Use at least 30 candles. Timestamp parsing assumes India Standard Time for the Asian-session approximation. Verify session definitions and all levels manually. This is educational software, not financial advice.

## Deploy
Import this repository into Vercel as a static project. Framework preset: Other. Leave build command and output directory blank. No environment variables are required for this prototype.
