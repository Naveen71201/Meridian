import React, { useMemo, useState } from 'react';
import { Download, Search } from 'lucide-react';
import type { CurrencyCode, Transaction } from '../types/crypto';
import {
  formatCryptoPrice,
  formatFullDateTime,
  formatMoney,
  formatQuantity,
  formatSignedMoney,
} from '../utils/format';

interface TransactionsViewProps {
  transactions: Transaction[];
  currency: CurrencyCode;
  fxRate: number;
  onSelectReceipt: (tx: Transaction) => void;
}

type TxFilter = 'all' | 'buy' | 'sell' | 'transfers';

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  transactions,
  currency,
  fxRate,
  onSelectReceipt,
}) => {
  const [filter, setFilter] = useState<TxFilter>('all');
  const [search, setSearch] = useState<string>('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filter === 'buy' && tx.kind !== 'buy') return false;
      if (filter === 'sell' && tx.kind !== 'sell') return false;
      if (filter === 'transfers' && tx.kind !== 'deposit' && tx.kind !== 'withdraw') {
        return false;
      }
      if (q) {
        const match =
          tx.id.toLowerCase().includes(q) ||
          (tx.symbol ?? '').toLowerCase().includes(q) ||
          (tx.assetName ?? '').toLowerCase().includes(q) ||
          tx.paymentMethodLabel.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [transactions, filter, search]);

  const handleDownloadCsv = () => {
    const header = [
      'Order ID',
      'Date',
      'Type',
      'Asset',
      'Quantity',
      'Execution Price (USD)',
      'Subtotal (USD)',
      'Fee (USD)',
      'Total (USD)',
      'Payment Method',
      'Status',
    ].join(',');

    const rows = filtered.map((tx) =>
      [
        tx.id,
        new Date(tx.timestamp).toISOString(),
        tx.kind.toUpperCase(),
        tx.symbol ?? 'USD',
        tx.quantity ?? '',
        tx.executionPrice ?? '',
        tx.subtotalUsd.toFixed(2),
        tx.feeUsd.toFixed(2),
        tx.totalUsd.toFixed(2),
        `"${tx.paymentMethodLabel.replace(/"/g, '""')}"`,
        tx.status,
      ].join(','),
    );

    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `meridian-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const kindLabel = (kind: Transaction['kind']) => {
    switch (kind) {
      case 'buy':
        return 'Buy Order';
      case 'sell':
        return 'Sell Order';
      case 'deposit':
        return 'USD Deposit';
      case 'withdraw':
        return 'USD Withdrawal';
    }
  };

  return (
    <section
      aria-label="Order and payment ledger"
      className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
    >
      <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Payment & Order History
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Settled purchases, asset sales, and cash transfers · Click any row for full receipt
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
              placeholder="Search order ID or asset..."
              aria-label="Search transaction ledger"
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 w-48"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'buy', label: 'Buys' },
                { id: 'sell', label: 'Sells' },
                { id: 'transfers', label: 'Transfers' },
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

          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download CSV</span>
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
          No transactions match your current filter.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-5">Order / Timestamp</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Asset & Quantity</th>
                <th className="py-2.5 px-4 text-right">Exec Price</th>
                <th className="py-2.5 px-4">Payment Method</th>
                <th className="py-2.5 px-4 text-right">Fee</th>
                <th className="py-2.5 px-5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {filtered.map((tx) => (
                <tr
                  key={tx.id}
                  onClick={() => onSelectReceipt(tx)}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                >
                  <td className="py-3 px-5">
                    <div className="font-mono font-medium text-slate-900 dark:text-slate-100">
                      {tx.id}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {formatFullDateTime(tx.timestamp)}
                    </div>
                  </td>

                  <td className="py-3 px-4 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {kindLabel(tx.kind)}
                  </td>

                  <td className="py-3 px-4 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {tx.quantity && tx.symbol
                      ? formatQuantity(tx.quantity, tx.symbol)
                      : 'USD Cash'}
                  </td>

                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {tx.executionPrice ? formatCryptoPrice(tx.executionPrice, currency, fxRate) : '—'}
                  </td>

                  <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                    {tx.paymentMethodLabel}
                  </td>

                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {formatMoney(tx.feeUsd, currency, fxRate)}
                  </td>

                  <td className="py-3 px-5 text-right font-mono tabular-nums">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatMoney(tx.totalUsd, currency, fxRate)}
                    </div>
                    {typeof tx.realizedPnlUsd === 'number' && (
                      <div
                        className={`text-[11px] ${
                          tx.realizedPnlUsd >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        P&L {formatSignedMoney(tx.realizedPnlUsd, currency, fxRate)}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
