import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  CreditCard,
  Landmark,
  Plus,
  Smartphone,
  Wallet,
} from 'lucide-react';
import type {
  CryptoAsset,
  CurrencyCode,
  Holding,
  OrderSide,
  PaymentMethod,
  PortfolioState,
  Transaction,
} from '../types/crypto';
import {
  CURRENCY_META,
  formatCryptoPrice,
  formatMoney,
  formatQuantity,
  formatSignedMoney,
} from '../utils/format';
import { CoinBadge } from './CoinBadge';

interface TradePaymentPanelProps {
  assets: CryptoAsset[];
  selectedAsset: CryptoAsset;
  onSelectAsset: (assetId: string) => void;
  side: OrderSide;
  onSideChange: (side: OrderSide) => void;
  cashUsd: number;
  holdings: Holding[];
  paymentMethods: PaymentMethod[];
  currency: CurrencyCode;
  fxRate: number;
  authToken: string | null;
  onOrderSuccess: (receipt: Transaction, nextState: PortfolioState) => void;
  onOpenAddPayment: () => void;
  onOpenFunding: (kind: 'deposit' | 'withdraw') => void;
}

const TRADING_FEE_RATE = 0.0025;

export const TradePaymentPanel: React.FC<TradePaymentPanelProps> = ({
  assets,
  selectedAsset,
  onSelectAsset,
  side,
  onSideChange,
  cashUsd,
  holdings,
  paymentMethods,
  currency,
  fxRate,
  authToken,
  onOrderSuccess,
  onOpenAddPayment,
  onOpenFunding,
}) => {
  const [inputMode, setInputMode] = useState<'fiat' | 'asset'>('fiat');
  const [rawAmount, setRawAmount] = useState<string>('500');
  const [paymentMethodId, setPaymentMethodId] = useState<string>('pm-cash');
  const [reviewing, setReviewing] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const currencySymbol = CURRENCY_META[currency].symbol;
  const rawAmountRef = useRef<string>(rawAmount);
  rawAmountRef.current = rawAmount;
  const prevCurrencyRef = useRef<{ currency: CurrencyCode; fxRate: number }>({
    currency,
    fxRate,
  });

  useEffect(() => {
    const prev = prevCurrencyRef.current;
    if (prev.currency !== currency) {
      if (inputMode === 'fiat') {
        const currentVal = Number(rawAmountRef.current);
        if (Number.isFinite(currentVal) && currentVal > 0) {
          const usdEquivalent = currentVal / Math.max(prev.fxRate, 1e-8);
          const nextFiat = usdEquivalent * fxRate;
          const decimals = currency === 'JPY' ? 0 : 2;
          setRawAmount(nextFiat.toFixed(decimals));
        }
      }
      setReviewing(false);
      setError(null);
      prevCurrencyRef.current = { currency, fxRate };
    } else if (prev.fxRate !== fxRate) {
      prevCurrencyRef.current = { currency, fxRate };
    }
  }, [currency, fxRate, inputMode]);

  const selectedHolding = useMemo(
    () => holdings.find((h) => h.assetId === selectedAsset.id) ?? null,
    [holdings, selectedAsset.id],
  );

  const activePaymentMethod = useMemo(
    () => paymentMethods.find((pm) => pm.id === paymentMethodId) ?? paymentMethods[0],
    [paymentMethods, paymentMethodId],
  );

  const numericInput = Number(rawAmount);
  const validInput = Number.isFinite(numericInput) && numericInput > 0 ? numericInput : 0;
  const safeFxRate = Math.max(fxRate, 1e-8);

  const calculation = useMemo(() => {
    const price = selectedAsset.price;
    const subtotalUsd =
      inputMode === 'fiat' ? validInput / safeFxRate : validInput * price;
    const quantity =
      inputMode === 'fiat' ? subtotalUsd / Math.max(price, 1e-8) : validInput;

    const tradingFeeUsd = subtotalUsd * TRADING_FEE_RATE;
    const paymentFeeRate =
      side === 'buy'
        ? activePaymentMethod?.feeRate ?? 0
        : activePaymentMethod?.type === 'card' || activePaymentMethod?.type === 'apple_pay'
          ? 0.01
          : 0;
    const paymentFeeUsd = subtotalUsd * paymentFeeRate;
    const totalFeeUsd = tradingFeeUsd + paymentFeeUsd;

    const totalUsd =
      side === 'buy' ? subtotalUsd + totalFeeUsd : Math.max(0, subtotalUsd - totalFeeUsd);

    const estimatedRealizedPnl =
      side === 'sell' && selectedHolding
        ? (price - selectedHolding.avgCostUsd) * quantity - totalFeeUsd
        : null;

    return {
      quantity,
      subtotalUsd,
      tradingFeeUsd,
      paymentFeeUsd,
      totalFeeUsd,
      totalUsd,
      estimatedRealizedPnl,
    };
  }, [
    selectedAsset.price,
    inputMode,
    validInput,
    safeFxRate,
    side,
    activePaymentMethod,
    selectedHolding,
  ]);

  const fiatPresets = useMemo(() => {
    if (currency === 'JPY') return [10000, 50000, 100000, 500000];
    if (currency === 'INR') return [5000, 25000, 50000, 250000];
    return [100, 500, 1000, 5000];
  }, [currency]);

  const insufficientCash =
    side === 'buy' &&
    activePaymentMethod?.type === 'cash' &&
    calculation.totalUsd > cashUsd + 0.01;

  const insufficientHolding =
    side === 'sell' &&
    (!selectedHolding || calculation.quantity > selectedHolding.quantity * 1.001);

  const canSubmit =
    calculation.subtotalUsd >= 1 && !insufficientCash && !insufficientHolding && !submitting;

  const handlePresetBuy = (fiatAmt: number) => {
    setError(null);
    setReviewing(false);
    setInputMode('fiat');
    setRawAmount(String(fiatAmt));
  };

  const handlePresetSell = (fraction: number) => {
    if (!selectedHolding) return;
    setError(null);
    setReviewing(false);
    setInputMode('asset');
    const qty = Number((selectedHolding.quantity * fraction).toFixed(6));
    setRawAmount(String(qty));
  };

  const handleExecuteOrder = async () => {
    if (!canSubmit || !activePaymentMethod) return;
    setSubmitting(true);
    setError(null);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          assetId: selectedAsset.id,
          side,
          usdAmount: inputMode === 'fiat' ? calculation.subtotalUsd : undefined,
          quantity: inputMode === 'asset' ? calculation.quantity : undefined,
          paymentMethodId: activePaymentMethod.id,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Order execution failed.');
        setReviewing(false);
        return;
      }
      setReviewing(false);
      onOrderSuccess(json.receipt, json.portfolio);
    } catch {
      setError('Network error while processing payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderPaymentIcon = (type: PaymentMethod['type']) => {
    switch (type) {
      case 'cash':
        return <Wallet className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />;
      case 'bank':
        return <Landmark className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />;
      case 'card':
        return <CreditCard className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />;
      case 'apple_pay':
        return <Smartphone className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />;
    }
  };

  return (
    <aside
      aria-label="Buy and sell crypto payment terminal"
      className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between"
    >
      <div>
        {/* Segmented Buy / Sell Switch */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg mb-4">
          <button
            type="button"
            onClick={() => {
              onSideChange('buy');
              setReviewing(false);
              setError(null);
            }}
            className={`py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              side === 'buy'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Buy Crypto
          </button>
          <button
            type="button"
            onClick={() => {
              onSideChange('sell');
              setReviewing(false);
              setError(null);
            }}
            className={`py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
              side === 'sell'
                ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            Sell Crypto
          </button>
        </div>

        {/* Asset Selector */}
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <label htmlFor="trade-asset-select" className="font-medium">
              Asset
            </label>
            <span className="font-mono tabular-nums">
              {selectedHolding
                ? `Held: ${formatQuantity(selectedHolding.quantity, selectedAsset.symbol)}`
                : `Held: 0 ${selectedAsset.symbol}`}
            </span>
          </div>
          <div className="relative flex items-center">
            <div className="absolute left-3 pointer-events-none">
              <CoinBadge symbol={selectedAsset.symbol} color={selectedAsset.color} size="sm" />
            </div>
            <select
              id="trade-asset-select"
              value={selectedAsset.id}
              onChange={(e) => {
                onSelectAsset(e.target.value);
                setReviewing(false);
                setError(null);
              }}
              className="w-full pl-12 pr-4 py-2.5 text-sm font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600 cursor-pointer"
            >
              {assets.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.name} ({asset.symbol}) — {formatCryptoPrice(asset.price, currency, fxRate)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Amount Input */}
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <label htmlFor="trade-amount-input" className="font-medium">
              {side === 'buy' ? 'Purchase Amount' : 'Sell Amount'} (
              {inputMode === 'fiat' ? currency : selectedAsset.symbol})
            </label>
            <button
              type="button"
              onClick={() => {
                setInputMode((prev) => (prev === 'fiat' ? 'asset' : 'fiat'));
                setReviewing(false);
              }}
              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
            >
              <ArrowRightLeft className="w-3 h-3" />
              <span>
                {inputMode === 'fiat'
                  ? `Enter in ${selectedAsset.symbol}`
                  : `Enter in ${currency}`}
              </span>
            </button>
          </div>

          <div className="relative flex items-center">
            <span className="absolute left-3.5 text-sm font-mono font-medium text-slate-500 dark:text-slate-400 select-none">
              {inputMode === 'fiat' ? currencySymbol : selectedAsset.symbol}
            </span>
            <input
              id="trade-amount-input"
              type="number"
              min="0"
              step="any"
              value={rawAmount}
              onChange={(e) => {
                setRawAmount(e.target.value);
                setReviewing(false);
                setError(null);
              }}
              placeholder="0.00"
              className={`w-full ${
                inputMode === 'fiat'
                  ? currencySymbol.length > 1
                    ? 'pl-10'
                    : 'pl-8'
                  : 'pl-14'
              } pr-4 py-2.5 text-lg font-mono font-semibold tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/30 focus:border-blue-600`}
            />
          </div>

          {/* Quick Amount Presets */}
          <div className="grid grid-cols-4 gap-1.5 mt-2">
            {side === 'buy'
              ? fiatPresets.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handlePresetBuy(amt)}
                    className="py-1.5 text-xs font-mono font-medium rounded-md border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    {currencySymbol}
                    {amt.toLocaleString('en-US')}
                  </button>
                ))
              : [0.25, 0.5, 0.75, 1].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    disabled={!selectedHolding}
                    onClick={() => handlePresetSell(pct)}
                    className="py-1.5 text-xs font-mono font-medium rounded-md border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {pct === 1 ? 'Max' : `${pct * 100}%`}
                  </button>
                ))}
          </div>

          <p className="mt-1.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {inputMode === 'fiat'
              ? `≈ ${formatQuantity(calculation.quantity, selectedAsset.symbol)}`
              : `≈ ${formatMoney(calculation.subtotalUsd, currency, fxRate)}`}
          </p>
        </div>

        {/* Payment & Settlement Selector */}
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
            <span className="font-medium">
              {side === 'buy' ? 'Pay With' : 'Settle Proceeds To'}
            </span>
            <button
              type="button"
              onClick={onOpenAddPayment}
              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Link method</span>
            </button>
          </div>

          <div className="space-y-1.5 max-h-[168px] overflow-y-auto pr-0.5">
            {paymentMethods.map((pm) => {
              const selected = pm.id === activePaymentMethod?.id;
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => {
                    setPaymentMethodId(pm.id);
                    setReviewing(false);
                    setError(null);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-blue-600 bg-blue-50/60 dark:bg-blue-950/30 text-slate-900 dark:text-slate-100'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {renderPaymentIcon(pm.type)}
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">
                        {pm.label}
                        {pm.last4 ? ` •••• ${pm.last4}` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {pm.type === 'cash'
                          ? `Available ${formatMoney(cashUsd, currency, fxRate)}`
                          : pm.settlementLabel}
                      </div>
                    </div>
                  </div>
                  {selected && (
                    <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Order Breakdown */}
        <div className="border-t border-slate-100 dark:border-slate-800 pt-3 mb-4 space-y-1.5 text-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>Execution Price</span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {formatCryptoPrice(selectedAsset.price, currency, fxRate)}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>Order Subtotal</span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {formatMoney(calculation.subtotalUsd, currency, fxRate)}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span>Spread & Payment Fee</span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {formatMoney(calculation.totalFeeUsd, currency, fxRate)}
            </span>
          </div>
          {calculation.estimatedRealizedPnl !== null && (
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
              <span>Est. Realized P&L</span>
              <span
                className={`font-mono font-medium tabular-nums ${
                  calculation.estimatedRealizedPnl >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatSignedMoney(calculation.estimatedRealizedPnl, currency, fxRate)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-sm font-semibold text-slate-900 dark:text-slate-50">
            <span>{side === 'buy' ? 'Total Charge' : 'Net Proceeds'}</span>
            <span className="font-mono tabular-nums">
              {formatMoney(calculation.totalUsd, currency, fxRate)}
            </span>
          </div>
        </div>

        {/* Inline Validation / Warnings */}
        {insufficientCash && (
          <div className="mb-3 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2">
            <span>
              Cash balance is below {formatMoney(calculation.totalUsd, currency, fxRate)}.
            </span>
            <button
              type="button"
              onClick={() => onOpenFunding('deposit')}
              className="font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Deposit Funds
            </button>
          </div>
        )}

        {insufficientHolding && (
          <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300">
            Insufficient {selectedAsset.symbol} balance for this sell order.
          </div>
        )}

        {error && (
          <div className="mb-3 p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}
      </div>

      {/* Primary CTA / 2-Step Review Confirmation */}
      {!reviewing ? (
        <button
          type="button"
          disabled={!canSubmit}
          onClick={() => setReviewing(true)}
          className={`w-full py-2.5 px-4 rounded-lg text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
            side === 'buy'
              ? 'bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500'
              : 'bg-rose-600 hover:bg-rose-700'
          }`}
        >
          {side === 'buy'
            ? `Review Buy · ${formatQuantity(calculation.quantity, selectedAsset.symbol)}`
            : `Review Sell · ${formatQuantity(calculation.quantity, selectedAsset.symbol)}`}
        </button>
      ) : (
        <div className="space-y-2">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Confirm {side === 'buy' ? 'payment of' : 'sale for'}{' '}
            <span className="font-mono font-semibold">
              {formatMoney(calculation.totalUsd, currency, fxRate)}
            </span>{' '}
            via{' '}
            <span className="font-medium">
              {activePaymentMethod?.label}
              {activePaymentMethod?.last4 ? ` •••• ${activePaymentMethod.last4}` : ''}
            </span>
            .
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setReviewing(false)}
              className="py-2.5 px-3 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Edit Order
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleExecuteOrder}
              className="py-2.5 px-3 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Processing...' : side === 'buy' ? 'Confirm & Pay' : 'Confirm Sale'}
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
