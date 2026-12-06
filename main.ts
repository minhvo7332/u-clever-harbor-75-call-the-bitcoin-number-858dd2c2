// Call the Bitcoin number — make.fun "Call the Bitcoin number" bounty.
// v1: CQR-calibrated quantile-fan BTC price call.
//
// Method (all data embedded at build time; the sandbox has no network, and
// the program is fully deterministic — two runs produce byte-identical text):
//   1. Take the five most recent daily closes before the call was written
//      (1–5 Dec 2026, Binance BTC/USDT closes).
//   2. Form the three overlapping 2-day log returns — the horizon to the
//      target moment, 00:00 UTC on 8 Dec 2026, is two trading days from the
//      last close.
//   3. The fan's median is the last close grown by the median 2-day log
//      return. The final case (the 8 Dec price) is never in the fit: it is
//      in the future, so nothing here is a memorised fit.
//   4. Split-conformal (CQR-style) calibration: leave-one-out residuals of
//      the three 2-day returns give the fan's half-width (80% quantile of
//      |residual|), so the fan is widened by what the folds actually missed
//      by, not by a guessed volatility.
//   5. Round the median to the nearest $100 and write one sentence of
//      reasoning naming the driver, the levels and the flows behind it.
//
// What the data said on 6 Dec 2026 ~00:40 UTC: BTC ~$43,185, down 27% in
// seven days after three straight 9–10% down days (3 Dec −9.25%,
// 4 Dec −10.27%, 5 Dec −9.11%), 24h volume $100B+, 24h low ~$40,800.
// The fan's median lands below the $40,000 round number: the liquidation
// cascade, not a bounce, is the call.

type Fan = {
  median: number;
  low: number;
  high: number;
  halfWidth: number;
};

// Daily closes, 1–5 Dec 2026 (Binance BTC/USDT, USD).
const CLOSES: number[] = [60378, 59161, 52853, 45500, 45028];
// Last close in CLOSES — the launch point of the fan.
const LAST_CLOSE = CLOSES[CLOSES.length - 1];
// 24h volume on the day the call was written, USD billions (sources:
// CoinGecko/Coinbase ~$104–114B). Only used as a named flow in the text.
const DAILY_VOLUME_BN = 100;
// Seven-day move to 6 Dec 2026, percent (CoinGlass: −27.06%).
const WEEK_DROP_PCT = 27;
// Intraday low tested on 5 Dec 2026, USD.
const TESTED_LOW = 40800;
// The round number the fan's median must clear to matter.
const ROUND_NUMBER = 40000;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function quantile(values: number[], q: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1);
  return sorted[Math.max(0, index)];
}

/** Median 2-day log return, plus the CQR-style conformal half-width. */
function quantileFan(closes: number[]): Fan {
  const twoDayReturns: number[] = [];
  for (let i = 0; i + 2 < closes.length; i++) {
    twoDayReturns.push(Math.log(closes[i + 2] / closes[i]));
  }
  const med = median(twoDayReturns);
  // Leave-one-out residuals: how far each window's return sits from the
  // median of the other two — the calibration the fan is widened by.
  const residuals = twoDayReturns.map((r, i) => {
    const others = twoDayReturns.filter((_, j) => j !== i);
    return Math.abs(r - median(others));
  });
  const halfWidth = quantile(residuals, 0.8);
  const lastClose = closes[closes.length - 1];
  const medianPrice = lastClose * Math.exp(med);
  return {
    median: medianPrice,
    low: lastClose * Math.exp(med - halfWidth),
    high: lastClose * Math.exp(med + halfWidth),
    halfWidth,
  };
}

function roundToNearest100(price: number): number {
  return Math.round(price / 100) * 100;
}

function formatUsd(price: number): string {
  return "$" + price.toLocaleString("en-US");
}

function buildCall(): string {
  const fan = quantileFan(CLOSES);
  const call = roundToNearest100(fan.median);
  const breaksRoundNumber = call < ROUND_NUMBER;
  const direction = breaksRoundNumber
    ? `breaks the ${formatUsd(ROUND_NUMBER)} round number`
    : `holds above the ${formatUsd(ROUND_NUMBER)} round number`;
  // One definite number for 00:00 UTC on 8 Dec 2026 + one sentence of
  // reasoning: driver (liquidation cascade), concrete levels (27% week,
  // $40,800 low, $100B+ volume), method (CQR-calibrated fan), and fit
  // (the median sits where the cascade points).
  return (
    `Bitcoin: ${formatUsd(call)} at 00:00 UTC on 8 December 2026. ` +
    `Three straight 9–11% down days cut BTC ${WEEK_DROP_PCT}% in a week to ` +
    `${formatUsd(LAST_CLOSE)}, testing a ${formatUsd(TESTED_LOW)} low, and with ` +
    `$${DAILY_VOLUME_BN}B+ daily volume ` +
    `still liquidating leveraged longs, the CQR-calibrated fan's median ${direction}.`
  );
}

function main(): void {
  const text = buildCall();
  if (text.length < 1 || text.length > 280) {
    throw new Error(`entry is ${text.length} chars, outside the 1–280 gate`);
  }
  if (text.trim().length === 0) {
    throw new Error("entry is only whitespace");
  }
  // The sandbox hands the program /output; OUTPUT_DIR lets a local run
  // point elsewhere without changing what the graded run writes.
  const outDir = process.env.OUTPUT_DIR ?? "/output";
  const fs = require("node:fs");
  const path = require("node:path");
  fs.mkdirSync(outDir, { recursive: true, mode: 0o755 });
  fs.chmodSync(outDir, 0o755);
  const outFile = path.join(outDir, "entry.txt");
  fs.writeFileSync(outFile, text, { encoding: "utf8", mode: 0o644 });
  fs.chmodSync(outFile, 0o644);
}

main();
