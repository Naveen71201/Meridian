import crypto from 'crypto';
import express from 'express';
import {
  getApp as getAdminApp,
  getApps as getAdminApps,
  initializeApp as initializeAdminApp,
} from 'firebase-admin/app';
import { getAuth as getAdminAuth, type Auth as AdminAuth } from 'firebase-admin/auth';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  AddPaymentMethodRequest,
  CreateAlertRequest,
  CryptoAsset,
  CurrencyCode,
  FundingRequest,
  FxRates,
  HistoryPoint,
  OrderRequest,
  PaymentMethod,
  PortfolioState,
  PriceAlert,
  TimeRange,
  Transaction,
  UserAccount,
} from './src/types/crypto.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(__dirname, '.data');
const LEDGER_PATH = path.resolve(DATA_DIR, 'ledger.json');
const USERS_PATH = path.resolve(DATA_DIR, 'users.json');
const USER_LEDGERS_PATH = path.resolve(DATA_DIR, 'user-ledgers.json');
const FIREBASE_CONFIG_PATH = path.resolve(__dirname, 'firebase-applet-config.json');
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function createFirebaseAdminAuth(): AdminAuth | null {
  try {
    if (!fs.existsSync(FIREBASE_CONFIG_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf-8')) as {
      projectId?: string;
    };
    const projectId = typeof raw?.projectId === 'string' ? raw.projectId.trim() : '';
    if (!projectId || projectId === 'remixed-project-id') return null;
    const adminApp = getAdminApps().length
      ? getAdminApp()
      : initializeAdminApp({ projectId });
    return getAdminAuth(adminApp);
  } catch {
    return null;
  }
}

const firebaseAdminAuth = createFirebaseAdminAuth();

interface SeedCoin {
  id: string;
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  volume24h: number;
  marketCap: number;
  color: string;
}

const SEED_COINS: SeedCoin[] = [
  {
    id: 'bitcoin',
    symbol: 'BTC',
    name: 'Bitcoin',
    price: 94280.5,
    change24h: 2.64,
    volume24h: 41850000000,
    marketCap: 1865000000000,
    color: '#F7931A',
  },
  {
    id: 'ethereum',
    symbol: 'ETH',
    name: 'Ethereum',
    price: 3412.8,
    change24h: 3.42,
    volume24h: 22400000000,
    marketCap: 411200000000,
    color: '#627EEA',
  },
  {
    id: 'solana',
    symbol: 'SOL',
    name: 'Solana',
    price: 196.45,
    change24h: 4.85,
    volume24h: 6120000000,
    marketCap: 93800000000,
    color: '#14F195',
  },
  {
    id: 'binancecoin',
    symbol: 'BNB',
    name: 'BNB',
    price: 642.1,
    change24h: 1.18,
    volume24h: 1950000000,
    marketCap: 92400000000,
    color: '#F3BA2F',
  },
  {
    id: 'ripple',
    symbol: 'XRP',
    name: 'XRP',
    price: 2.38,
    change24h: -1.42,
    volume24h: 4820000000,
    marketCap: 136500000000,
    color: '#23292F',
  },
  {
    id: 'cardano',
    symbol: 'ADA',
    name: 'Cardano',
    price: 0.942,
    change24h: -0.84,
    volume24h: 1180000000,
    marketCap: 33200000000,
    color: '#0033AD',
  },
  {
    id: 'avalanche-2',
    symbol: 'AVAX',
    name: 'Avalanche',
    price: 38.74,
    change24h: 5.12,
    volume24h: 840000000,
    marketCap: 15900000000,
    color: '#E84142',
  },
  {
    id: 'chainlink',
    symbol: 'LINK',
    name: 'Chainlink',
    price: 21.85,
    change24h: 3.19,
    volume24h: 920000000,
    marketCap: 13900000000,
    color: '#375BD2',
  },
  {
    id: 'polkadot',
    symbol: 'DOT',
    name: 'Polkadot',
    price: 7.64,
    change24h: -2.15,
    volume24h: 385000000,
    marketCap: 11200000000,
    color: '#E6007A',
  },
  {
    id: 'dogecoin',
    symbol: 'DOGE',
    name: 'Dogecoin',
    price: 0.348,
    change24h: 1.92,
    volume24h: 2650000000,
    marketCap: 51400000000,
    color: '#C2A633',
  },
];

function generateSparkline(currentPrice: number, change24h: number, points = 36): number[] {
  const startPrice = currentPrice / (1 + change24h / 100);
  const series: number[] = [];
  let seed = Math.round(currentPrice * 100) % 997;

  const pseudoRandom = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < points; i++) {
    const progress = i / (points - 1);
    const trend = startPrice + (currentPrice - startPrice) * progress;
    const wave =
      Math.sin(progress * Math.PI * 3.2) * currentPrice * 0.0065 +
      (pseudoRandom() - 0.5) * currentPrice * 0.008;
    const value = i === points - 1 ? currentPrice : Math.max(0.0001, trend + wave);
    series.push(Number(value.toFixed(currentPrice < 5 ? 4 : 2)));
  }
  return series;
}

let marketAssets: CryptoAsset[] = SEED_COINS.map((coin) => {
  const sparkline = generateSparkline(coin.price, coin.change24h);
  const high24h = Math.max(...sparkline, coin.price * 1.012);
  const low24h = Math.min(...sparkline, coin.price * 0.988);
  return {
    id: coin.id,
    symbol: coin.symbol,
    name: coin.name,
    price: coin.price,
    prevPrice: coin.price,
    change24h: coin.change24h,
    high24h,
    low24h,
    volume24h: coin.volume24h,
    marketCap: coin.marketCap,
    sparkline,
    color: coin.color,
    lastUpdated: Date.now(),
  };
});

