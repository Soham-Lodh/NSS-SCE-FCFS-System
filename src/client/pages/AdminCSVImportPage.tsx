import React, { useState } from 'react';
import { api } from '../lib/api.ts';
import { AdminHeader } from '../components/AdminHeader.tsx';
import { CSVPreviewResult } from '../types/index.ts';
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle,
  AlertTriangle,
  XCircle,
  ArrowRight,
  Loader2
} from 'lucide-react';

interface AdminCSVImportPageProps {
  onLogout: () => void;
  username?: string;
}

export const AdminCSVImportPage: React.FC<AdminCSVImportPageProps> = ({ onLogout, username }) => {
  const [fileName, setFileName] = useState<string>('');
  const [fileContent, setFileContent] = useState<string>('');
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [preview, setPreview] = useState<CSVPreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [importing, setImporting] = useState<boolean>(false);
  const [importResult, setImportResult] = useState<{
    insertedCount: number;
    message: string;
  } | null>(null);

  const handleFile = (file: File) => {
    if (!file.name.endsWith('.csv')) {
      setError('Please upload a standard .csv file.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('File size exceeds the 10MB limit.');
      return;
    }

    setFileName(file.name);
    setError(null);
    setImportResult(null);

    const reader = new FileReader();
    reader.onload = async (e) => {
      const text = e.target?.result as string;
      setFileContent(text);
      await analyzeCSV(text);
    };
    reader.readAsText(file);
  };

  const analyzeCSV = async (content: string) => {
    try {
      setAnalyzing(true);
      setError(null);
      const res = await api.previewCSV(content);
      setPreview(res);
    } catch (err: any) {
      setError(err.message || 'Failed to parse and validate CSV file.');
      setPreview(null);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleCommit = async () => {
    if (!preview || preview.validNewRecords.length === 0) return;

    try {
      setImporting(true);
      setError(null);
      const res = await api.commitCSV(preview.validNewRecords);
      setImportResult(res);
      setPreview(null);
    } catch (err: any) {
      setError(err.message || 'Failed to commit import to master registry.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <AdminHeader onLogout={onLogout} username={username} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Title Bar */}
        <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
          <h2 className="text-xl sm:text-2xl font-bold text-[#2E3976]">
            Bulk Volunteer CSV Import
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Import official student volunteer rosters directly from university Google Sheets or CSV exports.
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-3">
            <XCircle className="w-5 h-5 text-[#E53624] shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {importResult && (
          <div className="p-6 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2">
            <div className="flex items-center gap-2 font-bold text-sm">
              <CheckCircle className="w-5 h-5 text-emerald-600" />
              <span>Import Completed Successfully</span>
            </div>
            <p className="text-xs text-emerald-800">{importResult.message}</p>
          </div>
        )}

        {/* Upload Box */}
        <div
          onDragOver={e => e.preventDefault()}
          onDrop={e => {
            e.preventDefault();
            if (e.dataTransfer.files?.[0]) handleFile(e.dataTransfer.files[0]);
          }}
          className="border-2 border-dashed border-slate-300 hover:border-[#2E3976] bg-white rounded-xl p-8 text-center transition-colors cursor-pointer"
          onClick={() => {
            const el = document.getElementById('csv-file-input');
            if (el) el.click();
          }}
        >
          <input
            id="csv-file-input"
            type="file"
            accept=".csv"
            className="hidden"
            onChange={e => {
              if (e.target.files?.[0]) handleFile(e.target.files[0]);
            }}
          />

          <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-3 text-slate-600">
            <UploadCloud className="w-6 h-6 text-[#2E3976]" />
          </div>

          <p className="text-sm font-bold text-slate-800">
            {fileName ? fileName : 'Click to select or drag & drop CSV file'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Supports CSV files up to 10MB. Columns: Name, Roll No, Email, Phone, Year, Gender, Domain, Project, Hostel Name, Hostel Email.
          </p>
        </div>

        {analyzing && (
          <div className="p-8 text-center bg-white rounded-xl border border-slate-200">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#2E3976] mb-2" />
            <p className="text-xs font-semibold text-slate-600">
              Validating headers, deduplicating against database, and verifying formats...
            </p>
          </div>
        )}

        {/* PREVIEW SUMMARY CARD */}
        {preview && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4 mb-4">
                <div>
                  <h3 className="text-base font-bold text-[#2E3976]">Pre-Import Data Breakdown</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Carefully review the parsed row states before committing.
                  </p>
                </div>

                <button
                  onClick={handleCommit}
                  disabled={importing || preview.validNewRecords.length === 0}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#2E3976] hover:bg-[#242d5e] text-white text-xs font-bold rounded-lg shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {importing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Writing {preview.validNewRecords.length} Records...</span>
                    </>
                  ) : (
                    <>
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Import {preview.validNewRecords.length} New Volunteers</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>

              {/* Statistics Chips */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                  <span className="text-slate-500 text-[11px] uppercase font-semibold">Total Rows</span>
                  <p className="text-lg font-bold text-slate-900">{preview.totalRows}</p>
                </div>
                <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-200">
                  <span className="text-emerald-700 text-[11px] uppercase font-semibold">New Records</span>
                  <p className="text-lg font-bold text-emerald-800">{preview.newRecordsCount}</p>
                </div>
                <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
                  <span className="text-blue-700 text-[11px] uppercase font-semibold">Already in DB</span>
                  <p className="text-lg font-bold text-[#2E3976]">{preview.alreadyExistsCount}</p>
                </div>
                <div className="bg-amber-50 p-3 rounded-lg border border-amber-200">
                  <span className="text-amber-700 text-[11px] uppercase font-semibold">File Duplicates</span>
                  <p className="text-lg font-bold text-amber-800">{preview.duplicatesInFileCount}</p>
                </div>
                <div className="bg-red-50 p-3 rounded-lg border border-red-200">
                  <span className="text-red-700 text-[11px] uppercase font-semibold">Invalid Rows</span>
                  <p className="text-lg font-bold text-[#E53624]">{preview.invalidCount}</p>
                </div>
              </div>
            </div>

            {/* Invalid rows detail */}
            {preview.invalidRows.length > 0 && (
              <div className="bg-white rounded-xl border border-red-200 p-6 shadow-xs">
                <div className="flex items-center gap-2 mb-3 text-[#E53624] font-bold text-xs">
                  <AlertTriangle className="w-4 h-4" />
                  <span>{preview.invalidRows.length} Rejected Rows (Will NOT be imported)</span>
                </div>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 text-xs font-mono">
                  {preview.invalidRows.map((inv, idx) => (
                    <div key={idx} className="py-2 flex justify-between items-start gap-4">
                      <span className="font-bold text-slate-800 shrink-0">Row {inv.rowNumber}:</span>
                      <span className="text-[#E53624] flex-1">{inv.reason}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Preview table */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h4 className="text-xs font-bold text-slate-700 uppercase">First 50 Rows Preview</h4>
              </div>
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-left text-xs text-slate-600">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 uppercase font-semibold sticky top-0">
                    <tr>
                      <th className="px-4 py-2.5">Row</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Name</th>
                      <th className="px-4 py-2.5">Roll No</th>
                      <th className="px-4 py-2.5">Email</th>
                      <th className="px-4 py-2.5">Phone</th>
                      <th className="px-4 py-2.5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {preview.previewRows.map(pr => (
                      <tr key={pr.rowNumber} className="hover:bg-slate-50">
                        <td className="px-4 py-2 font-mono font-bold text-slate-800">{pr.rowNumber}</td>
                        <td className="px-4 py-2">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${
                              pr.status === 'NEW'
                                ? 'bg-emerald-100 text-emerald-800'
                                : pr.status === 'ALREADY_EXISTS'
                                ? 'bg-blue-100 text-[#2E3976]'
                                : pr.status === 'DUPLICATE_IN_FILE'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-[#E53624]'
                            }`}
                          >
                            {pr.status}
                          </span>
                        </td>
                        <td className="px-4 py-2 font-medium text-slate-900">{pr.data.name || 'N/A'}</td>
                        <td className="px-4 py-2 font-mono">{pr.data.roll_no || 'N/A'}</td>
                        <td className="px-4 py-2 font-mono">{pr.data.email || 'N/A'}</td>
                        <td className="px-4 py-2 font-mono">{pr.data.phone || 'N/A'}</td>
                        <td className="px-4 py-2 text-[11px] text-slate-500">{pr.reason || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
