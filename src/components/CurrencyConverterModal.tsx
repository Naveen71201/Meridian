import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, X } from 'lucide-react';
import type { CryptoAsset, CurrencyCode, FxRates, OrderSide } from '../types/crypto';
import { CURRENCY_META, formatCryptoPrice, formatMoney, formatQuantity } from '../utils/format';

interface CurrencyConverterModalProps {
  open: boolean;
  assets: CryptoAsset[];
  initialAssetId: string;
  fxRates: FxRates;
  displayCurrency: CurrencyCode;
  onDisplayCurrencyChange: (code: CurrencyCode) => void;
  onClose: () => void;
  onTradeConverted: (assetId: string, side: OrderSide) => void;
}

const FIAT_CODES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'AUD', 'CAD', 'SGD'];

export const CurrencyConverterModal: React.FC<CurrencyConverterModalProps> = ({
  open,
  assets,
  initialAssetId,
  fxRates,
  displayCurrency,
  onDisplayCurrencyChange,
  onClose,
  onTradeConverted,
}) => {
  const [direction, setDirection] = useState<'crypto-to-fiat' | 'fiat-to-crypto'>('crypto-to-fiat');
  const [assetId, setAssetId] = useState<string>(initialAssetId);
  const [fiatCode, setFiatCode] = useState<CurrencyCode>(displayCurrency);
  const [amountInput, setAmountInput] = useState<string>('1');

  useEffect(() => {
    if (!open) return;
    setAssetId(initialAssetId);
    setFiatCode(displayCurrency);
  }, [open, initialAssetId, displayCurrency]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === assetId) ?? assets[0],
    [assets, assetId],
  );

  if (!open || !selectedAsset) return null;

  const fxRate = fxRates.rates[fiatCode] ?? 1;
  const numericAmount = Number(amountInput);
  const validAmt = Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount : 0;

  const unitFiatValue = selectedAsset.price * fxRate;
  const convertedOutput =
    direction === 'crypto-to-fiat'
      ? formatMoney(validAmt * selectedAsset.price, fiatCode, fxRate)
      : formatQuantity(validAmt / Math.max(unitFiatValue, 1e-8), selectedAsset.symbol);

  const handleSwapDirection = () => {
    setDirection((prev) => {
      const next = prev === 'crypto-to-fiat' ? 'fiat-to-crypto' : 'crypto-to-fiat';
      if (next === 'fiat-to-crypto') {
        setAmountInput(String(Math.max(10, Math.round(unitFiatValue))));
      } else {
        setAmountInput('1');
      }
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Crypto and fiat currency converter"
    >
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Currency Converter
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Live crypto spot rates paired with real-time FX conversion
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close converter"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3.5">
          {/* Input Row */}
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              <label htmlFor="conv-input" className="font-medium">
                {direction === 'crypto-to-fiat' ? 'Cryptocurrency Amount' : 'Fiat Amount'}
              </label>
              <span>
                {direction === 'crypto-to-fiat' ? selectedAsset.symbol : fiatCode}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="conv-input"
                type="number"
                min="0"
                step="any"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="flex-1 min-w-0 bg-transparent text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none"
              />
              {direction === 'crypto-to-fiat' ? (
                <select
                  aria-label="Select cryptocurrency"
                  value={selectedAsset.id}
                  onChange={(e) => setAssetId(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-mono font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.symbol}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  aria-label="Select fiat currency"
                  value={fiatCode}
                  onChange={(e) => setFiatCode(e.target.value as CurrencyCode)}
                  className="px-2.5 py-1.5 text-xs font-mono font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {FIAT_CODES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Swap Direction Button */}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleSwapDirection}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>Swap Currencies</span>
            </button>
          </div>

          {/* Converted Output Row */}
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              <span className="font-medium">Converted Value</span>
              <span>
                {direction === 'crypto-to-fiat'
                  ? CURRENCY_META[fiatCode].name
                  : selectedAsset.name}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 truncate">
                {convertedOutput}
              </span>
              {direction === 'crypto-to-fiat' ? (
                <select
                  aria-label="Select target fiat currency"
                  value={fiatCode}
                  onChange={(e) => setFiatCode(e.target.value as CurrencyCode)}
                  className="px-2.5 py-1.5 text-xs font-mono font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {FIAT_CODES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  aria-label="Select target cryptocurrency"
                  value={selectedAsset.id}
                  onChange={(e) => setAssetId(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-mono font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 cursor-pointer"
                >
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.symbol}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Reference Rate Readout */}
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 pt-1">
            <span>
              1 {selectedAsset.symbol} = {formatCryptoPrice(selectedAsset.price, fiatCode, fxRate)}
            </span>
            <span>
              1 USD = {fxRate} {fiatCode}
            </span>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => onDisplayCurrencyChange(fiatCode)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {displayCurrency === fiatCode
                ? `Dashboard in ${fiatCode}`
                : `Set Dashboard to ${fiatCode}`}
            </button>
            <button
              type="button"
              onClick={() => {
                onTradeConverted(selectedAsset.id, 'buy');
                onClose();
              }}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 cursor-pointer"
            >
              Trade {selectedAsset.symbol}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
