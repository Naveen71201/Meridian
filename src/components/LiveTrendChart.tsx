import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import type {
  CryptoAsset,
  CurrencyCode,
  HistoryPoint,
  Holding,
  TimeRange,
} from '../types/crypto';
import {
  formatChartTimestamp,
  formatCryptoPrice,
  formatFullDateTime,
  formatMoney,
  formatPct,
  formatSignedMoney,
} from '../utils/format';
import { CoinBadge } from './CoinBadge';

interface LiveTrendChartProps {
  assets: CryptoAsset[];
  selectedAsset: CryptoAsset;
  onSelectAsset: (assetId: string) => void;
  holdings: Holding[];
  cashUsd: number;
  totalPortfolioValue: number;
  currency: CurrencyCode;
  fxRate: number;
}

type ChartMode = 'asset' | 'portfolio';

const TIME_RANGES: TimeRange[] = ['1H', '24H', '7D', '1M', '1Y'];

export const LiveTrendChart: React.FC<LiveTrendChartProps> = ({
  assets,
  selectedAsset,
  onSelectAsset,
  holdings,
  cashUsd,
  totalPortfolioValue,
  currency,
  fxRate,
}) => {
  const [chartMode, setChartMode] = useState<ChartMode>('asset');
  const [range, setRange] = useState<TimeRange>('24H');
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [chartWidth, setChartWidth] = useState<number>(720);
  const chartHeight = 276;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 200) {
          setChartWidth(Math.floor(entry.contentRect.width));
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setHoverIndex(null);

    fetch(`/api/market/${encodeURIComponent(selectedAsset.id)}/history?range=${range}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to load market history');
        return (await res.json()) as { points: HistoryPoint[] };
      })
      .then((data) => {
        if (!active) return;
        setHistory(data.points || []);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load trend');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedAsset.id, range]);

  const liveAssetSeries = useMemo(() => {
    if (history.length === 0) return [];
    const copy = [...history];
    const last = copy[copy.length - 1];
    copy[copy.length - 1] = {
      ...last,
      price: selectedAsset.price,
      volume: last.volume > 0 ? last.volume : Math.round(selectedAsset.volume24h / 48),
      timestamp: selectedAsset.lastUpdated || Date.now(),
    };
    return copy;
  }, [history, selectedAsset.price, selectedAsset.volume24h, selectedAsset.lastUpdated]);

  const portfolioSeries = useMemo<HistoryPoint[]>(() => {
    const basePoints = 42;
    const now = Date.now();
    const stepMs =
      range === '1H'
        ? 90 * 1000
        : range === '24H'
          ? 35 * 60 * 1000
          : range === '7D'
            ? 4 * 60 * 60 * 1000
            : range === '1M'
              ? 18 * 60 * 60 * 1000
              : 8.5 * 24 * 60 * 60 * 1000;

    const assetMap = new Map(assets.map((a) => [a.id, a]));
    let weightedChange = 0;
    for (const h of holdings) {
      const a = assetMap.get(h.assetId);
      if (!a) continue;
      const val = h.quantity * a.price;
      weightedChange += val * (a.change24h / 100);
    }

    const effectiveDrift =
      totalPortfolioValue > 0 ? weightedChange / totalPortfolioValue : 0;
    const rangeMultiplier =
      range === '1H' ? 0.12 : range === '24H' ? 1 : range === '7D' ? 2.1 : range === '1M' ? 3.8 : 14;
    const startVal = Math.max(
      cashUsd,
      totalPortfolioValue / (1 + effectiveDrift * rangeMultiplier),
    );

    const pts: HistoryPoint[] = [];
    for (let i = 0; i < basePoints; i++) {
      const t = i / (basePoints - 1);
      let sampleSum = cashUsd;
      for (const h of holdings) {
        const a = assetMap.get(h.assetId);
        if (!a) continue;
        if (range === '24H' && a.sparkline.length > 1) {
          const idx = Math.min(
            a.sparkline.length - 1,
            Math.floor(t * (a.sparkline.length - 1)),
          );
          sampleSum += h.quantity * a.sparkline[idx];
        } else {
          const wave = Math.sin(t * Math.PI * 3.5 + h.quantity) * 0.012 * (1 - t);
          const interp = startVal + (totalPortfolioValue - startVal) * t;
          sampleSum = interp * (1 + wave);
          break;
        }
      }

      const val =
        i === basePoints - 1
          ? totalPortfolioValue
          : Math.max(0, Number(sampleSum.toFixed(2)));
      pts.push({
        timestamp: now - (basePoints - 1 - i) * stepMs,
        price: val,
        volume: Math.max(0, val - cashUsd),
      });
    }
    return pts;
  }, [assets, holdings, cashUsd, totalPortfolioValue, range]);

  const activeSeries = chartMode === 'asset' ? liveAssetSeries : portfolioSeries;

  const stats = useMemo(() => {
    if (activeSeries.length < 2) {
      return {
        first: selectedAsset.price,
        last: selectedAsset.price,
        delta: 0,
        deltaPct: selectedAsset.change24h,
        min: selectedAsset.low24h,
        max: selectedAsset.high24h,
        maxVol: selectedAsset.volume24h,
      };
    }
    const prices = activeSeries.map((p) => p.price);
    const vols = activeSeries.map((p) => p.volume);
    const first = prices[0];
    const last = prices[prices.length - 1];
    const delta = last - first;
    const deltaPct = first > 0 ? (delta / first) * 100 : 0;
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const maxVol = Math.max(...vols, 1);
    return { first, last, delta, deltaPct, min, max, maxVol };
  }, [activeSeries, selectedAsset]);

  const hoveredPoint =
    hoverIndex !== null && activeSeries[hoverIndex] ? activeSeries[hoverIndex] : null;

  const displayPrice = hoveredPoint ? hoveredPoint.price : stats.last;
  const displayDelta = hoveredPoint ? hoveredPoint.price - stats.first : stats.delta;
  const displayPct =
    hoveredPoint && stats.first > 0
      ? ((hoveredPoint.price - stats.first) / stats.first) * 100
      : chartMode === 'asset' && range === '24H'
        ? selectedAsset.change24h
        : stats.deltaPct;

  const isPositive = displayPct >= 0;
  const strokeColor = isPositive ? '#16A34A' : '#DC2626';

  const padLeft = 12;
  const padRight = 84;
  const padTop = 18;
  const padBottom = 30;
  const innerW = Math.max(120, chartWidth - padLeft - padRight);
  const innerH = Math.max(90, chartHeight - padTop - padBottom);
  const volMaxBarH = Math.round(innerH * 0.22);

  const { linePath, areaPath, coords, yTicks, baselineY } = useMemo(() => {
    if (activeSeries.length < 2) {
      return {
        linePath: '',
        areaPath: '',
        coords: [] as Array<{ x: number; y: number }>,
        yTicks: [] as Array<{ y: number; value: number }>,
        baselineY: padTop + innerH / 2,
      };
    }

    const span = stats.max - stats.min || stats.max * 0.02 || 1;
    const yMin = stats.min - span * 0.14;
    const yMax = stats.max + span * 0.08;
    const ySpan = yMax - yMin || 1;

    const pts = activeSeries.map((pt, i) => {
      const x = padLeft + (i / (activeSeries.length - 1)) * innerW;
      const y = padTop + (1 - (pt.price - yMin) / ySpan) * innerH;
      return { x, y };
    });

    const line = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const lastPt = pts[pts.length - 1];
    const firstPt = pts[0];
    const bottomY = padTop + innerH;
    const area = `${line} L ${lastPt.x.toFixed(1)} ${bottomY.toFixed(1)} L ${firstPt.x.toFixed(1)} ${bottomY.toFixed(1)} Z`;

    const ticks = [0, 0.33, 0.66, 1].map((ratio) => {
      const value = yMax - ratio * ySpan;
      const y = padTop + ratio * innerH;
      return { y, value };
    });

    const baseY = padTop + (1 - (stats.first - yMin) / ySpan) * innerH;

    return {
      linePath: line,
      areaPath: area,
      coords: pts,
      yTicks: ticks,
      baselineY: baseY,
    };
  }, [activeSeries, stats, innerW, innerH]);

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activeSeries.length < 2) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left - padLeft;
    const ratio = Math.max(0, Math.min(1, relX / innerW));
    const idx = Math.round(ratio * (activeSeries.length - 1));
    setHoverIndex(idx);
  };

  const quickAssets = assets.slice(0, 6);
  const hoveredCoord = hoverIndex !== null && coords[hoverIndex] ? coords[hoverIndex] : null;
  const lastCoord = coords.length > 0 ? coords[coords.length - 1] : null;

  // Compute safe floating tooltip position so it never overflows left or right
  const tooltipWidth = 196;
  const tooltipLeft = hoveredCoord
    ? hoveredCoord.x + 14 + tooltipWidth > padLeft + innerW
      ? Math.max(padLeft, hoveredCoord.x - tooltipWidth - 14)
      : hoveredCoord.x + 14
    : 0;
  const tooltipTop = hoveredCoord
    ? Math.max(8, Math.min(padTop + innerH - 86, hoveredCoord.y - 36))
    : 0;

  return (
    <section
      aria-label="Live market and portfolio trend chart"
      className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-xl p-5"
    >
      {/* Mode & Asset Switcher Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-1 p-1 bg-slate-100/90 dark:bg-slate-800/80 rounded-lg overflow-x-auto max-w-full">
          {quickAssets.map((asset) => {
            const active = chartMode === 'asset' && selectedAsset.id === asset.id;
            return (
              <button
                key={asset.id}
                type="button"
                onClick={() => {
                  setChartMode('asset');
                  onSelectAsset(asset.id);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  active
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {asset.symbol}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setChartMode('portfolio')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              chartMode === 'portfolio'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            My Portfolio
          </button>
        </div>

        {/* Timeframe Selector */}
        <div
          className="flex items-center gap-1 p-1 bg-slate-100/90 dark:bg-slate-800/80 rounded-lg"
          role="group"
          aria-label="Chart timeframe"
        >
          {TIME_RANGES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setRange(tf)}
              className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                range === tf
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* Price Readout & Unboxed Metadata */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-4 pb-3">
        <div className="flex items-start gap-3">
          {chartMode === 'asset' && (
            <CoinBadge symbol={selectedAsset.symbol} color={selectedAsset.color} size="lg" />
          )}
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {chartMode === 'asset'
                  ? `${selectedAsset.name} (${selectedAsset.symbol})`
                  : 'Real-Time Portfolio Valuation'}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {hoveredPoint
                  ? formatFullDateTime(hoveredPoint.timestamp)
                  : `${range} live trend`}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-3 mt-1">
              <span className="text-2xl sm:text-3xl font-semibold tracking-tight font-mono tabular-nums text-slate-900 dark:text-slate-50">
                {chartMode === 'asset'
                  ? formatCryptoPrice(displayPrice, currency, fxRate)
                  : formatMoney(displayPrice, currency, fxRate)}
              </span>

              <span
                className={`inline-flex items-center gap-1 text-sm font-mono font-medium tabular-nums ${
                  isPositive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {isPositive ? (
                  <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ArrowDownRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>{formatSignedMoney(displayDelta, currency, fxRate)}</span>
                <span>({formatPct(displayPct)})</span>
              </span>
            </div>
          </div>
        </div>

        {chartMode === 'asset' ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <span>24h High {formatCryptoPrice(selectedAsset.high24h, currency, fxRate)}</span>
            <span aria-hidden="true">·</span>
            <span>24h Low {formatCryptoPrice(selectedAsset.low24h, currency, fxRate)}</span>
            <span aria-hidden="true">·</span>
            <span>Vol {formatMoney(selectedAsset.volume24h, currency, fxRate, true)}</span>
            <span aria-hidden="true">·</span>
            <span>MCap {formatMoney(selectedAsset.marketCap, currency, fxRate, true)}</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <span>{holdings.length} active positions</span>
            <span aria-hidden="true">·</span>
            <span>Cash {formatMoney(cashUsd, currency, fxRate)}</span>
          </div>
        )}
      </div>

      {/* Interactive SVG Chart Canvas + Floating Tooltip */}
      <div ref={containerRef} className="relative w-full h-[276px] select-none">
        {loading && chartMode === 'asset' ? (
          <div className="w-full h-full flex items-center justify-center">
            <div className="w-full h-[228px] rounded-lg bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
          </div>
        ) : error && chartMode === 'asset' ? (
          <div className="w-full h-full flex flex-col items-center justify-center text-sm text-slate-500 dark:text-slate-400">
            <p>{error}</p>
          </div>
        ) : (
          <>
            <svg
              width={chartWidth}
              height={chartHeight}
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="w-full h-full overflow-visible touch-none cursor-crosshair"
              onPointerMove={handlePointerMove}
              onPointerLeave={() => setHoverIndex(null)}
              role="img"
              aria-label={`${chartMode === 'asset' ? selectedAsset.name : 'Portfolio'} ${range} price chart`}
            >
              <defs>
                <linearGradient id="trendAreaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeColor} stopOpacity="0.2" />
                  <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Horizontal Grid Lines & Right-Aligned Y-Axis Ticks */}
              {yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={padLeft}
                    y1={tick.y}
                    x2={padLeft + innerW}
                    y2={tick.y}
                    className="stroke-slate-100 dark:stroke-slate-800"
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft + innerW + 8}
                    y={tick.y + 4}
                    className="fill-slate-400 dark:fill-slate-500 text-[11px] font-mono tabular-nums"
                  >
                    {formatCryptoPrice(tick.value, currency, fxRate)}
                  </text>
                </g>
              ))}

              {/* Subtle Volume Bars along Chart Floor */}
              {chartMode === 'asset' &&
                activeSeries.map((pt, i) => {
                  const coord = coords[i];
                  if (!coord || pt.volume <= 0) return null;
                  const barH = Math.max(2, (pt.volume / stats.maxVol) * volMaxBarH);
                  const barW = Math.max(2, innerW / activeSeries.length - 1.5);
                  const isHovered = hoverIndex === i;
                  return (
                    <rect
                      key={i}
                      x={coord.x - barW / 2}
                      y={padTop + innerH - barH}
                      width={barW}
                      height={barH}
                      rx={1}
                      fill={strokeColor}
                      fillOpacity={isHovered ? 0.45 : 0.14}
                    />
                  );
                })}

              {/* Period Baseline Reference */}
              <line
                x1={padLeft}
                y1={baselineY}
                x2={padLeft + innerW}
                y2={baselineY}
                className="stroke-slate-300 dark:stroke-slate-700"
                strokeWidth="1"
                strokeDasharray="3 3"
              />

              {/* Gradient Fill */}
              {areaPath && <path d={areaPath} fill="url(#trendAreaGradient)" />}

              {/* Main Price Curve */}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {/* X-Axis Timestamps */}
              {activeSeries.length >= 4 &&
                [0, 0.33, 0.66, 1].map((ratio, idx) => {
                  const ptIdx = Math.round(ratio * (activeSeries.length - 1));
                  const pt = activeSeries[ptIdx];
                  const coord = coords[ptIdx];
                  if (!pt || !coord) return null;
                  return (
                    <text
                      key={idx}
                      x={coord.x}
                      y={chartHeight - 6}
                      textAnchor={idx === 0 ? 'start' : idx === 3 ? 'end' : 'middle'}
                      className="fill-slate-400 dark:fill-slate-500 text-[11px] font-mono tabular-nums"
                    >
                      {formatChartTimestamp(pt.timestamp, range)}
                    </text>
                  );
                })}

              {/* Live End Point Marker */}
              {lastCoord && !hoveredCoord && (
                <circle
                  cx={lastCoord.x}
                  cy={lastCoord.y}
                  r="4"
                  fill={strokeColor}
                  className="stroke-white dark:stroke-slate-900"
                  strokeWidth="2"
                />
              )}

              {/* Hover Crosshair & Active Point */}
              {hoveredCoord && hoveredPoint && (
                <g>
                  <line
                    x1={hoveredCoord.x}
                    y1={padTop}
                    x2={hoveredCoord.x}
                    y2={padTop + innerH}
                    className="stroke-slate-400 dark:stroke-slate-500"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={padLeft}
                    y1={hoveredCoord.y}
                    x2={padLeft + innerW}
                    y2={hoveredCoord.y}
                    className="stroke-slate-300/70 dark:stroke-slate-700/70"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={hoveredCoord.x}
                    cy={hoveredCoord.y}
                    r="5"
                    fill={strokeColor}
                    className="stroke-white dark:stroke-slate-900"
                    strokeWidth="2"
                  />
                </g>
              )}
            </svg>

            {/* Floating Hover Tooltip showing Precise Price & Volume */}
            {hoveredPoint && hoveredCoord && (
              <div
                style={{ left: tooltipLeft, top: tooltipTop, width: tooltipWidth }}
                className="pointer-events-none absolute z-20 rounded-lg bg-slate-900/95 dark:bg-slate-950/95 text-white border border-slate-700/80 px-3 py-2 shadow-lg backdrop-blur-xs"
              >
                <div className="text-[11px] font-mono text-slate-300">
                  {formatFullDateTime(hoveredPoint.timestamp)}
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-400">
                    {chartMode === 'asset' ? 'Price' : 'Total Value'}
                  </span>
                  <span className="font-mono font-semibold tabular-nums">
                    {chartMode === 'asset'
                      ? formatCryptoPrice(hoveredPoint.price, currency, fxRate)
                      : formatMoney(hoveredPoint.price, currency, fxRate)}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-400">
                    {chartMode === 'asset' ? 'Volume' : 'Crypto Assets'}
                  </span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {formatMoney(hoveredPoint.volume, currency, fxRate, true)}
                  </span>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};
