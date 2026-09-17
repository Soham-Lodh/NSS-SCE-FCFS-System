import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.ts';
import { AdminHeader } from '../components/AdminHeader.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { formatIST } from '../lib/date.ts';
import { useDebounce } from '../hooks/useDebounce.ts';
import { AppEvent, Registration, CORE_PROJECTS, CORE_DOMAINS, CORE_YEARS } from '../types/index.ts';
import {
  Download,
  Search,
  CheckSquare,
  Square,
  CheckCircle2,
  Users,
  Loader2,
  FileSpreadsheet
} from 'lucide-react';

interface AdminRegistrationsPageProps {
  onLogout: () => void;
  username?: string;
}

export const AdminRegistrationsPage: React.FC<AdminRegistrationsPageProps> = ({ onLogout, username }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialEventId = searchParams.get('eventId') || '';

  const [events, setEvents] = useState<AppEvent[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>(initialEventId);
  const [currentEvent, setCurrentEvent] = useState<AppEvent | null>(null);

  // Registrations & Pagination
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [selectedCount, setSelectedCount] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [limit] = useState<number>(50);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);

  // Filters
  const [searchInput, setSearchInput] = useState<string>('');
  const debouncedSearch = useDebounce(searchInput, 300);
  const [projectFilter, setProjectFilter] = useState<string>('');
  const [yearFilter, setYearFilter] = useState<string>('');
  const [genderFilter, setGenderFilter] = useState<string>('');
  const [domainFilter, setDomainFilter] = useState<string>('');
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');

  // Export State
  const [exporting, setExporting] = useState<boolean>(false);

  // 1. Load Events
  useEffect(() => {
    async function loadEvents() {
      try {
        const evList = await api.getEvents();
        setEvents(evList);

        if (!selectedEventId && evList.length > 0) {
          // Prefer active or most recent event
          const active = evList.find((e: AppEvent) => e.status === 'ACTIVE') || evList[0];
          setSelectedEventId(active.id);
        }
      } catch (err) {
        console.error('Failed to load events:', err);
      }
    }
    loadEvents();
  }, [selectedEventId]);

  // Sync event query param
  useEffect(() => {
    if (selectedEventId) {
      setSearchParams({ eventId: selectedEventId });
      const ev = events.find(e => e.id === selectedEventId);
      if (ev) setCurrentEvent(ev);
    }
  }, [selectedEventId, events, setSearchParams]);

  // 2. Load Registrations
  const loadRegistrations = useCallback(async () => {
    if (!selectedEventId) return;

    try {
      setLoading(true);
      const res = await api.getRegistrations({
        eventId: selectedEventId,
        project: projectFilter,
        year: yearFilter,
        gender: genderFilter,
        domain: domainFilter,
        selected: selectedFilter === 'ALL' ? undefined : selectedFilter === 'TRUE',
        search: debouncedSearch,
        page,
        limit
      });

      setRegistrations(res.registrations);
      setTotal(res.total);
      setSelectedCount(res.selectedCount || 0);
      setTotalPages(res.totalPages);
    } catch (err) {
      console.error('Failed to load registrations:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedEventId, projectFilter, yearFilter, genderFilter, domainFilter, selectedFilter, debouncedSearch, page, limit]);

  useEffect(() => {
    loadRegistrations();
  }, [loadRegistrations]);

  // 3. Toggle Single Selection
  const handleToggleSelection = async (regId: string, currentStatus: boolean) => {
    const nextStatus = !currentStatus;

    // Optimistic UI update
    setRegistrations(prev =>
      prev.map(r => (r.id === regId ? { ...r, selected: nextStatus, status: nextStatus ? 'SELECTED' : 'REGISTERED' } : r))
    );
    setSelectedCount(prev => (nextStatus ? prev + 1 : Math.max(0, prev - 1)));

    try {
      await api.updateSelection(regId, nextStatus);
    } catch (err: any) {
      console.error('Failed to update selection:', err);
      // Revert on failure
      setRegistrations(prev =>
        prev.map(r => (r.id === regId ? { ...r, selected: currentStatus, status: currentStatus ? 'SELECTED' : 'REGISTERED' } : r))
      );
      setSelectedCount(prev => (currentStatus ? prev + 1 : Math.max(0, prev - 1)));
      alert(err.message || 'Failed to update selection');
    }
  };

  // 4. Bulk Selection
  const handleBulkSelectVisible = async (selected: boolean) => {
    const visibleIds = registrations.map(r => r.id);
    if (visibleIds.length === 0) return;

    // Optimistic UI
    setRegistrations(prev =>
      prev.map(r => ({ ...r, selected, status: selected ? 'SELECTED' : 'REGISTERED' }))
    );

    try {
      await api.bulkSelection(visibleIds, selected);
      loadRegistrations();
    } catch (err: any) {
      alert(err.message || 'Bulk selection failed');
      loadRegistrations();
    }
  };

  // 5. Export
  const handleExport = async (format: 'xlsx' | 'csv') => {
    if (!selectedEventId) return;

    try {
      setExporting(true);
      await api.exportData(selectedEventId, format, {
        project: projectFilter,
        year: yearFilter,
        gender: genderFilter,
        domain: domainFilter,
        selected: true,
        search: debouncedSearch
      });
    } catch (err: any) {
      alert(err.message || 'Export generation failed');
    } finally {
      setExporting(false);
    }
  };

  // Calculate target progress
  const targetProgress = (currentEvent?.targets || []).map(tgt => {
    // Count currently selected for this project + year in this event
    const registeredForTgt = registrations.filter(
      r => (r.volunteer.project || '').toLowerCase() === tgt.project.toLowerCase() && r.volunteer.year === tgt.year
    ).length;
    const selectedForTgt = registrations.filter(
      r => r.selected && (r.volunteer.project || '').toLowerCase() === tgt.project.toLowerCase() && r.volunteer.year === tgt.year
    ).length;

    const diff = tgt.target_count - selectedForTgt;

    return {
      ...tgt,
      registeredCount: registeredForTgt,
      selectedCount: selectedForTgt,
      diffText: diff > 0 ? `${diff} remaining` : diff === 0 ? 'Target met' : `Target exceeded by ${Math.abs(diff)}`
    };
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <AdminHeader onLogout={onLogout} username={username} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Top Event Selection & Export Header */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Select Event:</span>
              <select
                value={selectedEventId}
                onChange={e => {
                  setSelectedEventId(e.target.value);
                  setPage(1);
                }}
                className="text-base font-bold text-[#2E3976] border border-slate-300 rounded-lg px-3 py-1.5 bg-white focus:ring-2 focus:ring-[#2E3976]"
              >
                {events.map(ev => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name} ({ev.status})
                  </option>
                ))}
              </select>
            </div>
            {currentEvent && (
              <p className="text-xs text-slate-500">
                FCFS Window: {formatIST(currentEvent.fcfs_start_at)} — {formatIST(currentEvent.fcfs_end_at)}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => handleExport('xlsx')}
              disabled={exporting || registrations.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-lg shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
              title="Download Excel Workbook (Selected Volunteers Only)"
            >
              {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
              <span>Export Selected (XLSX)</span>
            </button>

            <button
              onClick={() => handleExport('csv')}
              disabled={exporting || registrations.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
              title="Download CSV (Selected Volunteers Only)"
            >
              <Download className="w-4 h-4 text-slate-500" />
              <span>Export Selected (CSV)</span>
            </button>
          </div>
        </div>

        {/* Target Progress Cards */}
        {targetProgress.length > 0 && (
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Project & Year Selection Targets
              </h3>
              <span className="text-[11px] text-slate-400">
                Note: Targets are organizational guidelines and do not cap selection.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {targetProgress.map((tp, idx) => (
                <div key={idx} className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-bold text-[#2E3976]">{tp.project}</span>
                    <span className="text-slate-500 text-[11px]">{tp.year}</span>
                  </div>
                  <div className="flex items-baseline justify-between mt-2">
                    <span className="text-lg font-bold text-slate-900">
                      {tp.selectedCount} / {tp.target_count}
                    </span>
                    <span
                      className={`text-[11px] font-semibold ${
                        tp.selectedCount >= tp.target_count
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {tp.diffText}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Filters and Search Bar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap gap-3 items-center justify-between">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search participant name, roll, email, or phone..."
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2E3976]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedFilter}
              onChange={e => {
                setSelectedFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white font-semibold"
            >
              <option value="ALL">All Status ({total})</option>
              <option value="TRUE">Selected Only ({selectedCount})</option>
              <option value="FALSE">Not Selected ({total - selectedCount})</option>
            </select>

            <select
              value={projectFilter}
              onChange={e => {
                setProjectFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
            >
              <option value="">All Projects</option>
              {CORE_PROJECTS.map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            <select
              value={domainFilter}
              onChange={e => {
                setDomainFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
            >
              <option value="">All Domains</option>
              {CORE_DOMAINS.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>

            <select
              value={yearFilter}
              onChange={e => {
                setYearFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
            >
              <option value="">All Years</option>
              {CORE_YEARS.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Bulk Action Strip */}
        <div className="flex items-center justify-between bg-slate-100 px-4 py-2 rounded-lg text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">Bulk Actions:</span>
            <button
              onClick={() => handleBulkSelectVisible(true)}
              className="px-2.5 py-1 rounded bg-white hover:bg-emerald-50 text-emerald-800 border border-slate-200 font-semibold cursor-pointer"
            >
              Select All Visible
            </button>
            <button
              onClick={() => handleBulkSelectVisible(false)}
              className="px-2.5 py-1 rounded bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold cursor-pointer"
            >
              Deselect All Visible
            </button>
          </div>

          <div className="font-semibold text-[#2E3976]">
            Total Selected: {selectedCount} / {total}
          </div>
        </div>

        {/* Registrations Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 uppercase font-semibold">
                <tr>
                  <th className="px-4 py-3 text-center w-12">Select</th>
                  <th className="px-4 py-3">FCFS Order / Submitted</th>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Participant Name</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Year</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Custom Answers</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-12 text-center text-slate-400">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#2E3976]" />
                      Loading registrations...
                    </td>
                  </tr>
                ) : registrations.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-6 py-12 text-center text-slate-400">
                      No registrations found for this event.
                    </td>
                  </tr>
                ) : (
                  registrations.map((reg, idx) => (
                    <tr
                      key={reg.id}
                      className={`hover:bg-slate-50 transition-colors ${
                        reg.selected ? 'bg-emerald-50/40' : ''
                      }`}
                    >
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleSelection(reg.id, reg.selected)}
                          className="p-1 rounded text-slate-600 hover:text-[#2E3976] cursor-pointer"
                          title={reg.selected ? 'Deselect Volunteer' : 'Select Volunteer'}
                        >
                          {reg.selected ? (
                            <CheckSquare className="w-5 h-5 text-emerald-600" />
                          ) : (
                            <Square className="w-5 h-5 text-slate-400 hover:text-slate-600" />
                          )}
                        </button>
                      </td>

                      <td className="px-4 py-3 font-mono text-[11px]">
                        <span className="font-bold text-slate-900 mr-1.5">
                          #{(page - 1) * limit + idx + 1}
                        </span>
                        <span className="text-slate-500">{formatIST(reg.submitted_at)}</span>
                      </td>

                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        {reg.volunteer.roll_no}
                      </td>

                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {reg.volunteer.name}
                      </td>

                      <td className="px-4 py-3 font-semibold text-[#2E3976]">
                        {reg.volunteer.project || 'General'}
                      </td>

                      <td className="px-4 py-3 font-medium">
                        {reg.volunteer.year}
                      </td>

                      <td className="px-4 py-3 font-mono text-slate-600">
                        {reg.volunteer.phone}
                      </td>

                      <td className="px-4 py-3 text-[11px] text-slate-500 max-w-[200px] truncate">
                        {reg.custom_data && Object.keys(reg.custom_data).length > 0
                          ? Object.entries(reg.custom_data)
                              .map(([k, v]) => `${k}: ${v}`)
                              .join('; ')
                          : '-'}
                      </td>

                      <td className="px-4 py-3">
                        <StatusBadge status={reg.selected ? 'SELECTED' : 'REGISTERED'} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
            <div>
              Showing {registrations.length} of {total} participants ({selectedCount} selected)
            </div>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage(p => p - 1)}
                className="px-2 py-1 rounded border border-slate-300 hover:bg-white disabled:opacity-40 transition-colors"
              >
                Previous
              </button>
              <span className="font-semibold">
                Page {page} of {Math.max(1, totalPages)}
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage(p => p + 1)}
                className="px-2 py-1 rounded border border-slate-300 hover:bg-white disabled:opacity-40 transition-colors"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
