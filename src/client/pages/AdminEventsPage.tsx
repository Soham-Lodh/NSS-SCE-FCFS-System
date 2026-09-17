import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.ts';
import { AdminHeader } from '../components/AdminHeader.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { Modal } from '../components/Modal.tsx';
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
  Clock,
  AlertTriangle,
  CheckCircle2,
  X
} from 'lucide-react';

interface AdminEventsPageProps {
  onLogout: () => void;
  username?: string;
}

export const AdminEventsPage: React.FC<AdminEventsPageProps> = ({ onLogout, username }) => {
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [eventToDelete, setEventToDelete] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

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

  const confirmDelete = async () => {
    if (!eventToDelete) return;

    try {
      setDeleting(true);
      setModalError(null);
      await api.deleteEvent(eventToDelete.id);
      const deletedName = eventToDelete.name;
      setEventToDelete(null);
      await loadEvents();
      setNotification({
        type: 'success',
        message: `Event "${deletedName}" and all participant registration records were permanently deleted.`
      });
    } catch (err: any) {
      setModalError(err.message || 'Failed to delete event. Please try again.');
    } finally {
      setDeleting(false);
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

        {/* Global Notification Banner */}
        {notification && (
          <div
            className={`p-4 rounded-xl border flex items-center justify-between text-xs font-medium ${
              notification.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {notification.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{notification.message}</span>
            </div>
            <button
              onClick={() => setNotification(null)}
              className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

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
                      onClick={() => {
                        setModalError(null);
                        setEventToDelete({ id: event.id, name: event.name });
                      }}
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

      {/* Delete Event & Cascaded Records Confirmation Modal */}
      <Modal
        isOpen={!!eventToDelete}
        onClose={() => {
          if (!deleting) {
            setEventToDelete(null);
            setModalError(null);
          }
        }}
        title="Delete Event & Member Records"
        maxWidth="md"
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 bg-red-50 p-4 rounded-xl border border-red-200">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="text-xs text-red-900 space-y-1.5">
              <p className="font-bold text-sm text-red-950">
                Are you sure you want to delete this event?
              </p>
              <p>
                You are about to permanently delete{' '}
                <strong className="font-semibold text-red-950 underline">
                  "{eventToDelete?.name}"
                </strong>.
              </p>
              <div className="bg-white/80 p-2.5 rounded-lg border border-red-200 text-[11px] text-red-900 space-y-1 mt-1">
                <p className="font-semibold">This action will permanently delete:</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  <li>The event configuration and registration window</li>
                  <li>
                    <strong>All records of the members who registered or provided their name</strong> for this event
                  </li>
                  <li>All questionnaire responses, project targets, and custom fields</li>
                </ul>
              </div>
              <p className="text-[11px] text-red-700 font-medium pt-0.5">
                This action is irreversible and cannot be undone.
              </p>
            </div>
          </div>

          {modalError && (
            <div className="p-3 bg-red-100 border border-red-300 text-red-800 text-xs rounded-lg flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{modalError}</span>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setEventToDelete(null);
                setModalError(null);
              }}
              disabled={deleting}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmDelete}
              disabled={deleting}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {deleting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Deleting Event & Records...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Event & Records</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
