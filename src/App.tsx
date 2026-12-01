import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Bell,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Pause,
  Play,
  ReceiptText,
  RotateCcw,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import type {
  CryptoAsset,
  CurrencyCode,
  FxRates,
  OrderSide,
  PortfolioState,
  PriceAlert,
  Transaction,
  UserAccount,
} from './types/crypto';
import {
  formatCryptoPrice,
  formatMoney,
  formatPct,
  formatSignedMoney,
} from './utils/format';
import { CryptoBackdrop } from './components/CryptoBackdrop';
import { LiveTrendChart } from './components/LiveTrendChart';
import { TradePaymentPanel } from './components/TradePaymentPanel';
import { PortfolioModule } from './components/PortfolioModule';
import { MarketWatchlist } from './components/MarketWatchlist';
import { TransactionsView } from './components/TransactionsView';
import { AuthModal } from './components/AuthModal';
import { CurrencyConverterModal } from './components/CurrencyConverterModal';
import { signOutFirebase } from './lib/firebase';
import {
  AddPaymentModal,
  FundingModal,
  PriceAlertModal,
  ReceiptModal,
} from './components/Modals';

type NavTab = 'overview' | 'markets' | 'portfolio' | 'ledger';

const AVATAR_URL = '/src/assets/images/avatar_portfolio_owner_1796033288756.jpg';
const CURRENCY_CODES: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'AUD', 'CAD', 'SGD'];

