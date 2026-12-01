import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { CryptoAsset } from '../types/crypto';

interface CryptoBackdropProps {
  asset: CryptoAsset;
}

const renderAssetVector = (symbol: string, color: string) => {
  switch (symbol) {
    case 'BTC':
      return (
        <g>
          <circle cx="500" cy="500" r="300" fill="none" stroke={color} strokeWidth="2.5" strokeOpacity="0.45" />
          <circle cx="500" cy="500" r="245" fill={color} fillOpacity="0.08" stroke={color} strokeWidth="1.5" strokeDasharray="10 10" strokeOpacity="0.4" />
          <path
            d="M445 355h95c46 0 78 24 78 64 0 28-16 49-42 58 34 8 56 32 56 67 0 47-37 76-92 76h-95V355zm48 106h43c24 0 38-12 38-31s-14-31-38-31h-43v62zm0 115h51c27 0 44-13 44-35s-17-35-44-35h-51v70z"
            fill={color}
            fillOpacity="0.24"
            stroke={color}
            strokeWidth="3"
          />
          <line x1="472" y1="312" x2="472" y2="355" stroke={color} strokeWidth="14" strokeLinecap="round" strokeOpacity="0.45" />
          <line x1="528" y1="312" x2="528" y2="355" stroke={color} strokeWidth="14" strokeLinecap="round" strokeOpacity="0.45" />
          <line x1="472" y1="620" x2="472" y2="665" stroke={color} strokeWidth="14" strokeLinecap="round" strokeOpacity="0.45" />
          <line x1="528" y1="620" x2="528" y2="665" stroke={color} strokeWidth="14" strokeLinecap="round" strokeOpacity="0.45" />
        </g>
      );
    case 'ETH':
      return (
        <g>
          <polygon points="500,190 700,500 500,615 300,500" fill={color} fillOpacity="0.14" stroke={color} strokeWidth="3" />
          <polygon points="500,190 700,500 500,615" fill={color} fillOpacity="0.12" />
          <polygon points="500,655 700,535 500,810 300,535" fill={color} fillOpacity="0.18" stroke={color} strokeWidth="3" />
          <line x1="500" y1="190" x2="500" y2="810" stroke={color} strokeWidth="2" strokeOpacity="0.4" />
        </g>
      );
    case 'SOL':
      return (
        <g>
          <polygon points="300,335 720,335 660,405 240,405" fill={color} fillOpacity="0.22" stroke={color} strokeWidth="2.5" />
          <polygon points="240,465 660,465 720,535 300,535" fill={color} fillOpacity="0.16" stroke={color} strokeWidth="2.5" />
          <polygon points="300,595 720,595 660,665 240,665" fill={color} fillOpacity="0.22" stroke={color} strokeWidth="2.5" />
        </g>
      );
    case 'BNB':
      return (
        <g>
          <polygon points="500,240 620,360 500,480 380,360" fill={color} fillOpacity="0.2" stroke={color} strokeWidth="3" />
          <polygon points="500,520 620,640 500,760 380,640" fill={color} fillOpacity="0.2" stroke={color} strokeWidth="3" />
          <polygon points="280,420 360,500 280,580 200,500" fill={color} fillOpacity="0.25" stroke={color} strokeWidth="3" />
          <polygon points="720,420 800,500 720,580 640,500" fill={color} fillOpacity="0.25" stroke={color} strokeWidth="3" />
          <polygon points="500,445 555,500 500,555 445,500" fill={color} fillOpacity="0.32" stroke={color} strokeWidth="3" />
        </g>
      );
    case 'AVAX':
      return (
        <g>
          <polygon points="500,220 755,685 245,685" fill={color} fillOpacity="0.16" stroke={color} strokeWidth="3" />
          <polygon points="500,375 615,610 385,610" fill="none" stroke={color} strokeWidth="2.5" strokeOpacity="0.55" />
          <polygon points="685,540 785,685 595,685" fill={color} fillOpacity="0.25" stroke={color} strokeWidth="2.5" />
        </g>
      );
    case 'LINK':
      return (
        <g>
          <polygon
            points="500,210 745,355 745,645 500,790 255,645 255,355"
            fill={color}
            fillOpacity="0.14"
            stroke={color}
            strokeWidth="3.5"
          />
          <polygon
            points="500,320 650,408 650,592 500,680 350,592 350,408"
            fill="none"
            stroke={color}
            strokeWidth="3"
            strokeOpacity="0.5"
          />
        </g>
      );
    default:
      return (
        <g>
          <circle cx="500" cy="500" r="275" fill={color} fillOpacity="0.12" stroke={color} strokeWidth="3" />
          <circle cx="500" cy="500" r="215" fill="none" stroke={color} strokeWidth="1.5" strokeDasharray="8 8" strokeOpacity="0.5" />
          <text
            x="500"
            y="538"
            textAnchor="middle"
            fill={color}
            fillOpacity="0.34"
            className="font-display font-bold"
            style={{ fontSize: '150px', letterSpacing: '-0.04em' }}
          >
            {symbol}
          </text>
        </g>
      );
  }
};

export const CryptoBackdrop: React.FC<CryptoBackdropProps> = ({ asset }) => {
  const accentColor = asset.symbol === 'XRP' ? '#3B82F6' : asset.color;

  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Full-viewport atmospheric radial lighting keyed to selected crypto */}
      <div
        className="absolute inset-0 transition-colors duration-500"
        style={{
          background: `radial-gradient(circle at 62% 38%, ${accentColor}1E 0%, ${accentColor}08 42%, transparent 74%)`,
        }}
      />

      {/* Full-screen geometric crypto emblem transition */}
      <AnimatePresence mode="wait">
        <motion.div
          key={asset.id}
          initial={{ opacity: 0, scale: 0.92, rotate: -4 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={{ opacity: 0, scale: 1.06, rotate: 4 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0 flex items-center justify-center"
        >
          <svg
            viewBox="0 0 1000 1000"
            className="w-[110vmax] h-[110vmax] max-w-none opacity-[0.28] dark:opacity-[0.34]"
          >
            {/* Outer orbital telemetry rings spanning the full screen */}
            <circle
              cx="500"
              cy="500"
              r="460"
              fill="none"
              stroke={accentColor}
              strokeWidth="1"
              strokeOpacity="0.22"
            />
            <circle
              cx="500"
              cy="500"
              r="380"
              fill="none"
              stroke={accentColor}
              strokeWidth="1"
              strokeDasharray="4 12"
              strokeOpacity="0.28"
            />
            <line
              x1="40"
              y1="500"
              x2="960"
              y2="500"
              stroke={accentColor}
              strokeWidth="0.75"
              strokeOpacity="0.16"
            />
            <line
              x1="500"
              y1="40"
              x2="500"
              y2="960"
              stroke={accentColor}
              strokeWidth="0.75"
              strokeOpacity="0.16"
            />
            {renderAssetVector(asset.symbol, accentColor)}
          </svg>
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