// Track anchor prices from external CoinGecko feed so micro-ticks stay realistic
const spotAnchors = new Map<string, number>(marketAssets.map((a) => [a.id, a.price]));
const historyCache = new Map<string, { expiresAt: number; data: HistoryPoint[] }>();
let lastCoinGeckoFetch = 0;
let liveSource: 'coingecko' | 'simulated' = 'simulated';

async function syncFromCoinGecko(): Promise<void> {
  const now = Date.now();
  if (now - lastCoinGeckoFetch < 25000) return;
  lastCoinGeckoFetch = now;

  try {
    const ids = SEED_COINS.map((c) => c.id).join(',');
    const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids)}&order=market_cap_desc&sparkline=true&price_change_percentage=24h`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timeout);

    if (!res.ok) return;
    const payload = (await res.json()) as Array<{
      id: string;
      current_price: number;
      price_change_percentage_24h: number | null;
      high_24h: number | null;
      low_24h: number | null;
      total_volume: number | null;
      market_cap: number | null;
      sparkline_in_7d?: { price: number[] };
    }>;

    if (!Array.isArray(payload) || payload.length === 0) return;

    const byId = new Map(payload.map((item) => [item.id, item]));
    marketAssets = marketAssets.map((asset) => {
      const live = byId.get(asset.id);
      if (!live || typeof live.current_price !== 'number') return asset;

      spotAnchors.set(asset.id, live.current_price);
      const rawSpark = live.sparkline_in_7d?.price;
      const sparkline =
        Array.isArray(rawSpark) && rawSpark.length >= 24
          ? rawSpark.slice(-36)
          : generateSparkline(live.current_price, live.price_change_percentage_24h ?? asset.change24h);

      return {
        ...asset,
        prevPrice: asset.price,
        price: live.current_price,
        change24h:
          typeof live.price_change_percentage_24h === 'number'
            ? Number(live.price_change_percentage_24h.toFixed(2))
            : asset.change24h,
        high24h: live.high_24h ?? asset.high24h,
        low24h: live.low_24h ?? asset.low24h,
        volume24h: live.total_volume ?? asset.volume24h,
        marketCap: live.market_cap ?? asset.marketCap,
        sparkline,
        lastUpdated: Date.now(),
      };
    });
    liveSource = 'coingecko';
  } catch {
    // Keep existing anchor feed if network/rate-limit occurs
  }
}

function buildFallbackHistory(asset: CryptoAsset, range: TimeRange): HistoryPoint[] {
  const now = Date.now();
  const config: Record<TimeRange, { points: number; stepMs: number; volatility: number; driftPct: number }> = {
    '1H': { points: 60, stepMs: 60 * 1000, volatility: 0.0018, driftPct: asset.change24h * 0.08 },
    '24H': { points: 72, stepMs: 20 * 60 * 1000, volatility: 0.0055, driftPct: asset.change24h },
    '7D': { points: 84, stepMs: 2 * 60 * 60 * 1000, volatility: 0.012, driftPct: asset.change24h * 2.1 },
    '1M': { points: 90, stepMs: 8 * 60 * 60 * 1000, volatility: 0.022, driftPct: asset.change24h * 3.8 },
    '1Y': { points: 104, stepMs: 3.5 * 24 * 60 * 60 * 1000, volatility: 0.045, driftPct: 42.5 },
  };

  const { points, stepMs, volatility, driftPct } = config[range];
  const endPrice = asset.price;
  const startPrice = Math.max(0.0001, endPrice / (1 + driftPct / 100));
  const result: HistoryPoint[] = [];

  let seed = Math.round(asset.price * 131 + points * 17);
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  let walk = 0;
  for (let i = 0; i < points; i++) {
    const t = i / (points - 1);
    const timestamp = now - (points - 1 - i) * stepMs;
    const base = startPrice + (endPrice - startPrice) * t;
    walk = walk * 0.85 + (rand() - 0.5) * volatility;
    const harmonic = Math.sin(t * Math.PI * 4.5) * volatility * 0.65;
    const factor = 1 + (walk + harmonic) * (1 - Math.pow(t, 3));
    const price = i === points - 1 ? endPrice : Math.max(0.0001, base * factor);
    const volume = asset.volume24h * (0.015 + rand() * 0.03);
    result.push({
      timestamp,
      price: Number(price.toFixed(endPrice < 5 ? 4 : 2)),
      volume: Math.round(volume),
    });
  }

  return result;
}

async function getAssetHistory(assetId: string, range: TimeRange): Promise<HistoryPoint[]> {
  const asset = marketAssets.find((a) => a.id === assetId);
  if (!asset) return [];

  const cacheKey = `${assetId}:${range}`;
  const cached = historyCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    // Keep final point synced to latest live price
    const updated = [...cached.data];
    if (updated.length > 0) {
      updated[updated.length - 1] = {
        ...updated[updated.length - 1],
        price: asset.price,
        timestamp: Date.now(),
      };
    }
    return updated;
  }

  const daysMap: Record<TimeRange, string> = {
    '1H': '1',
    '24H': '1',
    '7D': '7',
    '1M': '30',
    '1Y': '365',
  };

  try {
    const url = `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(assetId)}/market_chart?vs_currency=usd&days=${daysMap[range]}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timeout);

    if (res.ok) {
      const json = (await res.json()) as {
        prices?: Array<[number, number]>;
        total_volumes?: Array<[number, number]>;
      };
      if (Array.isArray(json.prices) && json.prices.length > 10) {
        let pairs = json.prices;
        let vols = json.total_volumes ?? [];
        if (range === '1H') {
          const cutoff = Date.now() - 60 * 60 * 1000;
          const recentIndices = pairs
            .map((p, idx) => ({ p, idx }))
            .filter((item) => item.p[0] >= cutoff);
          if (recentIndices.length >= 6) {
            pairs = recentIndices.map((item) => item.p);
            vols = recentIndices.map((item) => vols[item.idx] ?? [item.p[0], 0]);
          } else {
            pairs = pairs.slice(-18);
            vols = vols.slice(-18);
          }
        } else if (pairs.length > 96) {
          const step = Math.ceil(pairs.length / 96);
          pairs = pairs.filter((_, idx) => idx % step === 0 || idx === pairs.length - 1);
          vols = vols.filter((_, idx) => idx % step === 0 || idx === vols.length - 1);
        }

        const data: HistoryPoint[] = pairs.map((p, idx) => ({
          timestamp: p[0],
          price: Number(p[1].toFixed(p[1] < 5 ? 4 : 2)),
          volume: Math.round(vols[idx]?.[1] ?? 0),
        }));

        historyCache.set(cacheKey, { expiresAt: Date.now() + 60000, data });
        return data;
      }
    }
  } catch {
    // Fall back to deterministic continuous history anchored to live price
  }

  const fallback = buildFallbackHistory(asset, range);
  historyCache.set(cacheKey, { expiresAt: Date.now() + 30000, data: fallback });
  return fallback;
}

