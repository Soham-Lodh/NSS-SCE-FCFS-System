import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api.ts';
import { AdminHeader } from '../components/AdminHeader.tsx';
import { Modal } from '../components/Modal.tsx';
import { useDebounce } from '../hooks/useDebounce.ts';
import { Volunteer, CORE_PROJECTS, CORE_DOMAINS, CORE_YEARS, CORE_GENDERS } from '../types/index.ts';
import {
  Search,
  Plus,
  Edit2,
  Archive,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle
} from 'lucide-react';

interface AdminVolunteersPageProps {
  onLogout: () => void;
  username?: string;
}

export const AdminVolunteersPage: React.FC<AdminVolunteersPageProps> = ({ onLogout, username }) => {
  const [volunteers, setVolunteers] = useState<Volunteer[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [limit] = useState<number>(50);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters
  const [searchInput, setSearchInput] = useState<string>('');
  const debouncedSearch = useDebounce(searchInput, 300);
  const [projectFilter, setProjectFilter] = useState<string>('');
  const [yearFilter, setYearFilter] = useState<string>('');
  const [genderFilter, setGenderFilter] = useState<string>('');
  const [domainFilter, setDomainFilter] = useState<string>('');

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [selectedVolunteer, setSelectedVolunteer] = useState<Volunteer | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    roll_no: '',
    email: '',
    phone: '',
    year: '2nd Year',
    gender: 'Male',
    domain: 'General Volunteering',
    project: 'Nidaan',
    hostel_name: 'NA',
    hostel_email: 'NA'
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [formSubmitting, setFormSubmitting] = useState<boolean>(false);

  const loadVolunteers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.getVolunteers({
        search: debouncedSearch,
        project: projectFilter,
        year: yearFilter,
        gender: genderFilter,
        domain: domainFilter,
        page,
        limit
      });
      setVolunteers(res.volunteers);
      setTotal(res.total);
      setTotalPages(res.totalPages);
    } catch (err: any) {
      console.error('Failed to load volunteers:', err);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, projectFilter, yearFilter, genderFilter, domainFilter, page, limit]);

  useEffect(() => {
    loadVolunteers();
  }, [loadVolunteers]);

  const handleOpenAdd = () => {
    setFormData({
      name: '',
      roll_no: '',
      email: '',
      phone: '+91',
      year: '2nd Year',
      gender: 'Male',
      domain: 'General Volunteering',
      project: 'Nidaan',
      hostel_name: 'NA',
      hostel_email: 'NA'
    });
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const handleOpenEdit = (v: Volunteer) => {
    setSelectedVolunteer(v);
    setFormData({
      name: v.name,
      roll_no: v.roll_no,
      email: v.email,
      phone: v.phone,
      year: v.year,
      gender: v.gender || 'Male',
      domain: v.domain || 'General Volunteering',
      project: v.project || 'Nidaan',
      hostel_name: v.hostel_name || 'NA',
      hostel_email: v.hostel_email || 'NA'
    });
    setFormError(null);
    setIsEditModalOpen(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSubmitting(true);

    try {
      await api.createVolunteer(formData);
      setIsAddModalOpen(false);
      loadVolunteers();
    } catch (err: any) {
      setFormError(err.message || 'Failed to add volunteer');
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVolunteer) return;
    setFormError(null);
    setFormSubmitting(true);

    try {
      await api.updateVolunteer(selectedVolunteer.id, formData);
      setIsEditModalOpen(false);
      loadVolunteers();
    } catch (err: any) {
      setFormError(err.message || 'Failed to update volunteer');
    } finally {
      setFormSubmitting(false);
    }
  };

  const [volunteerToArchive, setVolunteerToArchive] = useState<{ id: string; name: string } | null>(null);
  const [archiving, setArchiving] = useState<boolean>(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const confirmArchive = async () => {
    if (!volunteerToArchive) return;
    try {
      setArchiving(true);
      setArchiveError(null);
      await api.archiveVolunteer(volunteerToArchive.id);
      setVolunteerToArchive(null);
      loadVolunteers();
    } catch (err: any) {
      setArchiveError(err.message || 'Failed to archive volunteer');
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <AdminHeader onLogout={onLogout} username={username} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Title Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#2E3976]">
              Master Volunteer Database
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Authoritative list of eligible NSS SCE KIIT volunteers ({total} registered).
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleOpenAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2E3976] hover:bg-[#242d5e] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Volunteer</span>
            </button>
          </div>
        </div>

        {/* Filters and Search Bar */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap gap-3 items-center justify-between">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by name, roll no, email, or phone..."
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              className="w-full pl-9 pr-4 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2E3976]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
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

            <select
              value={genderFilter}
              onChange={e => {
                setGenderFilter(e.target.value);
                setPage(1);
              }}
              className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
            >
              <option value="">All Genders</option>
              {CORE_GENDERS.map(g => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 uppercase font-semibold">
                <tr>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">KIIT Email</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Year</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Hostel</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#2E3976]" />
                      Loading volunteers...
                    </td>
                  </tr>
                ) : volunteers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                      No volunteers match the specified criteria.
                    </td>
                  </tr>
                ) : (
                  volunteers.map(v => (
                    <tr key={v.id} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        {v.roll_no}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {v.name}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">
                        {v.email}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {v.phone}
                      </td>
                      <td className="px-4 py-3 font-medium">
                        {v.year}
                      </td>
                      <td className="px-4 py-3 font-semibold text-[#2E3976]">
                        {v.project || 'General'}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {v.hostel_name || 'NA'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleOpenEdit(v)}
                            className="p-1 rounded text-slate-500 hover:text-[#2E3976] hover:bg-slate-100 transition-colors"
                            title="Edit Volunteer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setArchiveError(null);
                              setVolunteerToArchive({ id: v.id, name: v.name });
                            }}
                            className="p-1 rounded text-slate-400 hover:text-[#E53624] hover:bg-red-50 transition-colors cursor-pointer"
                            title="Archive Volunteer"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                        </div>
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
              Showing {volunteers.length} of {total} volunteers
            </div>
            <div className="flex items-center gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage(p => p - 1)}
                className="p-1 rounded border border-slate-300 hover:bg-white disabled:opacity-40 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-semibold">
                Page {page} of {Math.max(1, totalPages)}
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage(p => p + 1)}
                className="p-1 rounded border border-slate-300 hover:bg-white disabled:opacity-40 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* ADD / EDIT VOLUNTEER MODAL */}
      <Modal
        isOpen={isAddModalOpen || isEditModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setIsEditModalOpen(false);
        }}
        title={isAddModalOpen ? 'Add Volunteer to Master Registry' : 'Edit Volunteer Details'}
      >
        <form
          onSubmit={isAddModalOpen ? handleCreateSubmit : handleEditSubmit}
          className="space-y-4"
        >
          {formError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#E53624] shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Full Name <span className="text-[#E53624]">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={e => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                KIIT Roll Number <span className="text-[#E53624]">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.roll_no}
                onChange={e => setFormData({ ...formData, roll_no: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976] focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                KIIT Email Address <span className="text-[#E53624]">*</span>
              </label>
              <input
                type="email"
                required
                value={formData.email}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
                placeholder="25155029@kiit.ac.in"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976] focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Phone Number <span className="text-[#E53624]">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.phone}
                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                placeholder="+91 7007194990"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976] focus:outline-none font-mono"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Academic Year <span className="text-[#E53624]">*</span>
              </label>
              <select
                value={formData.year}
                onChange={e => setFormData({ ...formData, year: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976] focus:outline-none bg-white"
              >
                {CORE_YEARS.map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Domain <span className="text-[#E53624]">*</span>
              </label>
              <select
                value={formData.domain}
                onChange={e => setFormData({ ...formData, domain: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976] focus:outline-none bg-white"
              >
                {CORE_DOMAINS.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Assigned Project <span className="text-[#E53624]">*</span>
              </label>
              <select
                value={formData.project}
                onChange={e => setFormData({ ...formData, project: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976] focus:outline-none bg-white"
              >
                {CORE_PROJECTS.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Gender <span className="text-[#E53624]">*</span>
              </label>
              <select
                value={formData.gender}
                onChange={e => setFormData({ ...formData, gender: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976] focus:outline-none bg-white"
              >
                {CORE_GENDERS.map(g => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Hostel Name (or NA for Day Scholar)
              </label>
              <input
                type="text"
                value={formData.hostel_name}
                onChange={e => setFormData({ ...formData, hostel_name: e.target.value })}
                placeholder="QC-21E or NA"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976] focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Hostel Email (or NA)
              </label>
              <input
                type="text"
                value={formData.hostel_email}
                onChange={e => setFormData({ ...formData, hostel_email: e.target.value })}
                placeholder="qc.21@kiit.ac.in or NA"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#2E3976] focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setIsAddModalOpen(false);
                setIsEditModalOpen(false);
              }}
              className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100 transition-colors"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={formSubmitting}
              className="px-5 py-2 bg-[#2E3976] text-white rounded-lg text-xs font-semibold hover:bg-[#242d5e] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {formSubmitting ? 'Saving...' : isAddModalOpen ? 'Add Volunteer' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ARCHIVE CONFIRMATION MODAL */}
      <Modal
        isOpen={!!volunteerToArchive}
        onClose={() => {
          if (!archiving) {
            setVolunteerToArchive(null);
            setArchiveError(null);
          }
        }}
        title="Archive Volunteer"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            Are you sure you want to archive volunteer{' '}
            <strong className="text-slate-900 font-semibold">"{volunteerToArchive?.name}"</strong>?
          </p>
          <p className="text-[11px] text-slate-500 bg-amber-50 border border-amber-200 p-2.5 rounded-lg text-amber-900">
            Historical registrations will remain preserved in the audit log, but the volunteer will be marked as inactive.
          </p>

          {archiveError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#E53624] shrink-0" />
              <span>{archiveError}</span>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex justify-end gap-2">
            <button
              type="button"
              disabled={archiving}
              onClick={() => {
                setVolunteerToArchive(null);
                setArchiveError(null);
              }}
              className="px-3.5 py-2 border border-slate-300 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={archiving}
              onClick={confirmArchive}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#E53624] hover:bg-red-700 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {archiving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Archiving...</span>
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5" />
                  <span>Archive Volunteer</span>
                </>
              )}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
