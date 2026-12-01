import React, { useMemo } from 'react';
import { ArrowDownRight, ArrowUpRight, Wallet } from 'lucide-react';
import type { CryptoAsset, CurrencyCode, Holding, OrderSide } from '../types/crypto';
import {
  formatCryptoPrice,
  formatMoney,
  formatPct,
  formatQuantity,
  formatSignedMoney,
} from '../utils/format';
import { CoinBadge } from './CoinBadge';

interface PortfolioModuleProps {
  assets: CryptoAsset[];
  holdings: Holding[];
  cashUsd: number;
  totalPortfolioValue: number;
  currency: CurrencyCode;
  fxRate: number;
  onQuickTrade: (assetId: string, side: OrderSide) => void;
  onOpenFunding: (kind: 'deposit' | 'withdraw') => void;
}

export const PortfolioModule: React.FC<PortfolioModuleProps> = ({
  assets,
  holdings,
  cashUsd,
  totalPortfolioValue,
  currency,
  fxRate,
  onQuickTrade,
  onOpenFunding,
}) => {
  const assetMap = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets]);

  const enrichedHoldings = useMemo(() => {
    return holdings
      .map((holding) => {
        const asset = assetMap.get(holding.assetId);
        const livePrice = asset?.price ?? holding.avgCostUsd;
        const prevPrice = asset?.prevPrice ?? livePrice;
        const marketValue = holding.quantity * livePrice;
        const costBasis = holding.quantity * holding.avgCostUsd;
        const unrealizedPnl = marketValue - costBasis;
        const unrealizedPct = costBasis > 0 ? (unrealizedPnl / costBasis) * 100 : 0;
        const allocationPct =
          totalPortfolioValue > 0 ? (marketValue / totalPortfolioValue) * 100 : 0;
        const tickDir: 'up' | 'down' | 'flat' =
          livePrice > prevPrice ? 'up' : livePrice < prevPrice ? 'down' : 'flat';

        return {
          ...holding,
          color: asset?.color ?? '#2563EB',
          change24h: asset?.change24h ?? 0,
          livePrice,
          marketValue,
          costBasis,
          unrealizedPnl,
          unrealizedPct,
          allocationPct,
          tickDir,
        };
      })
      .sort((a, b) => b.marketValue - a.marketValue);
  }, [holdings, assetMap, totalPortfolioValue]);

  const cashAllocationPct =
    totalPortfolioValue > 0 ? (cashUsd / totalPortfolioValue) * 100 : 100;

  return (
    <section
      aria-label="Real-time portfolio tracking"
      className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
    >
      {/* Header & Allocation Bar */}
      <div className="p-5 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Portfolio Holdings & Allocation
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live mark-to-market valuation across {enrichedHoldings.length} digital assets and USD cash
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenFunding('deposit')}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Deposit USD
            </button>
            <button
              type="button"
              onClick={() => onOpenFunding('withdraw')}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Withdraw
            </button>
          </div>
        </div>

        {/* Multi-Segment Allocation Bar */}
        <div
          className="w-full h-2.5 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 flex gap-0.5"
          role="img"
          aria-label="Portfolio asset allocation bar"
        >
          {enrichedHoldings.map((item) => (
            <div
              key={item.assetId}
              style={{
                width: `${Math.max(item.allocationPct, 0.5)}%`,
                backgroundColor: item.color,
              }}
              title={`${item.symbol}: ${item.allocationPct.toFixed(1)}%`}
              className="h-full transition-all duration-300"
            />
          ))}
          {cashAllocationPct > 0.2 && (
            <div
              style={{ width: `${cashAllocationPct}%` }}
              title={`USD Cash: ${cashAllocationPct.toFixed(1)}%`}
              className="h-full bg-slate-400 dark:bg-slate-600 transition-all duration-300"
            />
          )}
        </div>

        {/* Allocation Legend */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-3 text-xs">
          {enrichedHoldings.map((item) => (
            <div key={item.assetId} className="flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              <span className="font-medium text-slate-700 dark:text-slate-300">{item.symbol}</span>
              <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {item.allocationPct.toFixed(1)}%
              </span>
            </div>
          ))}
          <div className="flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-xs bg-slate-400 dark:bg-slate-600 shrink-0"
              aria-hidden="true"
            />
            <span className="font-medium text-slate-700 dark:text-slate-300">USD Cash</span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {cashAllocationPct.toFixed(1)}%
            </span>
          </div>
        </div>
      </div>

      {/* Holdings Data Grid */}
      {enrichedHoldings.length === 0 ? (
        <div className="p-10 text-center">
          <Wallet className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No active cryptocurrency positions
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
            Your cash balance of {formatMoney(cashUsd, currency, fxRate)} is ready for instant execution.
          </p>
          <button
            type="button"
            onClick={() => onQuickTrade('bitcoin', 'buy')}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer"
          >
            Buy First Asset
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-5">Asset</th>
                <th className="py-2.5 px-4 text-right">Holdings</th>
                <th className="py-2.5 px-4 text-right">Avg Entry</th>
                <th className="py-2.5 px-4 text-right">Live Price</th>
                <th className="py-2.5 px-4 text-right">Market Value</th>
                <th className="py-2.5 px-4 text-right">Unrealized P&L</th>
                <th className="py-2.5 px-4 text-right">Weight</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {enrichedHoldings.map((row) => {
                const pnlPos = row.unrealizedPnl >= 0;
                return (
                  <tr
                    key={row.assetId}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-2.5">
                        <CoinBadge symbol={row.symbol} color={row.color} size="sm" />
                        <div>
                          <div className="font-medium text-slate-900 dark:text-slate-100 text-xs sm:text-sm">
                            {row.name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {row.symbol}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                      {formatQuantity(row.quantity, row.symbol)}
                    </td>

                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400">
                      {formatCryptoPrice(row.avgCostUsd, currency, fxRate)}
                    </td>

                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums text-xs font-medium transition-colors ${
                        row.tickDir === 'up'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : row.tickDir === 'down'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {formatCryptoPrice(row.livePrice, currency, fxRate)}
                    </td>

                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {formatMoney(row.marketValue, currency, fxRate)}
                    </td>

                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      <div
                        className={`inline-flex items-center justify-end gap-0.5 font-medium ${
                          pnlPos
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {pnlPos ? (
                          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>{formatSignedMoney(row.unrealizedPnl, currency, fxRate)}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {formatPct(row.unrealizedPct)}
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                      {row.allocationPct.toFixed(1)}%
                    </td>

                    <td className="py-3 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onQuickTrade(row.assetId, 'buy')}
                          className="px-2.5 py-1 text-xs font-medium rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Buy
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickTrade(row.assetId, 'sell')}
                          className="px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Sell
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