function createInitialPortfolio(): PortfolioState {
  const now = Date.now();
  const paymentMethods: PaymentMethod[] = [
    {
      id: 'pm-cash',
      type: 'cash',
      label: 'Meridian USD Cash',
      feeRate: 0,
      settlementLabel: 'Instant · 0% payment fee',
    },
    {
      id: 'pm-bank-1',
      type: 'bank',
      label: 'Chase Checking',
      last4: '4821',
      feeRate: 0,
      settlementLabel: 'ACH Bank Transfer · 0% fee',
    },
    {
      id: 'pm-card-1',
      type: 'card',
      label: 'Visa Debit',
      last4: '9042',
      feeRate: 0.0149,
      settlementLabel: 'Instant Card · 1.49% fee',
    },
    {
      id: 'pm-apple',
      type: 'apple_pay',
      label: 'Apple Pay',
      feeRate: 0.0149,
      settlementLabel: 'Instant Wallet · 1.49% fee',
    },
  ];

  const transactions: Transaction[] = [
    {
      id: 'ORD-719402',
      timestamp: now - 1000 * 60 * 60 * 24 * 12,
      kind: 'deposit',
      subtotalUsd: 40000,
      feeUsd: 0,
      totalUsd: 40000,
      paymentMethodId: 'pm-bank-1',
      paymentMethodLabel: 'Chase Checking •••• 4821',
      status: 'completed',
    },
    {
      id: 'ORD-719518',
      timestamp: now - 1000 * 60 * 60 * 24 * 9,
      kind: 'buy',
      assetId: 'bitcoin',
      symbol: 'BTC',
      assetName: 'Bitcoin',
      quantity: 0.245,
      executionPrice: 88450,
      subtotalUsd: 21670.25,
      feeUsd: 54.18,
      totalUsd: 21724.43,
      paymentMethodId: 'pm-cash',
      paymentMethodLabel: 'Meridian USD Cash',
      status: 'completed',
    },
    {
      id: 'ORD-719684',
      timestamp: now - 1000 * 60 * 60 * 24 * 5,
      kind: 'buy',
      assetId: 'ethereum',
      symbol: 'ETH',
      assetName: 'Ethereum',
      quantity: 3.85,
      executionPrice: 3120,
      subtotalUsd: 12012,
      feeUsd: 30.03,
      totalUsd: 12042.03,
      paymentMethodId: 'pm-cash',
      paymentMethodLabel: 'Meridian USD Cash',
      status: 'completed',
    },
    {
      id: 'ORD-719812',
      timestamp: now - 1000 * 60 * 60 * 42,
      kind: 'buy',
      assetId: 'solana',
      symbol: 'SOL',
      assetName: 'Solana',
      quantity: 28.5,
      executionPrice: 174.2,
      subtotalUsd: 4964.7,
      feeUsd: 12.41,
      totalUsd: 4977.11,
      paymentMethodId: 'pm-bank-1',
      paymentMethodLabel: 'Chase Checking •••• 4821',
      status: 'completed',
    },
    {
      id: 'ORD-719935',
      timestamp: now - 1000 * 60 * 60 * 14,
      kind: 'buy',
      assetId: 'chainlink',
      symbol: 'LINK',
      assetName: 'Chainlink',
      quantity: 145,
      executionPrice: 18.4,
      subtotalUsd: 2668,
      feeUsd: 6.67,
      totalUsd: 2674.67,
      paymentMethodId: 'pm-cash',
      paymentMethodLabel: 'Meridian USD Cash',
      status: 'completed',
    },
  ];

  return {
    cashUsd: 13558.87,
    holdings: [
      { assetId: 'bitcoin', symbol: 'BTC', name: 'Bitcoin', quantity: 0.245, avgCostUsd: 88450 },
      { assetId: 'ethereum', symbol: 'ETH', name: 'Ethereum', quantity: 3.85, avgCostUsd: 3120 },
      { assetId: 'solana', symbol: 'SOL', name: 'Solana', quantity: 28.5, avgCostUsd: 174.2 },
      { assetId: 'chainlink', symbol: 'LINK', name: 'Chainlink', quantity: 145, avgCostUsd: 18.4 },
    ],
    paymentMethods,
    transactions: transactions.sort((a, b) => b.timestamp - a.timestamp),
    realizedPnlUsd: 0,
    priceAlerts: [],
  };
}

