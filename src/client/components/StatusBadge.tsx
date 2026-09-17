import React from 'react';

interface StatusBadgeProps {
  status: string;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, className = '' }) => {
  const norm = (status || '').toUpperCase();

  let colors = 'bg-slate-100 text-slate-700 border-slate-200';
  let dotColor = 'bg-slate-400';

  if (norm === 'ACTIVE') {
    colors = 'bg-emerald-50 text-emerald-800 border-emerald-200';
    dotColor = 'bg-emerald-500 animate-pulse';
  } else if (norm === 'UPCOMING') {
    colors = 'bg-blue-50 text-[#2E3976] border-blue-200';
    dotColor = 'bg-[#2E3976]';
  } else if (norm === 'CLOSED') {
    colors = 'bg-amber-50 text-amber-800 border-amber-200';
    dotColor = 'bg-amber-500';
  } else if (norm === 'ARCHIVED') {
    colors = 'bg-slate-100 text-slate-500 border-slate-200';
    dotColor = 'bg-slate-400';
  } else if (norm === 'SELECTED') {
    colors = 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold';
    dotColor = 'bg-emerald-600';
  } else if (norm === 'REGISTERED') {
    colors = 'bg-indigo-50 text-indigo-700 border-indigo-200';
    dotColor = 'bg-indigo-500';
  } else if (norm === 'REJECTED') {
    colors = 'bg-red-50 text-red-700 border-red-200';
    dotColor = 'bg-red-500';
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${colors} ${className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
      <span>{norm}</span>
    </span>
  );
};
