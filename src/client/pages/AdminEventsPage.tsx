import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.ts';
import { AdminHeader } from '../components/AdminHeader.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { formatIST, formatISTDateOnly } from '../lib/date.ts';
import { AppEvent } from '../types/index.ts';
import {
  Calendar,
  Plus,
  Edit,
  Trash2,
  Users,
  CheckSquare,
  Loader2,
  Clock
} from 'lucide-react';

interface AdminEventsPageProps {
  onLogout: () => void;
  username?: string;
}

export const AdminEventsPage: React.FC<AdminEventsPageProps> = ({ onLogout, username }) => {
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const loadEvents = async () => {
    try {
      setLoading(true);
      const data = await api.getEvents();
      setEvents(data);
    } catch (err) {
      console.error('Failed to load events:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to PERMANENTLY DELETE event "${name}"?\n\nThis will permanently delete the event along with all its custom fields, targets, and participant registrations.`)) {
      return;
    }

    try {
      await api.deleteEvent(id);
      await loadEvents();
    } catch (err: any) {
      alert(err.message || 'Failed to delete event');
    }
  };

  const filteredEvents = events.filter(e => {
    if (statusFilter === 'ALL') return true;
    return e.status === statusFilter;
  });

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <AdminHeader onLogout={onLogout} username={username} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Title Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#2E3976]">
              Event Management & Windows
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Configure FCFS registration windows, custom participant questionnaires, and selection targets.
            </p>
          </div>

          <Link
            to="/admin/events/new"
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2E3976] hover:bg-[#242d5e] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Event</span>
          </Link>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {['ALL', 'ACTIVE', 'UPCOMING', 'CLOSED'].map(st => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#2E3976] text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        {/* Events List */}
        {loading ? (
          <div className="p-12 text-center bg-white rounded-xl border border-slate-200">
            <Loader2 className="w-8 h-8 text-[#2E3976] animate-spin mx-auto mb-2" />
            <p className="text-xs text-slate-500">Loading events...</p>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-xl border border-slate-200">
            <Calendar className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-700">No events found</p>
            <p className="text-xs text-slate-500 mt-1">
              There are no events matching the selected status filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredEvents.map(event => (
              <div
                key={event.id}
                className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <StatusBadge status={event.status} />
                    {event.event_start_at && (
                      <span className="text-[11px] text-slate-500 font-medium flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        Event: {formatISTDateOnly(event.event_start_at)}
                      </span>
                    )}
                  </div>

                  <h3 className="text-lg font-bold text-[#2E3976] mb-2">{event.name}</h3>

                  {event.description && (
                    <p className="text-xs text-slate-600 line-clamp-2 mb-4">
                      {event.description}
                    </p>
                  )}

                  <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1.5 border border-slate-100 font-mono">
                    <div className="flex items-center justify-between text-slate-700">
                      <span className="text-slate-500 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> FCFS Opens:
                      </span>
                      <span>{formatIST(event.fcfs_start_at)}</span>
                    </div>
                    {event.fcfs_end_at && (
                      <div className="flex items-center justify-between text-slate-700">
                        <span className="text-slate-500 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> FCFS Closes:
                        </span>
                        <span>{formatIST(event.fcfs_end_at)}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/admin/events/${event.id}/edit`}
                      className="p-1.5 rounded text-slate-600 hover:text-[#2E3976] hover:bg-slate-100 transition-colors"
                      title="Edit Event"
                    >
                      <Edit className="w-4 h-4" />
                    </Link>
                    <button
                      onClick={() => handleDelete(event.id, event.name)}
                      className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                      title="Delete Event"
                    >
                      <Trash2 className="w-4 h-4 text-red-500 hover:text-red-700" />
                    </button>
                  </div>

                  <Link
                    to={`/admin/registrations?eventId=${event.id}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#2E3976] hover:bg-[#242d5e] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                    <span>Manage Selection &rarr;</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
};
