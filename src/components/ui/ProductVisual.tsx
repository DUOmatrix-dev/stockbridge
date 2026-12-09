import React from 'react';
import {
  Package,
  Droplets,
  Sparkles,
  Smartphone,
  Wrench,
  ShoppingBag,
} from 'lucide-react';

interface ProductVisualProps {
  categoryName: string;
  sku?: string;
  name: string;
  className?: string;
}

export const ProductVisual: React.FC<ProductVisualProps> = ({
  categoryName,
  sku,
  name,
  className = 'h-44 w-full',
}) => {
  const lower = `${categoryName} ${name} ${sku || ''}`.toLowerCase();

  let palette = 'from-slate-900 via-blue-950 to-slate-900 text-amber-400';
  let Icon = Package;
  let subLabel = categoryName || 'Provision & Retail';

  if (
    lower.includes('oil') ||
    lower.includes('rice') ||
    lower.includes('food') ||
    lower.includes('grocer')
  ) {
    palette = 'from-slate-900 via-amber-950 to-slate-900 text-amber-400';
    Icon = ShoppingBag;
  } else if (
    lower.includes('water') ||
    lower.includes('drink') ||
    lower.includes('beverage')
  ) {
    palette = 'from-slate-900 via-sky-950 to-slate-900 text-sky-400';
    Icon = Droplets;
  } else if (
    lower.includes('shea') ||
    lower.includes('cosmetic') ||
    lower.includes('beauty') ||
    lower.includes('cream')
  ) {
    palette = 'from-slate-900 via-indigo-950 to-slate-900 text-amber-300';
    Icon = Sparkles;
  } else if (
    lower.includes('power') ||
    lower.includes('phone') ||
    lower.includes('electro') ||
    lower.includes('oraimo')
  ) {
    palette = 'from-slate-950 via-blue-950 to-slate-900 text-blue-400';
    Icon = Smartphone;
  } else if (
    lower.includes('soap') ||
    lower.includes('hardware') ||
    lower.includes('household')
  ) {
    palette = 'from-slate-900 via-slate-800 to-slate-950 text-slate-300';
    Icon = Wrench;
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${palette} flex flex-col items-center justify-center p-5 select-none ${className}`}
    >
      <svg
        className="absolute inset-0 h-full w-full opacity-15"
        viewBox="0 0 200 200"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="165" cy="35" r="70" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="30" cy="170" r="55" stroke="currentColor" strokeWidth="1" />
        <path
          d="M0 100 H200 M100 0 V200"
          stroke="currentColor"
          strokeWidth="0.5"
          strokeDasharray="4 4"
        />
      </svg>
      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/15 bg-white/5 mb-2.5">
          <Icon className="h-6 w-6" />
        </div>
        <span className="text-[11px] font-mono tracking-wider text-slate-300">
          {sku || subLabel}
        </span>
      </div>
    </div>
  );
};
