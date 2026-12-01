import React from 'react';

interface CoinBadgeProps {
  symbol: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
}

export const CoinBadge: React.FC<CoinBadgeProps> = ({ symbol, color, size = 'md' }) => {
  const sizeClasses = {
    sm: 'w-7 h-7 text-[10px]',
    md: 'w-9 h-9 text-xs',
    lg: 'w-11 h-11 text-sm',
  }[size];

  return (
    <div
      className={`${sizeClasses} rounded-lg flex items-center justify-center font-mono font-semibold tracking-tight shrink-0 border border-slate-200/80 dark:border-slate-700/80`}
      style={{
        backgroundColor: `${color}18`,
        color: symbol === 'XRP' ? '#475569' : color,
      }}
      aria-hidden="true"
    >
      {symbol.slice(0, 4)}
    </div>
  );
};
