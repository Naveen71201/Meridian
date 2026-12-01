import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  CreditCard,
  Landmark,
  RotateCcw,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  CryptoAsset,
  PaymentMethod,
  PortfolioState,
  PriceAlert,
  Transaction,
} from '../types/crypto';
import {
  formatCryptoPrice,
  formatFullDateTime,
  formatPct,
  formatQuantity,
  formatSignedUsd,
  formatUsd,
} from '../utils/format';
import { CoinBadge } from './CoinBadge';

interface FundingModalProps {
  open: boolean;
  initialKind: 'deposit' | 'withdraw';
  cashUsd: number;
  paymentMethods: PaymentMethod[];
  authToken: string | null;
  onClose: () => void;
  onSuccess: (receipt: Transaction, portfolio: PortfolioState) => void;
}

export const FundingModal: React.FC<FundingModalProps> = ({
  open,
  initialKind,
  cashUsd,
  paymentMethods,
  authToken,
  onClose,
  onSuccess,
}) => {
  const externalMethods = paymentMethods.filter((pm) => pm.type !== 'cash');
  const [kind, setKind] = useState<'deposit' | 'withdraw'>(initialKind);
  const [amount, setAmount] = useState<string>('2500');
  const [pmId, setPmId] = useState<string>(externalMethods[0]?.id ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setKind(initialKind);
    setError(null);
    if (!pmId && externalMethods[0]) {
      setPmId(externalMethods[0].id);
    }
  }, [initialKind, open, externalMethods, pmId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const selectedMethod = externalMethods.find((m) => m.id === pmId) ?? externalMethods[0];
  const numericAmt = Number(amount) || 0;
  const feeRate =
    kind === 'deposit'
      ? selectedMethod?.feeRate ?? 0
      : selectedMethod?.type === 'card' || selectedMethod?.type === 'apple_pay'
        ? 0.01
        : 0;
  const feeUsd = numericAmt * feeRate;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMethod) return;
    setSubmitting(true);
    setError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/funding', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          kind,
          amountUsd: numericAmt,
          paymentMethodId: selectedMethod.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Transfer failed.');
        return;
      }
      onSuccess(json.receipt, json.portfolio);
      onClose();
    } catch {
      setError('Network error while executing transfer.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Deposit or withdraw USD"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Cash Wallet Transfer
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg mb-4">
          <button
            type="button"
            onClick={() => {
              setKind('deposit');
              setError(null);
            }}
            className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              kind === 'deposit'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Deposit USD
          </button>
          <button
            type="button"
            onClick={() => {
              setKind('withdraw');
              setError(null);
            }}
            className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              kind === 'withdraw'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Withdraw USD
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              <label htmlFor="funding-amount" className="font-medium">
                Amount (USD)
              </label>
              <span className="font-mono tabular-nums">
                Available: {formatUsd(cashUsd)}
              </span>
            </div>
            <input
              id="funding-amount"
              type="number"
              min="10"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-3.5 py-2.5 text-base font-mono font-semibold tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="funding-method"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
            >
              {kind === 'deposit' ? 'Source Account' : 'Destination Account'}
            </label>
            <select
              id="funding-method"
              value={pmId}
              onChange={(e) => setPmId(e.target.value)}
              className="w-full px-3 py-2.5 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            >
              {externalMethods.map((pm) => (
                <option key={pm.id} value={pm.id}>
                  {pm.label}
                  {pm.last4 ? ` •••• ${pm.last4}` : ''} — {pm.settlementLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1 text-xs">
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>Transfer Amount</span>
              <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {formatUsd(numericAmt)}
              </span>
            </div>
            <div className="flex justify-between text-slate-500 dark:text-slate-400">
              <span>Processing Fee</span>
              <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                {formatUsd(feeUsd)}
              </span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800 font-semibold text-slate-900 dark:text-slate-100">
              <span>{kind === 'deposit' ? 'Total Charged' : 'Net Payout'}</span>
              <span className="font-mono tabular-nums">
                {formatUsd(kind === 'deposit' ? numericAmt + feeUsd : Math.max(0, numericAmt - feeUsd))}
              </span>
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || numericAmt < 10}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
            >
              {submitting
                ? 'Processing...'
                : kind === 'deposit'
                  ? 'Confirm Deposit'
                  : 'Confirm Withdrawal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface AddPaymentModalProps {
  open: boolean;
  authToken: string | null;
  onClose: () => void;
  onSuccess: (portfolio: PortfolioState) => void;
}

export const AddPaymentModal: React.FC<AddPaymentModalProps> = ({
  open,
  authToken,
  onClose,
  onSuccess,
}) => {
  const [type, setType] = useState<'bank' | 'card'>('bank');
  const [label, setLabel] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/payment-methods', {
        method: 'POST',
        headers,
        body: JSON.stringify({ type, label, accountNumber }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not link payment method.');
        return;
      }
      setLabel('');
      setAccountNumber('');
      onSuccess(json.portfolio);
      onClose();
    } catch {
      setError('Network error while saving payment method.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Link payment method"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Link Payment Method
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            onClick={() => setType('bank')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              type === 'bank'
                ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 text-slate-900 dark:text-slate-100'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            <Landmark className="w-4 h-4" />
            <span>Bank Account (0% fee)</span>
          </button>
          <button
            type="button"
            onClick={() => setType('card')}
            className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
              type === 'card'
                ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 text-slate-900 dark:text-slate-100'
                : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Debit Card (1.49% fee)</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="pm-label"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
            >
              {type === 'bank' ? 'Bank Name' : 'Card Label'}
            </label>
            <input
              id="pm-label"
              type="text"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={type === 'bank' ? 'e.g. Mercury Checking' : 'e.g. Mastercard Debit'}
              className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          <div>
            <label
              htmlFor="pm-digits"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
            >
              {type === 'bank' ? 'Account Number (last 4+ digits)' : 'Card Number (last 4+ digits)'}
            </label>
            <input
              id="pm-digits"
              type="text"
              required
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder={type === 'bank' ? '0000182934' : '4242 •••• •••• 1928'}
              className="w-full px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Linking...' : 'Save Payment Method'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ReceiptModalProps {
  receipt: Transaction | null;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ receipt, onClose }) => {
  useEffect(() => {
    if (!receipt) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [receipt, onClose]);

  if (!receipt) return null;

  const title =
    receipt.kind === 'buy'
      ? `Purchased ${receipt.symbol}`
      : receipt.kind === 'sell'
        ? `Sold ${receipt.symbol}`
        : receipt.kind === 'deposit'
          ? 'USD Deposit Settled'
          : 'USD Withdrawal Settled';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Order settlement receipt"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xl">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {title}
              </h3>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {receipt.id} · {formatFullDateTime(receipt.timestamp)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="border-t border-b border-slate-100 dark:border-slate-800 py-3.5 space-y-2 text-xs">
          {receipt.quantity && receipt.symbol && (
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Asset Quantity</span>
              <span className="font-mono font-medium tabular-nums text-slate-900 dark:text-slate-100">
                {formatQuantity(receipt.quantity, receipt.symbol)}
              </span>
            </div>
          )}
          {receipt.executionPrice && (
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Execution Price</span>
              <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatCryptoPrice(receipt.executionPrice)}
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Payment Method</span>
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {receipt.paymentMethodLabel}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Subtotal</span>
            <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatUsd(receipt.subtotalUsd)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Spread & Processing Fee</span>
            <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {formatUsd(receipt.feeUsd)}
            </span>
          </div>
          {typeof receipt.realizedPnlUsd === 'number' && (
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Realized P&L</span>
              <span
                className={`font-mono font-medium tabular-nums ${
                  receipt.realizedPnlUsd >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatSignedUsd(receipt.realizedPnlUsd)}
              </span>
            </div>
          )}
          <div className="flex justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-50">
            <span>{receipt.kind === 'sell' || receipt.kind === 'withdraw' ? 'Net Proceeds' : 'Total Settled'}</span>
            <span className="font-mono tabular-nums">{formatUsd(receipt.totalUsd)}</span>
          </div>
        </div>

        <div className="flex justify-end mt-4">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

interface PriceAlertModalProps {
  open: boolean;
  assets: CryptoAsset[];
  initialAssetId: string;
  alerts: PriceAlert[];
  authToken: string | null;
  onClose: () => void;
  onPortfolioUpdate: (portfolio: PortfolioState) => void;
}

export const PriceAlertModal: React.FC<PriceAlertModalProps> = ({
  open,
  assets,
  initialAssetId,
  alerts,
  authToken,
  onClose,
  onPortfolioUpdate,
}) => {
  const [assetId, setAssetId] = useState<string>(initialAssetId);
  const [condition, setCondition] = useState<'above' | 'below'>('above');
  const [targetPrice, setTargetPrice] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === assetId) ?? assets[0],
    [assets, assetId],
  );

  // Sync modal defaults when opened for a specific asset
  useEffect(() => {
    if (!open) return;
    setAssetId(initialAssetId);
    const asset = assets.find((a) => a.id === initialAssetId) ?? assets[0];
    if (asset) {
      const decimals = asset.price < 5 ? 4 : 2;
      setCondition('above');
      setTargetPrice((asset.price * 1.05).toFixed(decimals));
    }
    setNote('');
    setError(null);
  }, [open, initialAssetId]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !selectedAsset) return null;

  const numericTarget = Number(targetPrice);
  const validTarget = Number.isFinite(numericTarget) && numericTarget > 0;
  const distancePct =
    validTarget && selectedAsset.price > 0
      ? ((numericTarget - selectedAsset.price) / selectedAsset.price) * 100
      : null;

  const handleAssetChange = (nextId: string) => {
    setAssetId(nextId);
    const nextAsset = assets.find((a) => a.id === nextId);
    if (nextAsset) {
      const decimals = nextAsset.price < 5 ? 4 : 2;
      const mult = condition === 'above' ? 1.05 : 0.95;
      setTargetPrice((nextAsset.price * mult).toFixed(decimals));
    }
    setError(null);
  };

  const applyOffsetPreset = (pctOffset: number) => {
    const decimals = selectedAsset.price < 5 ? 4 : 2;
    const nextPrice = selectedAsset.price * (1 + pctOffset / 100);
    setCondition(pctOffset >= 0 ? 'above' : 'below');
    setTargetPrice(nextPrice.toFixed(decimals));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validTarget) {
      setError('Enter a valid target price greater than $0.00.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          assetId: selectedAsset.id,
          condition,
          targetPrice: numericTarget,
          note: note.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Could not create price alert.');
        return;
      }
      onPortfolioUpdate(json.portfolio);
      setNote('');
    } catch {
      setError('Network error while saving price alert.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAlert = async (id: string) => {
    setBusyId(id);
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`/api/alerts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers,
      });
      const json = await res.json();
      if (res.ok && json.portfolio) {
        onPortfolioUpdate(json.portfolio);
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRearmAlert = async (id: string) => {
    setBusyId(id);
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch(`/api/alerts/${encodeURIComponent(id)}/reset`, {
        method: 'POST',
        headers,
      });
      const json = await res.json();
      if (res.ok && json.portfolio) {
        onPortfolioUpdate(json.portfolio);
      }
    } finally {
      setBusyId(null);
    }
  };

  const assetAlerts = alerts.filter((a) => a.assetId === selectedAsset.id);
  const otherAlertsCount = alerts.length - assetAlerts.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Configure price alert"
    >
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Configure Price Alert
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Asset Selection + Live Spot Readout */}
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              <label htmlFor="alert-asset-select" className="font-medium">
                Asset
              </label>
              <span className="font-mono tabular-nums">
                Current Spot: {formatCryptoPrice(selectedAsset.price)}
              </span>
            </div>
            <div className="relative flex items-center">
              <div className="absolute left-3 pointer-events-none">
                <CoinBadge symbol={selectedAsset.symbol} color={selectedAsset.color} size="sm" />
              </div>
              <select
                id="alert-asset-select"
                value={selectedAsset.id}
                onChange={(e) => handleAssetChange(e.target.value)}
                className="w-full pl-12 pr-4 py-2.5 text-sm font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 cursor-pointer"
              >
                {assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.name} ({asset.symbol}) — {formatCryptoPrice(asset.price)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Condition Toggle */}
          <div>
            <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Trigger Condition
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCondition('above')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  condition === 'above'
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <TrendingUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Rises Above (≥)</span>
              </button>
              <button
                type="button"
                onClick={() => setCondition('below')}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  condition === 'below'
                    ? 'border-rose-600 bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-300'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <TrendingDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Drops Below (≤)</span>
              </button>
            </div>
          </div>

          {/* Target Price & Offset Presets */}
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              <label htmlFor="alert-target-price" className="font-medium">
                Threshold Price (USD)
              </label>
              {distancePct !== null && (
                <span
                  className={`font-mono tabular-nums ${
                    distancePct >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatPct(distancePct)} vs spot
                </span>
              )}
            </div>

            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-sm font-mono font-medium text-slate-500 dark:text-slate-400 select-none">
                $
              </span>
              <input
                id="alert-target-price"
                type="number"
                min="0"
                step="any"
                required
                value={targetPrice}
                onChange={(e) => {
                  setTargetPrice(e.target.value);
                  setError(null);
                }}
                placeholder="0.00"
                className="w-full pl-8 pr-4 py-2.5 text-base font-mono font-semibold tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
              />
            </div>

            <div className="grid grid-cols-5 gap-1.5 mt-2">
              {[-5, -2, 2, 5, 10].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => applyOffsetPreset(pct)}
                  className="py-1.5 text-xs font-mono font-medium rounded-md border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  {pct > 0 ? `+${pct}%` : `${pct}%`}
                </button>
              ))}
            </div>
          </div>

          {/* Optional Note */}
          <div>
            <label
              htmlFor="alert-note"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
            >
              Note (optional)
            </label>
            <input
              id="alert-note"
              type="text"
              maxLength={80}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Take profit level or dip buy trigger"
              className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600"
            />
          </div>

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting || !validTarget}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Saving...' : `Create ${selectedAsset.symbol} Alert`}
            </button>
          </div>
        </form>

        {/* Configured Alerts for Selected Asset */}
        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2.5">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {selectedAsset.symbol} Threshold Alerts ({assetAlerts.length})
            </h4>
            {otherAlertsCount > 0 && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {otherAlertsCount} on other assets
              </span>
            )}
          </div>

          {assetAlerts.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
              No price alerts set for {selectedAsset.name} yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
              {assetAlerts.map((item) => (
                <li
                  key={item.id}
                  className="py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                      {item.condition === 'above' ? (
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <TrendingDown className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                      )}
                      <span className="font-mono tabular-nums">
                        {item.condition === 'above' ? 'Above' : 'Below'}{' '}
                        {formatCryptoPrice(item.targetPrice)}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span
                        className={
                          item.status === 'triggered'
                            ? 'text-amber-600 dark:text-amber-400 font-medium'
                            : 'text-emerald-600 dark:text-emerald-400 font-medium'
                        }
                      >
                        {item.status === 'triggered' ? 'Triggered' : 'Watching'}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {item.status === 'triggered' && item.triggeredPrice
                        ? `Hit ${formatCryptoPrice(item.triggeredPrice)} · `
                        : ''}
                      {item.note || formatFullDateTime(item.createdAt)}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {item.status === 'triggered' && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleRearmAlert(item.id)}
                        title="Re-arm alert"
                        aria-label="Re-arm alert"
                        className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleDeleteAlert(item.id)}
                      title="Delete alert"
                      aria-label="Delete alert"
                      className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
