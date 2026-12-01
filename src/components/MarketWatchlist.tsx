import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpDown, ArrowUpRight, Bell, Search } from 'lucide-react';
import type {
  CryptoAsset,
  CurrencyCode,
  Holding,
  OrderSide,
  PriceAlert,
} from '../types/crypto';
import { formatCryptoPrice, formatMoney, formatPct } from '../utils/format';
import { CoinBadge } from './CoinBadge';
import { Sparkline } from './Sparkline';

interface MarketWatchlistProps {
  assets: CryptoAsset[];
  holdings: Holding[];
  alerts: PriceAlert[];
  selectedAssetId: string;
  currency: CurrencyCode;
  fxRate: number;
  onSelectAsset: (assetId: string) => void;
  onQuickTrade: (assetId: string, side: OrderSide) => void;
  onSetAlert: (assetId: string) => void;
}

type MarketFilter = 'all' | 'gainers' | 'losers' | 'owned';
type SortKey = 'marketCap' | 'price' | 'change24h' | 'volume24h';

export const MarketWatchlist: React.FC<MarketWatchlistProps> = ({
  assets,
  holdings,
  alerts,
  selectedAssetId,
  currency,
  fxRate,
  onSelectAsset,
  onQuickTrade,
  onSetAlert,
}) => {
  const [search, setSearch] = useState<string>('');
  const [filter, setFilter] = useState<MarketFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('marketCap');
  const [sortAsc, setSortAsc] = useState<boolean>(false);

  const ownedIds = useMemo(() => new Set(holdings.map((h) => h.assetId)), [holdings]);
  const alertCountsByAsset = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of alerts) {
      if (a.status === 'active') {
        map.set(a.assetId, (map.get(a.assetId) ?? 0) + 1);
      }
    }
    return map;
  }, [alerts]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = assets.filter((asset) => {
      if (q && !asset.name.toLowerCase().includes(q) && !asset.symbol.toLowerCase().includes(q)) {
        return false;
      }
      if (filter === 'gainers') return asset.change24h >= 0;
      if (filter === 'losers') return asset.change24h < 0;
      if (filter === 'owned') return ownedIds.has(asset.id);
      return true;
    });

    return [...list].sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      return sortAsc ? diff : -diff;
    });
  }, [assets, search, filter, sortKey, sortAsc, ownedIds]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  return (
    <section
      aria-label="Live cryptocurrency market trends"
      className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
    >
      {/* Toolbar */}
      <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Live Market Trends
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Select any asset to inspect its live trend curve or execute an instant trade
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter ticker or name..."
              aria-label="Filter cryptocurrency markets"
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 w-48"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'gainers', label: 'Gainers' },
                { id: 'losers', label: 'Losers' },
                { id: 'owned', label: 'Owned' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Market Table */}
      {filteredAssets.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
          No matching assets found for the current filter.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-5">Asset</th>
                <th className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('price')}
                    className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <span>Price</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('change24h')}
                    className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <span>24h Change</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right hidden sm:table-cell">24h Trend</th>
                <th className="py-2.5 px-4 text-right hidden md:table-cell">
                  <button
                    type="button"
                    onClick={() => toggleSort('volume24h')}
                    className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <span>24h Volume</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-4 text-right hidden lg:table-cell">
                  <button
                    type="button"
                    onClick={() => toggleSort('marketCap')}
                    className="inline-flex items-center gap-1 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <span>Market Cap</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {filteredAssets.map((asset) => {
                const isSelected = asset.id === selectedAssetId;
                const isPos = asset.change24h >= 0;
                const tickUp = asset.price > asset.prevPrice;
                const tickDown = asset.price < asset.prevPrice;
                const activeAlertsCount = alertCountsByAsset.get(asset.id) ?? 0;

                return (
                  <tr
                    key={asset.id}
                    onClick={() => onSelectAsset(asset.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50/50 dark:bg-blue-950/25'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-2.5">
                        <CoinBadge symbol={asset.symbol} color={asset.color} size="sm" />
                        <div>
                          <div className="font-medium text-slate-900 dark:text-slate-100 text-xs sm:text-sm">
                            {asset.name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                            {asset.symbol}
                            {activeAlertsCount > 0 ? ` · ${activeAlertsCount} alert${activeAlertsCount > 1 ? 's' : ''}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td
                      className={`py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold transition-colors ${
                        tickUp
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : tickDown
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {formatCryptoPrice(asset.price, currency, fxRate)}
                    </td>

                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                      <span
                        className={`inline-flex items-center justify-end gap-0.5 font-medium ${
                          isPos
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isPos ? (
                          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <ArrowDownRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>{formatPct(asset.change24h)}</span>
                      </span>
                    </td>

                    <td className="py-3 px-4 hidden sm:table-cell">
                      <div className="flex justify-end">
                        <Sparkline data={asset.sparkline} positive={isPos} />
                      </div>
                    </td>

                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 hidden md:table-cell">
                      {formatMoney(asset.volume24h, currency, fxRate, true)}
                    </td>

                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400 hidden lg:table-cell">
                      {formatMoney(asset.marketCap, currency, fxRate, true)}
                    </td>

                    <td
                      className="py-3 px-5 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSetAlert(asset.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Bell className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span>Set Alert</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickTrade(asset.id, 'buy')}
                          className="px-3 py-1 text-xs font-medium rounded-md bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Trade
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
