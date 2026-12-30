import React from 'react';
import { Coins } from 'lucide-react';
import { formatGold } from '../game/catalog';

interface GoldAmountProps {
  value: number;
  className?: string;
  iconClassName?: string;
  prefix?: string;
}

export const GoldAmount: React.FC<GoldAmountProps> = ({
  value,
  className = '',
  iconClassName = 'w-3.5 h-3.5 text-amber-400',
  prefix = '',
}) => {
  return (
    <span className={`inline-flex items-center gap-1 font-mono-num whitespace-nowrap ${className}`}>
      <Coins className={`shrink-0 ${iconClassName}`} />
      <span>
        {prefix}
        {formatGold(value)}
      </span>
    </span>
  );
};
