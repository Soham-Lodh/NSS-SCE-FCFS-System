import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { NSSLogo } from './NSSLogo.tsx';
import {
  Calendar,
  Users,
  CheckSquare,
  FileSpreadsheet,
  LogOut,
  LayoutDashboard
} from 'lucide-react';

interface AdminHeaderProps {
  username?: string;
  onLogout: () => void;
}

export const AdminHeader: React.FC<AdminHeaderProps> = ({ username = 'NSS-SCE-KIIT', onLogout }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const navItems = [
    { label: 'Dashboard', path: '/admin', icon: LayoutDashboard, exact: true },
    { label: 'Events', path: '/admin/events', icon: Calendar },
    { label: 'Registrations', path: '/admin/registrations', icon: CheckSquare },
    { label: 'Volunteers', path: '/admin/volunteers', icon: Users, exact: true },
    { label: 'Import CSV', path: '/admin/volunteers/import', icon: FileSpreadsheet }
  ];

  const isActive = (item: typeof navItems[0]) => {
    if (item.exact) {
      return location.pathname === item.path;
    }
    return location.pathname.startsWith(item.path);
  };

  const handleLogout = async () => {
    await onLogout();
    navigate('/admin/login');
  };

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="h-16 flex items-center justify-between border-b border-slate-100">
          <Link to="/admin" className="flex items-center gap-3">
            <NSSLogo size={38} />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold text-[#2E3976] leading-tight">
                  NSS SCE KIIT FCFS System
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold bg-red-100 text-[#E53624]">
                  Admin
                </span>
              </div>
              <p className="text-xs text-slate-500 hidden sm:block">
                School of Computer Engineering, KIIT Deemed to be University
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-4">
            <div className="hidden md:flex flex-col text-right text-xs">
              <span className="font-semibold text-slate-800">{username}</span>
              <span className="text-slate-500">Administrator</span>
            </div>

            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-red-50 hover:text-[#E53624] rounded-md transition-colors border border-slate-200"
              title="Sign out of admin session"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {/* Admin Navigation Bar */}
        <nav className="flex items-center space-x-1 sm:space-x-2 py-2 overflow-x-auto scrollbar-none">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item);
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#2E3976] text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-white' : 'text-slate-500'}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
};