function loadPortfolio(): PortfolioState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(LEDGER_PATH)) {
      const raw = fs.readFileSync(LEDGER_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as PortfolioState;
      if (parsed && typeof parsed.cashUsd === 'number' && Array.isArray(parsed.holdings)) {
        return {
          ...parsed,
          priceAlerts: Array.isArray(parsed.priceAlerts) ? parsed.priceAlerts : [],
        };
      }
    }
  } catch {
    // Initialize fresh state on parse failure
  }
  const initial = createInitialPortfolio();
  savePortfolio(initial);
  return initial;
}

function savePortfolio(state: PortfolioState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LEDGER_PATH, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Non-fatal in read-only filesystems
  }
}

let fxRates: FxRates = {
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
let lastFxFetch = 0;

async function syncFxRates(): Promise<void> {
  const now = Date.now();
  if (now - lastFxFetch < 15 * 60 * 1000) return;
  lastFxFetch = now;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    clearTimeout(timeout);
    if (!res.ok) return;
    const json = (await res.json()) as {
      result?: string;
      rates?: Record<string, number>;
    };
    if (json.result === 'success' && json.rates) {
      const codes: CurrencyCode[] = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'AUD', 'CAD', 'SGD'];
      const nextRates = { ...fxRates.rates };
      for (const code of codes) {
        const val = json.rates[code];
        if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
          nextRates[code] = Number(val.toFixed(4));
        }
      }
      nextRates.USD = 1;
      fxRates = { base: 'USD', rates: nextRates, updatedAt: Date.now() };
    }
  } catch {
    // Keep existing FX rates on timeout/offline
  }
}

interface StoredUser extends UserAccount {
  passwordHash: string;
  googleUid?: string;
}

function loadUsers(): StoredUser[] {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(USERS_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(USERS_PATH, 'utf-8')) as StoredUser[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Ignore corrupt file
  }
  return [];
}

function saveUsers(users: StoredUser[]): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(USERS_PATH, JSON.stringify(users, null, 2), 'utf-8');
  } catch {
    // Non-fatal
  }
}

function loadUserLedgers(): Record<string, PortfolioState> {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(USER_LEDGERS_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(USER_LEDGERS_PATH, 'utf-8'),
      ) as Record<string, PortfolioState>;
      if (parsed && typeof parsed === 'object') {
        for (const key of Object.keys(parsed)) {
          if (!Array.isArray(parsed[key].priceAlerts)) {
            parsed[key].priceAlerts = [];
          }
        }
        return parsed;
      }
    }
  } catch {
    // Ignore
  }
  return {};
}

function saveUserLedgers(ledgers: Record<string, PortfolioState>): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(USER_LEDGERS_PATH, JSON.stringify(ledgers, null, 2), 'utf-8');
  } catch {
    // Non-fatal
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

const activeSessions = new Map<string, { userId: string; expiresAt: number }>();

function issueSessionToken(userId: string): string {
  const jti = crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 7;
  const payload = `${userId}.${jti}.${expiresAt}`;
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('hex');
  const token = `${payload}.${sig}`;
  activeSessions.set(token, { userId, expiresAt });
  return token;
}

function verifyBearerToken(req: express.Request): StoredUser | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;

  const session = activeSessions.get(token);
  if (!session || session.expiresAt < Date.now()) {
    activeSessions.delete(token);
    return null;
  }

  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [userId, jti, expStr, sig] = parts;
  const payload = `${userId}.${jti}.${expStr}`;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('hex');
  const sigBuf = Buffer.from(sig, 'hex');
  const expectedBuf = Buffer.from(expectedSig, 'hex');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  return usersList.find((u) => u.id === session.userId) ?? null;
}

function toPublicUser(u: StoredUser): UserAccount {
  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    createdAt: u.createdAt,
    ...(u.avatarUrl ? { avatarUrl: u.avatarUrl } : {}),
    authProvider: u.authProvider ?? (u.googleUid ? 'google' : 'email'),
  };
}

let usersList: StoredUser[] = loadUsers();
let userLedgers: Record<string, PortfolioState> = loadUserLedgers();
let guestPortfolioState = loadPortfolio();

function getPortfolioContext(req: express.Request): {
  user: StoredUser | null;
  state: PortfolioState;
  persist: () => void;
  reset: () => PortfolioState;
} {
  const user = verifyBearerToken(req);
  if (user) {
    if (!userLedgers[user.id]) {
      userLedgers[user.id] = createInitialPortfolio();
      saveUserLedgers(userLedgers);
    }
    return {
      user,
      state: userLedgers[user.id],
      persist: () => saveUserLedgers(userLedgers),
      reset: () => {
        userLedgers[user.id] = createInitialPortfolio();
        saveUserLedgers(userLedgers);
        return userLedgers[user.id];
      },
    };
  }
  return {
    user: null,
    state: guestPortfolioState,
    persist: () => savePortfolio(guestPortfolioState),
    reset: () => {
      guestPortfolioState = createInitialPortfolio();
      savePortfolio(guestPortfolioState);
      return guestPortfolioState;
    },
  };
}

// SSE clients for live market streaming
const sseClients = new Set<express.Response>();

