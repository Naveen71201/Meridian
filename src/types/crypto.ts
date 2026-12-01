export type TimeRange = '1H' | '24H' | '7D' | '1M' | '1Y';

export type OrderSide = 'buy' | 'sell';

export type PaymentMethodType = 'cash' | 'bank' | 'card' | 'apple_pay';

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'INR' | 'JPY' | 'AUD' | 'CAD' | 'SGD';

export interface FxRates {
  base: 'USD';
  rates: Record<CurrencyCode, number>;
  updatedAt: number;
}

export interface UserAccount {
  id: string;
  fullName: string;
  email: string;
  createdAt: number;
  avatarUrl?: string;
  authProvider?: 'email' | 'google';
}

export interface CryptoAsset {
  id: string;
  symbol: string;
  name: string;
  price: number;
  prevPrice: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  marketCap: number;
  sparkline: number[];
  color: string;
  lastUpdated: number;
}

export interface HistoryPoint {
  timestamp: number;
  price: number;
  volume: number;
}

export interface Holding {
  assetId: string;
  symbol: string;
  name: string;
  quantity: number;
  avgCostUsd: number;
}

export interface PaymentMethod {
  id: string;
  type: PaymentMethodType;
  label: string;
  last4?: string;
  feeRate: number;
  settlementLabel: string;
}

export interface Transaction {
  id: string;
  timestamp: number;
  kind: 'buy' | 'sell' | 'deposit' | 'withdraw';
  assetId?: string;
  symbol?: string;
  assetName?: string;
  quantity?: number;
  executionPrice?: number;
  subtotalUsd: number;
  feeUsd: number;
  totalUsd: number;
  paymentMethodId: string;
  paymentMethodLabel: string;
  status: 'completed';
  realizedPnlUsd?: number;
}

export interface PriceAlert {
  id: string;
  assetId: string;
  symbol: string;
  assetName: string;
  condition: 'above' | 'below';
  targetPrice: number;
  createdAt: number;
  status: 'active' | 'triggered';
  triggeredAt?: number;
  triggeredPrice?: number;
  note?: string;
}

export interface PortfolioState {
  cashUsd: number;
  holdings: Holding[];
  paymentMethods: PaymentMethod[];
  transactions: Transaction[];
  realizedPnlUsd: number;
  priceAlerts: PriceAlert[];
}

export interface OrderRequest {
  assetId: string;
  side: OrderSide;
  usdAmount?: number;
  quantity?: number;
  paymentMethodId: string;
}

export interface FundingRequest {
  kind: 'deposit' | 'withdraw';
  amountUsd: number;
  paymentMethodId: string;
}

export interface AddPaymentMethodRequest {
  type: 'bank' | 'card';
  label: string;
  accountNumber: string;
}

export interface CreateAlertRequest {
  assetId: string;
  condition: 'above' | 'below';
  targetPrice: number;
  note?: string;
}