const DEFAULT_FX: FxRates = {
  base: 'USD',
  rates: {
    USD: 1,
    EUR: 0.924,
    GBP: 0.789,
    INR: 84.42,
    JPY: 151.85,
    AUD: 1.534,
    CAD: 1.402,
    SGD: 1.341,
  },
  updatedAt: Date.now(),
};

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('meridian-theme') === 'dark';
  });

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [authModal, setAuthModal] = useState<{
    open: boolean;
    mode: 'login' | 'signup';
  }>({ open: false, mode: 'login' });

  const [fxRates, setFxRates] = useState<FxRates>(DEFAULT_FX);
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>('USD');
  const [converterOpen, setConverterOpen] = useState<boolean>(false);

  const [assets, setAssets] = useState<CryptoAsset[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioState | null>(null);
  const [selectedAssetId, setSelectedAssetId] = useState<string>('bitcoin');
  const [tradeSide, setTradeSide] = useState<OrderSide>('buy');

  const [streamPaused, setStreamPaused] = useState<boolean>(false);
  const [streamStatus, setStreamStatus] = useState<'connecting' | 'live' | 'paused'>('connecting');
  const [lastTickTime, setLastTickTime] = useState<number>(Date.now());
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [fundingModal, setFundingModal] = useState<{
    open: boolean;
    kind: 'deposit' | 'withdraw';
  }>({ open: false, kind: 'deposit' });
  const [addPaymentOpen, setAddPaymentOpen] = useState<boolean>(false);
  const [alertModal, setAlertModal] = useState<{
    open: boolean;
    assetId: string;
  }>({ open: false, assetId: 'bitcoin' });
  const [triggeredToasts, setTriggeredToasts] = useState<PriceAlert[]>([]);
  const [activeReceipt, setActiveReceipt] = useState<Transaction | null>(null);
  const [avatarError, setAvatarError] = useState<boolean>(false);

  const tradePanelRef = useRef<HTMLDivElement | null>(null);
  const notifiedAlertIdsRef = useRef<Set<string>>(new Set());
  const portfolioRef = useRef<PortfolioState | null>(null);
  const authTokenRef = useRef<string | null>(null);

  useEffect(() => {
    portfolioRef.current = portfolio;
  }, [portfolio]);

  useEffect(() => {
    authTokenRef.current = authToken;
  }, [authToken]);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('meridian-theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('meridian-theme', 'light');
    }
  }, [darkMode]);

  const fetchPortfolioWithToken = useCallback(async (token: string | null) => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch('/api/portfolio', { headers });
    if (!res.ok) throw new Error('Failed to load portfolio');
    const portJson = (await res.json()) as PortfolioState;
    for (const alert of portJson.priceAlerts ?? []) {
      if (alert.status === 'triggered' && !notifiedAlertIdsRef.current.has(alert.id)) {
        notifiedAlertIdsRef.current.add(alert.id);
        setTriggeredToasts((prev) => [alert, ...prev].slice(0, 3));
      }
    }
    setPortfolio(portJson);
  }, []);

  // Initial fetch of market + portfolio + FX rates
  useEffect(() => {
    let active = true;
    Promise.all([fetch('/api/market'), fetch('/api/portfolio'), fetch('/api/fx')])
      .then(async ([mktRes, portRes, fxRes]) => {
        if (!mktRes.ok || !portRes.ok) {
          throw new Error('Failed to load market or portfolio state.');
        }
        const mktJson = (await mktRes.json()) as { assets: CryptoAsset[]; timestamp: number };
        const portJson = (await portRes.json()) as PortfolioState;
        const fxJson = fxRes.ok ? ((await fxRes.json()) as FxRates) : DEFAULT_FX;
        if (!active) return;

        for (const alert of portJson.priceAlerts ?? []) {
          if (alert.status === 'triggered') {
            notifiedAlertIdsRef.current.add(alert.id);
          }
        }
        setAssets(mktJson.assets);
        setLastTickTime(mktJson.timestamp);
        setPortfolio(portJson);
        setFxRates(fxJson);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to connect to server.');
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  // Real-time SSE live price stream
  useEffect(() => {
    if (streamPaused) {
      setStreamStatus('paused');
      return;
    }

    setStreamStatus('connecting');
    const es = new EventSource('/api/stream');

    es.onopen = () => {
      setStreamStatus('live');
    };

    es.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as {
          assets: CryptoAsset[];
          timestamp: number;
        };
        if (Array.isArray(payload.assets) && payload.assets.length > 0) {
          setAssets(payload.assets);
          setLastTickTime(payload.timestamp || Date.now());
          setStreamStatus('live');

          // Check if any active alert in current portfolio crossed a threshold
          const currentAlerts = portfolioRef.current?.priceAlerts ?? [];
          if (currentAlerts.length > 0) {
            const byId = new Map(payload.assets.map((a) => [a.id, a]));
            const crossed = currentAlerts.some((alert) => {
              if (alert.status !== 'active') return false;
              const live = byId.get(alert.assetId);
              if (!live) return false;
              return (
                (alert.condition === 'above' && live.price >= alert.targetPrice) ||
                (alert.condition === 'below' && live.price <= alert.targetPrice)
              );
            });
            if (crossed) {
              void fetchPortfolioWithToken(authTokenRef.current);
            }
          }
        }
      } catch {
        // Ignore malformed frame
      }
    };

    es.onerror = () => {
      setStreamStatus('connecting');
    };

    return () => {
      es.close();
    };
  }, [streamPaused, fetchPortfolioWithToken]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedAssetId) ?? assets[0],
    [assets, selectedAssetId],
  );

  const fxRate = fxRates.rates[displayCurrency] ?? 1;

  const portfolioMetrics = useMemo(() => {
    const cashUsd = portfolio?.cashUsd ?? 0;
    const holdings = portfolio?.holdings ?? [];
    const assetMap = new Map(assets.map((a) => [a.id, a]));

    let cryptoMarketValue = 0;
    let totalCostBasis = 0;
    let cryptoValue24hAgo = 0;

    for (const h of holdings) {
      const asset = assetMap.get(h.assetId);
      const livePrice = asset?.price ?? h.avgCostUsd;
      const change24h = asset?.change24h ?? 0;
      const val = h.quantity * livePrice;
      const cost = h.quantity * h.avgCostUsd;
      const prev24hPrice = livePrice / (1 + change24h / 100);

      cryptoMarketValue += val;
      totalCostBasis += cost;
      cryptoValue24hAgo += h.quantity * prev24hPrice;
    }

    const totalValue = cashUsd + cryptoMarketValue;
    const prevTotal24h = cashUsd + cryptoValue24hAgo;
    const change24hUsd = totalValue - prevTotal24h;
    const change24hPct = prevTotal24h > 0 ? (change24hUsd / prevTotal24h) * 100 : 0;

    const unrealizedPnlUsd = cryptoMarketValue - totalCostBasis;
    const unrealizedPnlPct =
      totalCostBasis > 0 ? (unrealizedPnlUsd / totalCostBasis) * 100 : 0;

    return {
      cashUsd,
      cryptoMarketValue,
      totalValue,
      change24hUsd,
      change24hPct,
      unrealizedPnlUsd,
      unrealizedPnlPct,
      realizedPnlUsd: portfolio?.realizedPnlUsd ?? 0,
    };
  }, [assets, portfolio]);

  const handleQuickTrade = useCallback(
    (assetId: string, side: OrderSide) => {
      setSelectedAssetId(assetId);
      setTradeSide(side);
      if (activeTab === 'ledger') {
        setActiveTab('overview');
      }
      requestAnimationFrame(() => {
        tradePanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    },
    [activeTab],
  );

  const handleOrderSuccess = useCallback((receipt: Transaction, nextState: PortfolioState) => {
    setPortfolio(nextState);
    setActiveReceipt(receipt);
  }, []);

  const handleResetDemo = async () => {
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/portfolio/reset', { method: 'POST', headers });
      if (res.ok) {
        const next = (await res.json()) as PortfolioState;
        setPortfolio(next);
      }
    } catch {
      // Ignore network error
    }
  };

  const handleLogout = async () => {
    const token = authToken;
    setAuthToken(null);
    setCurrentUser(null);
    setAvatarError(false);
    notifiedAlertIdsRef.current.clear();
    setTriggeredToasts([]);
    void signOutFirebase();
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    await fetchPortfolioWithToken(null).catch(() => {});
  };

  const navItems: Array<{ id: NavTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'markets', label: 'Live Markets', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'portfolio', label: 'Portfolio', icon: <Wallet className="w-4 h-4" /> },
    { id: 'ledger', label: 'Order Ledger', icon: <ReceiptText className="w-4 h-4" /> },
  ];

  const pageTitle = navItems.find((n) => n.id === activeTab)?.label ?? 'Overview';

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="w-full max-w-5xl space-y-4">
          <div className="h-12 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 h-96 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
            <div className="lg:col-span-4 h-96 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !selectedAsset || !portfolio) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center">
          <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Market Connection Unavailable
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 mb-4">
            {loadError || 'Unable to initialize live crypto feed.'}
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Full-Screen Selected Crypto Logo High-Graphics Backdrop */}
      <CryptoBackdrop asset={selectedAsset} />

      {/* Desktop Left Sidebar */}
      <aside className="relative z-10 hidden lg:flex lg:flex-col lg:w-60 lg:shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md">
        <div className="h-16 px-5 flex items-center border-b border-slate-200 dark:border-slate-800">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
            Meridian
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                  active
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-50'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setConverterOpen(true)}
            className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 hover:text-slate-900 dark:hover:text-slate-200"
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>Converter</span>
          </button>
        </nav>

        {/* Quick Portfolio & Account Section in Sidebar */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Total Balance ({displayCurrency})
            </div>
            <div className="text-base font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50 mt-0.5">
              {formatMoney(portfolioMetrics.totalValue, displayCurrency, fxRate)}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
              Cash {formatMoney(portfolioMetrics.cashUsd, displayCurrency, fxRate)}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
            {currentUser ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {!avatarError ? (
                      <img
                        src={currentUser.avatarUrl || AVATAR_URL}
                        alt="Account profile portrait"
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarError(true)}
                        className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                        {currentUser.fullName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {currentUser.fullName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {currentUser.email}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    title="Reset portfolio"
                    aria-label="Reset portfolio"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {!avatarError ? (
                      <img
                        src={AVATAR_URL}
                        alt="Workspace profile portrait"
                        referrerPolicy="no-referrer"
                        onError={() => setAvatarError(true)}
                        className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                        GW
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        Guest Workspace
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Sign in to sync account
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    title="Reset demo portfolio"
                    aria-label="Reset demo portfolio"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAuthModal({ open: true, mode: 'login' })}
                    className="py-1.5 px-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthModal({ open: true, mode: 'signup' })}
                    className="py-1.5 px-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors cursor-pointer"
                  >
                    Sign Up
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-lg font-bold tracking-tight">Meridian</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-50'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setConverterOpen(true);
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
              >
                <ArrowLeftRight className="w-4 h-4" />
                <span>Converter</span>
              </button>
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              {currentUser ? (
                <button
                  type="button"
                  onClick={() => {
                    void handleLogout();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  Sign Out ({currentUser.fullName})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setAuthModal({ open: true, mode: 'login' });
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white cursor-pointer"
                >
                  Log In / Sign Up
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 px-4 sm:px-6 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="font-display font-semibold text-slate-500 dark:text-slate-400 lg:hidden">
                Meridian
              </span>
              <span className="text-slate-300 dark:text-slate-700 lg:hidden">/</span>
              <h1 className="font-display font-semibold text-slate-900 dark:text-slate-50 truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Global Display Currency Selector */}
            <label htmlFor="display-currency-select" className="sr-only">
              Display currency
            </label>
            <select
              id="display-currency-select"
              value={displayCurrency}
              onChange={(e) => setDisplayCurrency(e.target.value as CurrencyCode)}
              className="px-2.5 py-1.5 text-xs font-mono font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600/30"
            >
              {CURRENCY_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setConverterOpen(true)}
              title="Open Crypto & Fiat Currency Converter"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Convert</span>
            </button>

            {/* Live SSE Stream Control */}
            <button
              type="button"
              onClick={() => setStreamPaused((p) => !p)}
              aria-label={streamPaused ? 'Resume live market stream' : 'Pause live market stream'}
              className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Activity
                className={`w-3.5 h-3.5 ${
                  streamStatus === 'live'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-400'
                }`}
              />
              <span>
                {streamStatus === 'live'
                  ? `Live · ${new Date(lastTickTime).toLocaleTimeString('en-US', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}`
                  : streamStatus === 'paused'
                    ? 'Stream paused'
                    : 'Connecting...'}
              </span>
              {streamPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {!currentUser && (
              <button
                type="button"
                onClick={() => setAuthModal({ open: true, mode: 'login' })}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Log In</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setFundingModal({ open: true, kind: 'deposit' })}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              Deposit USD
            </button>
          </div>
        </header>

        {/* Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-5">
          {/* Top 4-Column Real-Time Portfolio KPI Strip */}
          <section
            aria-label="Real-time portfolio summary"
            className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800"
          >
            <div className="p-4 sm:px-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Total Portfolio Value
              </div>
              <div className="text-xl font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50 mt-1">
                {formatMoney(portfolioMetrics.totalValue, displayCurrency, fxRate)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                Crypto {formatMoney(portfolioMetrics.cryptoMarketValue, displayCurrency, fxRate)}
              </div>
            </div>

            <div className="p-4 sm:px-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">24h Portfolio Change</div>
              <div
                className={`text-xl font-mono font-semibold tabular-nums mt-1 flex items-center gap-1 ${
                  portfolioMetrics.change24hUsd >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {portfolioMetrics.change24hUsd >= 0 ? (
                  <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ArrowDownRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {formatSignedMoney(portfolioMetrics.change24hUsd, displayCurrency, fxRate)}
                </span>
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                {formatPct(portfolioMetrics.change24hPct)} over 24h
              </div>
            </div>

            <div className="p-4 sm:px-5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Unrealized P&L</div>
              <div
                className={`text-xl font-mono font-semibold tabular-nums mt-1 ${
                  portfolioMetrics.unrealizedPnlUsd >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatSignedMoney(portfolioMetrics.unrealizedPnlUsd, displayCurrency, fxRate)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-1">
                {formatPct(portfolioMetrics.unrealizedPnlPct)} vs entry · Realized{' '}
                {formatSignedMoney(portfolioMetrics.realizedPnlUsd, displayCurrency, fxRate)}
              </div>
            </div>

            <div className="p-4 sm:px-5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Available Cash
                </div>
                <div className="text-xl font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-50 mt-1">
                  {formatMoney(portfolioMetrics.cashUsd, displayCurrency, fxRate)}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                  {portfolio.paymentMethods.length} linked funding sources
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFundingModal({ open: true, kind: 'deposit' })}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Transfer
              </button>
            </div>
          </section>

          {/* Primary Workspace Views */}
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <div className="lg:col-span-8">
                  <LiveTrendChart
                    assets={assets}
                    selectedAsset={selectedAsset}
                    onSelectAsset={setSelectedAssetId}
                    holdings={portfolio.holdings}
                    cashUsd={portfolio.cashUsd}
                    totalPortfolioValue={portfolioMetrics.totalValue}
                    currency={displayCurrency}
                    fxRate={fxRate}
                  />
                </div>
                <div ref={tradePanelRef} className="lg:col-span-4">
                  <TradePaymentPanel
                    assets={assets}
                    selectedAsset={selectedAsset}
                    onSelectAsset={setSelectedAssetId}
                    side={tradeSide}
                    onSideChange={setTradeSide}
                    cashUsd={portfolio.cashUsd}
                    holdings={portfolio.holdings}
                    paymentMethods={portfolio.paymentMethods}
                    currency={displayCurrency}
                    fxRate={fxRate}
                    authToken={authToken}
                    onOrderSuccess={handleOrderSuccess}
                    onOpenAddPayment={() => setAddPaymentOpen(true)}
                    onOpenFunding={(kind) => setFundingModal({ open: true, kind })}
                  />
                </div>
              </div>

              <PortfolioModule
                assets={assets}
                holdings={portfolio.holdings}
                cashUsd={portfolio.cashUsd}
                totalPortfolioValue={portfolioMetrics.totalValue}
                currency={displayCurrency}
                fxRate={fxRate}
                onQuickTrade={handleQuickTrade}
                onOpenFunding={(kind) => setFundingModal({ open: true, kind })}
              />

              <MarketWatchlist
                assets={assets}
                holdings={portfolio.holdings}
                alerts={portfolio.priceAlerts}
                selectedAssetId={selectedAsset.id}
                currency={displayCurrency}
                fxRate={fxRate}
                onSelectAsset={setSelectedAssetId}
                onQuickTrade={handleQuickTrade}
                onSetAlert={(assetId) => setAlertModal({ open: true, assetId })}
              />
            </>
          )}

          {activeTab === 'markets' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8 space-y-5">
                <LiveTrendChart
                  assets={assets}
                  selectedAsset={selectedAsset}
                  onSelectAsset={setSelectedAssetId}
                  holdings={portfolio.holdings}
                  cashUsd={portfolio.cashUsd}
                  totalPortfolioValue={portfolioMetrics.totalValue}
                  currency={displayCurrency}
                  fxRate={fxRate}
                />
                <MarketWatchlist
                  assets={assets}
                  holdings={portfolio.holdings}
                  alerts={portfolio.priceAlerts}
                  selectedAssetId={selectedAsset.id}
                  currency={displayCurrency}
                  fxRate={fxRate}
                  onSelectAsset={setSelectedAssetId}
                  onQuickTrade={handleQuickTrade}
                  onSetAlert={(assetId) => setAlertModal({ open: true, assetId })}
                />
              </div>
              <div ref={tradePanelRef} className="lg:col-span-4 lg:sticky lg:top-20">
                <TradePaymentPanel
                  assets={assets}
                  selectedAsset={selectedAsset}
                  onSelectAsset={setSelectedAssetId}
                  side={tradeSide}
                  onSideChange={setTradeSide}
                  cashUsd={portfolio.cashUsd}
                  holdings={portfolio.holdings}
                  paymentMethods={portfolio.paymentMethods}
                  currency={displayCurrency}
                  fxRate={fxRate}
                  authToken={authToken}
                  onOrderSuccess={handleOrderSuccess}
                  onOpenAddPayment={() => setAddPaymentOpen(true)}
                  onOpenFunding={(kind) => setFundingModal({ open: true, kind })}
                />
              </div>
            </div>
          )}

          {activeTab === 'portfolio' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8 space-y-5">
                <PortfolioModule
                  assets={assets}
                  holdings={portfolio.holdings}
                  cashUsd={portfolio.cashUsd}
                  totalPortfolioValue={portfolioMetrics.totalValue}
                  currency={displayCurrency}
                  fxRate={fxRate}
                  onQuickTrade={handleQuickTrade}
                  onOpenFunding={(kind) => setFundingModal({ open: true, kind })}
                />
                <TransactionsView
                  transactions={portfolio.transactions}
                  currency={displayCurrency}
                  fxRate={fxRate}
                  onSelectReceipt={setActiveReceipt}
                />
              </div>
              <div ref={tradePanelRef} className="lg:col-span-4 lg:sticky lg:top-20">
                <TradePaymentPanel
                  assets={assets}
                  selectedAsset={selectedAsset}
                  onSelectAsset={setSelectedAssetId}
                  side={tradeSide}
                  onSideChange={setTradeSide}
                  cashUsd={portfolio.cashUsd}
                  holdings={portfolio.holdings}
                  paymentMethods={portfolio.paymentMethods}
                  currency={displayCurrency}
                  fxRate={fxRate}
                  authToken={authToken}
                  onOrderSuccess={handleOrderSuccess}
                  onOpenAddPayment={() => setAddPaymentOpen(true)}
                  onOpenFunding={(kind) => setFundingModal({ open: true, kind })}
                />
              </div>
            </div>
          )}

          {activeTab === 'ledger' && (
            <TransactionsView
              transactions={portfolio.transactions}
              currency={displayCurrency}
              fxRate={fxRate}
              onSelectReceipt={setActiveReceipt}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <FundingModal
        open={fundingModal.open}
        initialKind={fundingModal.kind}
        cashUsd={portfolio.cashUsd}
        paymentMethods={portfolio.paymentMethods}
        authToken={authToken}
        onClose={() => setFundingModal((prev) => ({ ...prev, open: false }))}
        onSuccess={handleOrderSuccess}
      />

      <AddPaymentModal
        open={addPaymentOpen}
        authToken={authToken}
        onClose={() => setAddPaymentOpen(false)}
        onSuccess={(nextState) => setPortfolio(nextState)}
      />

      <ReceiptModal
        receipt={activeReceipt}
        onClose={() => setActiveReceipt(null)}
      />

      <PriceAlertModal
        open={alertModal.open}
        assets={assets}
        initialAssetId={alertModal.assetId}
        alerts={portfolio.priceAlerts}
        authToken={authToken}
        onClose={() => setAlertModal((prev) => ({ ...prev, open: false }))}
        onPortfolioUpdate={(nextState) => {
          for (const a of nextState.priceAlerts ?? []) {
            if (a.status === 'active') {
              notifiedAlertIdsRef.current.delete(a.id);
            }
          }
          setPortfolio(nextState);
        }}
      />

      <CurrencyConverterModal
        open={converterOpen}
        assets={assets}
        initialAssetId={selectedAsset.id}
        fxRates={fxRates}
        displayCurrency={displayCurrency}
        onDisplayCurrencyChange={setDisplayCurrency}
        onClose={() => setConverterOpen(false)}
        onTradeConverted={handleQuickTrade}
      />

      <AuthModal
        open={authModal.open}
        initialMode={authModal.mode}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
        onAuthenticated={({ token, user, portfolio: userPortfolio }) => {
          notifiedAlertIdsRef.current.clear();
          for (const a of userPortfolio.priceAlerts ?? []) {
            if (a.status === 'triggered') {
              notifiedAlertIdsRef.current.add(a.id);
            }
          }
          setAuthToken(token);
          setCurrentUser(user);
          setAvatarError(false);
          setPortfolio(userPortfolio);
        }}
      />

      {/* Triggered Price Alert Notifications */}
      {triggeredToasts.length > 0 && (
        <div
          className="fixed bottom-4 right-4 z-50 space-y-2 w-full max-w-sm px-4 sm:px-0"
          aria-live="polite"
        >
          {triggeredToasts.map((alert) => (
            <div
              key={`${alert.id}-${alert.triggeredAt ?? ''}`}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-4 shadow-lg flex items-start justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <Bell
                  className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Price Alert Triggered · {alert.symbol}
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 mt-0.5">
                    {alert.condition === 'above' ? 'Crossed above' : 'Dropped below'}{' '}
                    {formatCryptoPrice(alert.targetPrice, displayCurrency, fxRate)}
                    {alert.triggeredPrice
                      ? ` (Spot ${formatCryptoPrice(alert.triggeredPrice, displayCurrency, fxRate)})`
                      : ''}
                  </div>
                  <div className="flex items-center gap-3 mt-2">
                    <button
                      type="button"
                      onClick={() => {
                        handleQuickTrade(alert.assetId, alert.condition === 'above' ? 'sell' : 'buy');
                        setTriggeredToasts((prev) => prev.filter((t) => t.id !== alert.id));
                      }}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Trade {alert.symbol}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAlertModal({ open: true, assetId: alert.assetId });
                        setTriggeredToasts((prev) => prev.filter((t) => t.id !== alert.id));
                      }}
                      className="text-xs text-slate-500 dark:text-slate-400 hover:underline cursor-pointer"
                    >
                      Manage
                    </button>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  setTriggeredToasts((prev) => prev.filter((t) => t.id !== alert.id))
                }
                aria-label="Dismiss price alert notification"
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