function evaluateAlertsForState(state: PortfolioState, assetById: Map<string, CryptoAsset>, now: number): boolean {
  if (!state.priceAlerts || state.priceAlerts.length === 0) return false;
  let anyTriggered = false;
  state.priceAlerts = state.priceAlerts.map((alert) => {
    if (alert.status !== 'active') return alert;
    const live = assetById.get(alert.assetId);
    if (!live) return alert;

    const hit =
      (alert.condition === 'above' && live.price >= alert.targetPrice) ||
      (alert.condition === 'below' && live.price <= alert.targetPrice);

    if (!hit) return alert;
    anyTriggered = true;
    return {
      ...alert,
      status: 'triggered',
      triggeredAt: now,
      triggeredPrice: live.price,
    };
  });
  return anyTriggered;
}

function tickMarketPrices(): void {
  const now = Date.now();
  marketAssets = marketAssets.map((asset) => {
    const anchor = spotAnchors.get(asset.id) ?? asset.price;
    const deviation = (anchor - asset.price) / anchor;
    // Mean-reverting micro-tick (~±0.12% max per 2s tick)
    const randomStep = (Math.random() - 0.5) * 0.0022;
    const reversion = deviation * 0.12;
    const multiplier = 1 + randomStep + reversion;
    const rawNext = Math.max(0.0001, asset.price * multiplier);
    const decimals = rawNext < 5 ? 4 : 2;
    const nextPrice = Number(rawNext.toFixed(decimals));

    const prevSpark = asset.sparkline;
    const nextSpark = [...prevSpark.slice(1), nextPrice];

    // Nudge 24h change proportionally to micro move
    const tickPct = ((nextPrice - asset.price) / asset.price) * 100;
    const nextChange24h = Number((asset.change24h + tickPct).toFixed(2));

    return {
      ...asset,
      prevPrice: asset.price,
      price: nextPrice,
      change24h: nextChange24h,
      high24h: Math.max(asset.high24h, nextPrice),
      low24h: Math.min(asset.low24h, nextPrice),
      sparkline: nextSpark,
      lastUpdated: now,
    };
  });

  // Evaluate active price alerts across guest and user ledgers
  const assetById = new Map(marketAssets.map((a) => [a.id, a]));
  if (evaluateAlertsForState(guestPortfolioState, assetById, now)) {
    savePortfolio(guestPortfolioState);
  }
  let userAlertsChanged = false;
  for (const uid of Object.keys(userLedgers)) {
    if (evaluateAlertsForState(userLedgers[uid], assetById, now)) {
      userAlertsChanged = true;
    }
  }
  if (userAlertsChanged) {
    saveUserLedgers(userLedgers);
  }

  if (sseClients.size > 0) {
    const payload = JSON.stringify({
      assets: marketAssets,
      source: liveSource,
      timestamp: now,
    });
    for (const client of sseClients) {
      client.write(`data: ${payload}\n\n`);
    }
  }
}

function formatPaymentLabel(pm: PaymentMethod): string {
  return pm.last4 ? `${pm.label} •••• ${pm.last4}` : pm.label;
}

