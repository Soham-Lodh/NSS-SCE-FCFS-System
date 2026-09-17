import React from 'react';
import { Link } from 'react-router-dom';
import { NSSLogo } from './NSSLogo.tsx';
import { Shield } from 'lucide-react';

export const PublicHeader: React.FC = () => {
  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-3 group">
          <NSSLogo size={40} className="transition-transform group-hover:scale-105" />
          <div>
            <div className="text-xs font-bold tracking-wider text-[#E53624] uppercase">
              KIIT Deemed to be University
            </div>
            <h1 className="text-base sm:text-lg font-bold text-[#2E3976] leading-tight">
              NSS SCE KIIT FCFS System
            </h1>
          </div>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-[#2E3976] hover:bg-slate-100 rounded-md transition-colors"
            title="Administrator Portal"
          >
            <Shield className="w-3.5 h-3.5 text-slate-500" />
            <span>Admin</span>
          </Link>
        </div>
      </div>
    </header>
  );
};
