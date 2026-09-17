import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { api } from '../lib/api.ts';
import { AdminHeader } from '../components/AdminHeader.tsx';
import { toDateTimeLocal } from '../lib/date.ts';
import { CustomFieldType, EventProjectTarget, EventCustomField, CORE_PROJECTS, CORE_YEARS } from '../types/index.ts';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Save,
  AlertCircle,
  Loader2
} from 'lucide-react';

interface AdminEventCreatePageProps {
  onLogout: () => void;
  username?: string;
}

export const AdminEventCreatePage: React.FC<AdminEventCreatePageProps> = ({ onLogout, username }) => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);

  const [loading, setLoading] = useState<boolean>(isEditing);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Form Fields
  const [name, setName] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [eventStartAt, setEventStartAt] = useState<string>('');
  const [fcfsStartAt, setFcfsStartAt] = useState<string>('');
  const [fcfsEndAt, setFcfsEndAt] = useState<string>('');

  // Targets
  const [targets, setTargets] = useState<EventProjectTarget[]>([]);

  // Custom Fields
  const [customFields, setCustomFields] = useState<
    Array<{
      label: string;
      field_key: string;
      field_type: CustomFieldType;
      required: boolean;
      optionsString: string;
      validation_regex?: string;
    }>
  >([]);

  useEffect(() => {
    if (isEditing && id) {
      const eventId = id;
      async function loadEvent() {
        try {
          setLoading(true);
          const event = await api.getEvent(eventId);
          setName(event.name);
          setDescription(event.description || '');
          setEventStartAt(toDateTimeLocal(event.event_start_at));
          setFcfsStartAt(toDateTimeLocal(event.fcfs_start_at));
          setFcfsEndAt(toDateTimeLocal(event.fcfs_end_at));

          if (event.targets) {
            setTargets(
              event.targets.map((t: any) => ({
                project: t.project,
                year: t.year,
                target_count: t.target_count
              }))
            );
          }

          if (event.customFields) {
            setCustomFields(
              event.customFields.map((f: any) => ({
                label: f.label,
                field_key: f.field_key,
                field_type: f.field_type,
                required: f.required,
                optionsString: Array.isArray(f.options) ? f.options.join(', ') : '',
                validation_regex: f.validation_regex || ''
              }))
            );
          }
        } catch (err: any) {
          setError(err.message || 'Failed to load event details.');
        } finally {
          setLoading(false);
        }
      }
      loadEvent();
    } else {
      // Set default FCFS start to now, end to 2 hours later
      const now = new Date();
      const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000);
      setFcfsStartAt(toDateTimeLocal(now.toISOString()));
      setFcfsEndAt(toDateTimeLocal(inTwoHours.toISOString()));
    }
  }, [id, isEditing]);

  const addTarget = () => {
    setTargets([
      ...targets,
      { project: 'Nidaan', year: '2nd Year', target_count: 20 }
    ]);
  };

  const removeTarget = (index: number) => {
    setTargets(targets.filter((_, i) => i !== index));
  };

  const updateTarget = (index: number, field: keyof EventProjectTarget, value: any) => {
    const updated = [...targets];
    updated[index] = { ...updated[index], [field]: value };
    setTargets(updated);
  };

  const addCustomField = () => {
    setCustomFields([
      ...customFields,
      {
        label: 'T-Shirt Size',
        field_key: `field_${Date.now()}`,
        field_type: 'select',
        required: true,
        optionsString: 'S, M, L, XL, XXL'
      }
    ]);
  };

  const removeCustomField = (index: number) => {
    setCustomFields(customFields.filter((_, i) => i !== index));
  };

  const updateCustomField = (index: number, key: string, value: any) => {
    const updated = [...customFields];
    updated[index] = { ...updated[index], [key]: value };
    if (key === 'label' && (!updated[index].field_key || updated[index].field_key.startsWith('field_'))) {
      updated[index].field_key = value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    }
    setCustomFields(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Event Name is required.');
      return;
    }

    if (!fcfsStartAt) {
      setError('FCFS Start Time is required.');
      return;
    }

    if (fcfsEndAt && new Date(fcfsEndAt) <= new Date(fcfsStartAt)) {
      setError('FCFS End Time must be strictly after FCFS Start Time.');
      return;
    }

    const payload = {
      name: name.trim(),
      description: description.trim() || null,
      event_start_at: eventStartAt ? new Date(eventStartAt).toISOString() : null,
      fcfs_start_at: new Date(fcfsStartAt).toISOString(),
      fcfs_end_at: fcfsEndAt ? new Date(fcfsEndAt).toISOString() : null,
      targets: targets.map(t => ({
        project: t.project,
        year: t.year,
        target_count: Number(t.target_count) || 0
      })),
      customFields: customFields.map((f, idx) => ({
        label: f.label.trim(),
        field_key: f.field_key.trim(),
        field_type: f.field_type,
        required: f.required,
        options: f.optionsString
          ? f.optionsString.split(',').map(s => s.trim()).filter(Boolean)
          : [],
        validation_regex: f.validation_regex || null,
        display_order: idx
      }))
    };

    try {
      setSubmitting(true);
      if (isEditing && id) {
        await api.updateEvent(id, payload);
      } else {
        await api.createEvent(payload);
      }
      navigate('/admin/events');
    } catch (err: any) {
      setError(err.message || 'Failed to save event.');
    } finally {
      setSubmitting(false);
    }
  };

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

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <AdminHeader onLogout={onLogout} username={username} />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/events"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-white text-slate-600 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <h2 className="text-xl font-bold text-[#2E3976]">
            {isEditing ? 'Edit Event Configuration' : 'Create New FCFS Event'}
          </h2>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-[#E53624] shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* General Info */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-[#2E3976] border-b border-slate-100 pb-2">
              1. Event Details
            </h3>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Event Name <span className="text-[#E53624]">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={e => setName(e.target.value)}
                placeholder="e.g. Blood Donation Camp 2026"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Description / Volunteer Instructions
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Provide briefing details, reporting instructions, or dress code guidelines..."
                className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Actual Event Date & Time (Optional)
              </label>
              <input
                type="datetime-local"
                value={eventStartAt}
                onChange={e => setEventStartAt(e.target.value)}
                className="px-3.5 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976] bg-white"
              />
            </div>
          </div>

          {/* FCFS Window */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-[#2E3976] border-b border-slate-100 pb-2">
              2. FCFS Registration Window
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Registration Start Time <span className="text-[#E53624]">*</span>
                </label>
                <input
                  type="datetime-local"
                  required
                  value={fcfsStartAt}
                  onChange={e => setFcfsStartAt(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976] bg-white font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Registration End Time (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={fcfsEndAt}
                  onChange={e => setFcfsEndAt(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976] bg-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* Selection Targets */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h3 className="text-sm font-bold text-[#2E3976]">3. Project & Year Selection Targets</h3>
                <p className="text-[11px] text-slate-500">
                  Target counts guide admin selection review (does not cap registrations).
                </p>
              </div>
              <button
                type="button"
                onClick={addTarget}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-[#2E3976] text-xs font-bold rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Target</span>
              </button>
            </div>

            {targets.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-2">
                No specific target quotas defined.
              </p>
            ) : (
              <div className="space-y-3">
                {targets.map((tgt, idx) => (
                  <div key={idx} className="flex items-center gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
                    <div className="flex-1">
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">Project</label>
                      <select
                        value={tgt.project}
                        onChange={e => updateTarget(idx, 'project', e.target.value)}
                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                      >
                        {CORE_PROJECTS.map(p => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </div>

                    <div className="flex-1">
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">Year</label>
                      <select
                        value={tgt.year}
                        onChange={e => updateTarget(idx, 'year', e.target.value)}
                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                      >
                        {CORE_YEARS.map(y => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>

                    <div className="w-24">
                      <label className="block text-[10px] font-bold text-slate-500 mb-1">Target Count</label>
                      <input
                        type="number"
                        min="0"
                        value={tgt.target_count}
                        onChange={e => updateTarget(idx, 'target_count', parseInt(e.target.value, 10) || 0)}
                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white font-mono"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => removeTarget(idx)}
                      className="p-1.5 text-slate-400 hover:text-[#E53624] transition-colors mt-4"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Dynamic Custom Fields */}
          <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div>
                <h3 className="text-sm font-bold text-[#2E3976]">4. Custom Event Questionnaire Fields</h3>
                <p className="text-[11px] text-slate-500">
                  Add dynamic questionnaire fields for volunteers to answer upon registering.
                </p>
              </div>
              <button
                type="button"
                onClick={addCustomField}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-[#2E3976] text-xs font-bold rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Field</span>
              </button>
            </div>

            {customFields.length === 0 ? (
              <p className="text-xs text-slate-400 italic py-2">
                No custom questions added.
              </p>
            ) : (
              <div className="space-y-4">
                {customFields.map((f, idx) => (
                  <div key={idx} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-700">Question #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={() => removeCustomField(idx)}
                        className="text-slate-400 hover:text-[#E53624] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">Field Label</label>
                        <input
                          type="text"
                          required
                          value={f.label}
                          onChange={e => updateCustomField(idx, 'label', e.target.value)}
                          placeholder="e.g. Previous Blood Donation Date"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">Field Key</label>
                        <input
                          type="text"
                          required
                          value={f.field_key}
                          onChange={e => updateCustomField(idx, 'field_key', e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-mono"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">Input Type</label>
                        <select
                          value={f.field_type}
                          onChange={e => updateCustomField(idx, 'field_type', e.target.value)}
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                        >
                          <option value="text">Short Text</option>
                          <option value="textarea">Multi-line Text</option>
                          <option value="number">Number</option>
                          <option value="select">Dropdown Select</option>
                          <option value="checkbox">Yes/No Checkbox</option>
                          <option value="date">Date</option>
                        </select>
                      </div>
                    </div>

                    {f.field_type === 'select' && (
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-1">
                          Options (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={f.optionsString}
                          onChange={e => updateCustomField(idx, 'optionsString', e.target.value)}
                          placeholder="Option 1, Option 2, Option 3"
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                        />
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={f.required}
                          onChange={e => updateCustomField(idx, 'required', e.target.checked)}
                          className="w-3.5 h-3.5 rounded text-[#2E3976]"
                        />
                        <span className="font-semibold text-slate-700">Required Response</span>
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3">
            <Link
              to="/admin/events"
              className="px-5 py-2.5 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-100 transition-colors"
            >
              Cancel
            </Link>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#2E3976] hover:bg-[#242d5e] text-white text-xs font-bold rounded-lg shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Configuration...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>{isEditing ? 'Update Event' : 'Create Event'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
};