function generateOrderId(): string {
  const digits = Math.floor(100000 + Math.random() * 900000);
  return `ORD-${digits}`;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  // Initial sync (non-blocking)
  void syncFromCoinGecko();
  void syncFxRates();
  setInterval(() => {
    void syncFromCoinGecko();
  }, 30000);
  setInterval(() => {
    void syncFxRates();
  }, 15 * 60 * 1000);
  setInterval(tickMarketPrices, 2000);

  app.get('/api/fx', async (_req, res) => {
    void syncFxRates();
    res.json(fxRates);
  });

  app.post('/api/auth/signup', (req, res) => {
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (fullName.length < 2 || fullName.length > 80) {
      res.status(400).json({ error: 'Enter your full name (at least 2 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters long.' });
      return;
    }
    if (usersList.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const user: StoredUser = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      fullName,
      email,
      passwordHash: hashPassword(password),
      createdAt: Date.now(),
      authProvider: 'email',
    };
    usersList = [...usersList, user];
    saveUsers(usersList);

    const portfolio = createInitialPortfolio();
    userLedgers[user.id] = portfolio;
    saveUserLedgers(userLedgers);

    const token = issueSessionToken(user.id);
    res.json({ token, user: toPublicUser(user), portfolio });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password || password.length > 128) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const user = usersList.find((u) => u.email === email);
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    if (!userLedgers[user.id]) {
      userLedgers[user.id] = createInitialPortfolio();
      saveUserLedgers(userLedgers);
    }

    const token = issueSessionToken(user.id);
    res.json({ token, user: toPublicUser(user), portfolio: userLedgers[user.id] });
  });

  app.post('/api/auth/google', async (req, res) => {
    if (!firebaseAdminAuth) {
      res.status(503).json({ error: 'Google Sign-In is not configured on the server.' });
      return;
    }

    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken || idToken.length < 20 || idToken.length > 8192) {
      res.status(400).json({ error: 'Invalid Google sign-in token.' });
      return;
    }

    try {
      const decoded = await firebaseAdminAuth.verifyIdToken(idToken);
      const email = typeof decoded.email === 'string' ? decoded.email.trim().toLowerCase() : '';
      if (!email || decoded.email_verified === false) {
        res.status(401).json({ error: 'Google account must have a verified email address.' });
        return;
      }

      const rawName = typeof decoded.name === 'string' ? decoded.name.trim() : '';
      const displayName = rawName.length >= 2 ? rawName.slice(0, 80) : email.split('@')[0];
      const safeAvatar =
        typeof decoded.picture === 'string' && decoded.picture.startsWith('https://')
          ? decoded.picture
          : undefined;

      let user = usersList.find((u) => u.googleUid === decoded.uid || u.email === email);
      if (!user) {
        user = {
          id: `usr_${crypto.randomBytes(8).toString('hex')}`,
          fullName: displayName,
          email,
          passwordHash: '',
          googleUid: decoded.uid,
          authProvider: 'google',
          ...(safeAvatar ? { avatarUrl: safeAvatar } : {}),
          createdAt: Date.now(),
        };
        usersList = [...usersList, user];
        saveUsers(usersList);
      } else {
        let updated = false;
        if (!user.googleUid) {
          user.googleUid = decoded.uid;
          updated = true;
        }
        if (safeAvatar && user.avatarUrl !== safeAvatar) {
          user.avatarUrl = safeAvatar;
          updated = true;
        }
        if (updated) {
          saveUsers(usersList);
        }
      }

      if (!userLedgers[user.id]) {
        userLedgers[user.id] = createInitialPortfolio();
        saveUserLedgers(userLedgers);
      }

      const token = issueSessionToken(user.id);
      res.json({ token, user: toPublicUser(user), portfolio: userLedgers[user.id] });
    } catch {
      res.status(401).json({ error: 'Could not verify Google account credentials.' });
    }
  });

  app.get('/api/auth/me', (req, res) => {
    const user = verifyBearerToken(req);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    res.json({ user: toPublicUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const auth = req.headers.authorization;
    if (auth && auth.startsWith('Bearer ')) {
      activeSessions.delete(auth.slice(7).trim());
    }
    res.json({ ok: true });
  });

  app.get('/api/market', async (_req, res) => {
    void syncFromCoinGecko();
    res.json({
      assets: marketAssets,
      source: liveSource,
      timestamp: Date.now(),
    });
  });

  app.get('/api/market/:id/history', async (req, res) => {
    const assetId = req.params.id;
    const rangeParam = String(req.query.range || '24H').toUpperCase();
    const validRanges: TimeRange[] = ['1H', '24H', '7D', '1M', '1Y'];
    const range: TimeRange = validRanges.includes(rangeParam as TimeRange)
      ? (rangeParam as TimeRange)
      : '24H';

    const points = await getAssetHistory(assetId, range);
    if (points.length === 0) {
      res.status(404).json({ error: 'Asset not found' });
      return;
    }
    res.json({ assetId, range, points });
  });

  app.get('/api/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const initialPayload = JSON.stringify({
      assets: marketAssets,
      source: liveSource,
      timestamp: Date.now(),
    });
    res.write(`data: ${initialPayload}\n\n`);

    sseClients.add(res);
    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  app.get('/api/portfolio', (req, res) => {
    const ctx = getPortfolioContext(req);
    res.json(ctx.state);
  });

  app.post('/api/orders', (req, res) => {
    const ctx = getPortfolioContext(req);
    const portfolioState = ctx.state;
    const body = req.body as OrderRequest;
    if (!body || !body.assetId || !body.side || !body.paymentMethodId) {
      res.status(400).json({ error: 'Missing required order fields.' });
      return;
    }

    const asset = marketAssets.find((a) => a.id === body.assetId);
    if (!asset) {
      res.status(404).json({ error: 'Selected cryptocurrency not found.' });
      return;
    }

    const paymentMethod = portfolioState.paymentMethods.find((p) => p.id === body.paymentMethodId);
    if (!paymentMethod) {
      res.status(404).json({ error: 'Selected payment method not found.' });
      return;
    }

    const livePrice = asset.price;
    const TRADING_FEE_RATE = 0.0025;

    if (body.side === 'buy') {
      const requestedUsd = Number(body.usdAmount ?? 0);
      const requestedQty = Number(body.quantity ?? 0);

      const subtotalUsd =
        requestedUsd > 0 ? requestedUsd : requestedQty > 0 ? requestedQty * livePrice : 0;

      if (!Number.isFinite(subtotalUsd) || subtotalUsd < 1) {
        res.status(400).json({ error: 'Minimum buy order is $1.00.' });
        return;
      }

      const quantity = Number((subtotalUsd / livePrice).toFixed(8));
      const tradingFee = subtotalUsd * TRADING_FEE_RATE;
      const paymentFee = subtotalUsd * paymentMethod.feeRate;
      const feeUsd = Number((tradingFee + paymentFee).toFixed(2));
      const totalUsd = Number((subtotalUsd + feeUsd).toFixed(2));

      if (paymentMethod.type === 'cash' && portfolioState.cashUsd < totalUsd - 0.01) {
        res.status(400).json({
          error: `Insufficient cash balance. Available $${portfolioState.cashUsd.toFixed(2)}, required $${totalUsd.toFixed(2)}.`,
        });
        return;
      }

      if (paymentMethod.type === 'cash') {
        portfolioState.cashUsd = Math.max(0, Number((portfolioState.cashUsd - totalUsd).toFixed(2)));
      }

      const existingIdx = portfolioState.holdings.findIndex((h) => h.assetId === asset.id);
      if (existingIdx >= 0) {
        const current = portfolioState.holdings[existingIdx];
        const nextQty = Number((current.quantity + quantity).toFixed(8));
        const nextAvg =
          (current.quantity * current.avgCostUsd + subtotalUsd) / Math.max(nextQty, 1e-8);
        portfolioState.holdings[existingIdx] = {
          ...current,
          quantity: nextQty,
          avgCostUsd: Number(nextAvg.toFixed(livePrice < 5 ? 4 : 2)),
        };
      } else {
        portfolioState.holdings.push({
          assetId: asset.id,
          symbol: asset.symbol,
          name: asset.name,
          quantity,
          avgCostUsd: livePrice,
        });
      }

      const tx: Transaction = {
        id: generateOrderId(),
        timestamp: Date.now(),
        kind: 'buy',
        assetId: asset.id,
        symbol: asset.symbol,
        assetName: asset.name,
        quantity,
        executionPrice: livePrice,
        subtotalUsd: Number(subtotalUsd.toFixed(2)),
        feeUsd,
        totalUsd,
        paymentMethodId: paymentMethod.id,
        paymentMethodLabel: formatPaymentLabel(paymentMethod),
        status: 'completed',
      };

      portfolioState.transactions = [tx, ...portfolioState.transactions];
      ctx.persist();
      res.json({ portfolio: portfolioState, receipt: tx });
      return;
    }

    if (body.side === 'sell') {
      const existingIdx = portfolioState.holdings.findIndex((h) => h.assetId === asset.id);
      if (existingIdx < 0) {
        res.status(400).json({ error: `You do not hold any ${asset.symbol} to sell.` });
        return;
      }

      const holding = portfolioState.holdings[existingIdx];
      let quantity = Number(body.quantity ?? 0);
      if (quantity <= 0 && Number(body.usdAmount ?? 0) > 0) {
        quantity = Number(body.usdAmount) / livePrice;
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        res.status(400).json({ error: 'Enter a valid quantity to sell.' });
        return;
      }

      if (quantity > holding.quantity && quantity - holding.quantity < holding.quantity * 0.002) {
        quantity = holding.quantity;
      }

      if (quantity > holding.quantity + 1e-8) {
        res.status(400).json({
          error: `Insufficient ${asset.symbol} balance. You hold ${holding.quantity.toFixed(6)} ${asset.symbol}.`,
        });
        return;
      }

      const subtotalUsd = quantity * livePrice;
      if (subtotalUsd < 1) {
        res.status(400).json({ error: 'Minimum sell order value is $1.00.' });
        return;
      }

      const tradingFee = subtotalUsd * TRADING_FEE_RATE;
      const payoutFee =
        paymentMethod.type === 'card' || paymentMethod.type === 'apple_pay'
          ? subtotalUsd * 0.01
          : 0;
      const feeUsd = Number((tradingFee + payoutFee).toFixed(2));
      const netProceedsUsd = Math.max(0, Number((subtotalUsd - feeUsd).toFixed(2)));
      const realizedPnlUsd = Number(
        ((livePrice - holding.avgCostUsd) * quantity - feeUsd).toFixed(2),
      );

      const remainingQty = Number((holding.quantity - quantity).toFixed(8));
      if (remainingQty <= 1e-7) {
        portfolioState.holdings.splice(existingIdx, 1);
      } else {
        portfolioState.holdings[existingIdx] = {
          ...holding,
          quantity: remainingQty,
        };
      }

      if (paymentMethod.type === 'cash') {
        portfolioState.cashUsd = Number((portfolioState.cashUsd + netProceedsUsd).toFixed(2));
      }

      portfolioState.realizedPnlUsd = Number(
        (portfolioState.realizedPnlUsd + realizedPnlUsd).toFixed(2),
      );

      const tx: Transaction = {
        id: generateOrderId(),
        timestamp: Date.now(),
        kind: 'sell',
        assetId: asset.id,
        symbol: asset.symbol,
        assetName: asset.name,
        quantity: Number(quantity.toFixed(8)),
        executionPrice: livePrice,
        subtotalUsd: Number(subtotalUsd.toFixed(2)),
        feeUsd,
        totalUsd: netProceedsUsd,
        paymentMethodId: paymentMethod.id,
        paymentMethodLabel: formatPaymentLabel(paymentMethod),
        status: 'completed',
        realizedPnlUsd,
      };

      portfolioState.transactions = [tx, ...portfolioState.transactions];
      ctx.persist();
      res.json({ portfolio: portfolioState, receipt: tx });
      return;
    }

    res.status(400).json({ error: 'Invalid order side.' });
  });

  app.post('/api/funding', (req, res) => {
    const ctx = getPortfolioContext(req);
    const portfolioState = ctx.state;
    const body = req.body as FundingRequest;
    const amountUsd = Number(body?.amountUsd ?? 0);
    if (!Number.isFinite(amountUsd) || amountUsd < 10) {
      res.status(400).json({ error: 'Minimum transfer amount is $10.00.' });
      return;
    }

    const paymentMethod = portfolioState.paymentMethods.find(
      (p) => p.id === body.paymentMethodId && p.type !== 'cash',
    );
    if (!paymentMethod) {
      res.status(400).json({ error: 'Select a valid bank account or card for funding.' });
      return;
    }

    if (body.kind === 'deposit') {
      const feeUsd = Number((amountUsd * paymentMethod.feeRate).toFixed(2));
      const creditedUsd = Number(amountUsd.toFixed(2));
      const totalCharged = Number((creditedUsd + feeUsd).toFixed(2));

      portfolioState.cashUsd = Number((portfolioState.cashUsd + creditedUsd).toFixed(2));
      const tx: Transaction = {
        id: generateOrderId(),
        timestamp: Date.now(),
        kind: 'deposit',
        subtotalUsd: creditedUsd,
        feeUsd,
        totalUsd: totalCharged,
        paymentMethodId: paymentMethod.id,
        paymentMethodLabel: formatPaymentLabel(paymentMethod),
        status: 'completed',
      };
      portfolioState.transactions = [tx, ...portfolioState.transactions];
      ctx.persist();
      res.json({ portfolio: portfolioState, receipt: tx });
      return;
    }

    if (body.kind === 'withdraw') {
      if (portfolioState.cashUsd < amountUsd - 0.01) {
        res.status(400).json({
          error: `Insufficient cash balance. Available $${portfolioState.cashUsd.toFixed(2)}.`,
        });
        return;
      }

      const feeUsd = paymentMethod.type === 'card' ? Number((amountUsd * 0.01).toFixed(2)) : 0;
      const netSent = Number((amountUsd - feeUsd).toFixed(2));
      portfolioState.cashUsd = Math.max(0, Number((portfolioState.cashUsd - amountUsd).toFixed(2)));

      const tx: Transaction = {
        id: generateOrderId(),
        timestamp: Date.now(),
        kind: 'withdraw',
        subtotalUsd: Number(amountUsd.toFixed(2)),
        feeUsd,
        totalUsd: netSent,
        paymentMethodId: paymentMethod.id,
        paymentMethodLabel: formatPaymentLabel(paymentMethod),
        status: 'completed',
      };
      portfolioState.transactions = [tx, ...portfolioState.transactions];
      ctx.persist();
      res.json({ portfolio: portfolioState, receipt: tx });
      return;
    }

    res.status(400).json({ error: 'Invalid funding operation.' });
  });

  app.post('/api/payment-methods', (req, res) => {
    const ctx = getPortfolioContext(req);
    const portfolioState = ctx.state;
    const body = req.body as AddPaymentMethodRequest;
    const label = String(body?.label || '').trim();
    const digits = String(body?.accountNumber || '').replace(/\D/g, '');
    if (!label || digits.length < 4) {
      res.status(400).json({ error: 'Provide an institution/card label and at least 4 digits.' });
      return;
    }

    const last4 = digits.slice(-4);
    const isCard = body.type === 'card';
    const newMethod: PaymentMethod = {
      id: `pm-${Date.now()}`,
      type: isCard ? 'card' : 'bank',
      label,
      last4,
      feeRate: isCard ? 0.0149 : 0,
      settlementLabel: isCard ? 'Instant Card · 1.49% fee' : 'ACH Bank Transfer · 0% fee',
    };

    portfolioState.paymentMethods = [...portfolioState.paymentMethods, newMethod];
    ctx.persist();
    res.json({ portfolio: portfolioState, paymentMethod: newMethod });
  });

  app.post('/api/alerts', (req, res) => {
    const ctx = getPortfolioContext(req);
    const portfolioState = ctx.state;
    const body = req.body as CreateAlertRequest;
    const asset = marketAssets.find((a) => a.id === body?.assetId);
    if (!asset) {
      res.status(404).json({ error: 'Selected cryptocurrency not found.' });
      return;
    }

    const condition = body.condition === 'above' || body.condition === 'below' ? body.condition : null;
    if (!condition) {
      res.status(400).json({ error: 'Alert condition must be above or below.' });
      return;
    }

    const targetPrice = Number(body.targetPrice);
    if (!Number.isFinite(targetPrice) || targetPrice <= 0) {
      res.status(400).json({ error: 'Enter a valid target price greater than $0.00.' });
      return;
    }

    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 80) : '';
    const alreadyMet =
      (condition === 'above' && asset.price >= targetPrice) ||
      (condition === 'below' && asset.price <= targetPrice);

    const newAlert: PriceAlert = {
      id: `ALT-${Math.floor(100000 + Math.random() * 900000)}`,
      assetId: asset.id,
      symbol: asset.symbol,
      assetName: asset.name,
      condition,
      targetPrice: Number(targetPrice.toFixed(targetPrice < 5 ? 4 : 2)),
      createdAt: Date.now(),
      status: alreadyMet ? 'triggered' : 'active',
      ...(alreadyMet ? { triggeredAt: Date.now(), triggeredPrice: asset.price } : {}),
      ...(note ? { note } : {}),
    };

    portfolioState.priceAlerts = [newAlert, ...portfolioState.priceAlerts];
    ctx.persist();
    res.json({ portfolio: portfolioState, alert: newAlert });
  });

  app.delete('/api/alerts/:id', (req, res) => {
    const ctx = getPortfolioContext(req);
    const portfolioState = ctx.state;
    const id = req.params.id;
    const before = portfolioState.priceAlerts.length;
    portfolioState.priceAlerts = portfolioState.priceAlerts.filter((a) => a.id !== id);
    if (portfolioState.priceAlerts.length === before) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    ctx.persist();
    res.json({ portfolio: portfolioState });
  });

  app.post('/api/alerts/:id/reset', (req, res) => {
    const ctx = getPortfolioContext(req);
    const portfolioState = ctx.state;
    const id = req.params.id;
    const idx = portfolioState.priceAlerts.findIndex((a) => a.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    const current = portfolioState.priceAlerts[idx];
    portfolioState.priceAlerts[idx] = {
      id: current.id,
      assetId: current.assetId,
      symbol: current.symbol,
      assetName: current.assetName,
      condition: current.condition,
      targetPrice: current.targetPrice,
      createdAt: Date.now(),
      status: 'active',
      ...(current.note ? { note: current.note } : {}),
    };
    ctx.persist();
    res.json({ portfolio: portfolioState, alert: portfolioState.priceAlerts[idx] });
  });

  app.post('/api/portfolio/reset', (req, res) => {
    const ctx = getPortfolioContext(req);
    const next = ctx.reset();
    res.json(next);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
