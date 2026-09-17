import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.ts';
import { AdminHeader } from '../components/AdminHeader.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { formatIST } from '../lib/date.ts';
import { DashboardStats, AppEvent } from '../types/index.ts';
import {
  Users,
  Calendar,
  CheckSquare,
  Award,
  Plus,
  FileSpreadsheet,
  ArrowRight,
  Loader2
} from 'lucide-react';

interface AdminDashboardPageProps {
  onLogout: () => void;
  username?: string;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ onLogout, username }) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [dashStats, eventList] = await Promise.all([
          api.getDashboard(),
          api.getEvents()
        ]);
        setStats(dashStats);
        setEvents(eventList);
      } catch (err) {
        console.error('Failed to load dashboard data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <AdminHeader onLogout={onLogout} username={username} />
        <div className="flex-1 flex items-center justify-center p-8">
          <Loader2 className="w-8 h-8 text-[#2E3976] animate-spin" />
        </div>
      </div>
    );
  }

  const activeEvent = events.find(e => e.status === 'ACTIVE');

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <AdminHeader onLogout={onLogout} username={username} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Welcome Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#2E3976]">
              Executive Management Overview
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Operational event registrations, participant selection, and master volunteer database.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/admin/events/new"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2E3976] hover:bg-[#242d5e] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Create Event</span>
            </Link>

            <Link
              to="/admin/volunteers/import"
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              <span>Import CSV</span>
            </Link>
          </div>
        </div>

        {/* Real DB Metric Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 bg-blue-50 text-[#2E3976] rounded-lg flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Volunteers
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-0.5">
                {stats?.totalVolunteers ?? 0}
              </p>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 bg-purple-50 text-purple-700 rounded-lg flex items-center justify-center">
              <Calendar className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Events
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-0.5">
                {stats?.totalEvents ?? 0}
              </p>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 bg-indigo-50 text-indigo-700 rounded-lg flex items-center justify-center">
              <CheckSquare className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Registrations
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-0.5">
                {stats?.totalRegistrations ?? 0}
              </p>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex items-center gap-4">
            <div className="w-12 h-12 bg-emerald-50 text-emerald-700 rounded-lg flex items-center justify-center">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total Selected
              </p>
              <p className="text-2xl font-bold text-emerald-700 mt-0.5">
                {stats?.totalSelected ?? 0}
              </p>
            </div>
          </div>
        </div>

        {/* Active Event Banner if present */}
        {activeEvent && (
          <div className="bg-white border-2 border-emerald-500/30 rounded-xl p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <StatusBadge status="ACTIVE" />
                  <span className="text-xs font-bold text-emerald-700">Currently Live for Submissions</span>
                </div>
                <h3 className="text-xl font-bold text-[#2E3976]">{activeEvent.name}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  FCFS Window: {formatIST(activeEvent.fcfs_start_at)} — {formatIST(activeEvent.fcfs_end_at)}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Link
                  to={`/admin/registrations?eventId=${activeEvent.id}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2E3976] hover:bg-[#242d5e] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
                >
                  <CheckSquare className="w-4 h-4" />
                  <span>Manage Participants</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Recent Events Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#2E3976]">Recent Events</h3>
            <Link
              to="/admin/events"
              className="text-xs font-semibold text-[#2E3976] hover:underline"
            >
              View All Events &rarr;
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 uppercase font-semibold">
                <tr>
                  <th className="px-6 py-3">Event Name</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3">FCFS Window</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {events.slice(0, 5).map(ev => (
                  <tr key={ev.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-4 font-semibold text-slate-900">
                      {ev.name}
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={ev.status} />
                    </td>
                    <td className="px-6 py-4 font-mono text-[11px]">
                      {formatIST(ev.fcfs_start_at)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Link
                        to={`/admin/registrations?eventId=${ev.id}`}
                        className="font-semibold text-[#2E3976] hover:underline"
                      >
                        Registrations &rarr;
                      </Link>
                    </td>
                  </tr>
                ))}
                {events.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-slate-400">
                      No events created yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
};
