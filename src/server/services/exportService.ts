import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import { db } from '../db/index.ts';

// Formula injection protection: prefix strings starting with =, +, -, @ with '
function sanitizeFormula(val: any): string {
  if (val === null || val === undefined) return '';
  const str = String(val).trim();
  if (str.startsWith('=') || str.startsWith('+') || str.startsWith('-') || str.startsWith('@')) {
    return `'${str}`;
  }
  return str;
}

export class ExportService {
  static async exportSelected(
    eventId: string,
    format: 'xlsx' | 'csv',
    filters?: { project?: string; year?: string; domain?: string; gender?: string; search?: string },
    adminUsername = 'admin'
  ): Promise<{ buffer: Buffer; filename: string; mimeType: string }> {
    const event = await db.getEventById(eventId);
    if (!event) {
      throw { statusCode: 404, code: 'NOT_FOUND', message: 'Event not found.' };
    }

    const customFields = await db.getEventCustomFields(eventId);
    const rawRegistrations = await db.getSelectedRegistrationsForExport(eventId, filters);

    // Filter strictly selected volunteers only
    const selectedRegistrations = rawRegistrations.filter((reg: any) => reg.selected === true);

    // Helper to extract numeric year for sorting (e.g. "2nd Year" -> 2, "3rd Year" -> 3, "4th Year" -> 4)
    const extractYearNumber = (yearVal: any): number => {
      if (!yearVal) return 999;
      const str = String(yearVal).trim();
      const match = str.match(/\d+/);
      return match ? parseInt(match[0], 10) : 999;
    };

    // Sort order:
    // 1. Project name in sorted alphabetical order (e.g., Bandhutva before Riddhi)
    // 2. Year-wise sorted (e.g. Bandhutva 2nd year, Bandhutva 3rd year, Riddhi 2nd year, Riddhi 3rd year)
    // 3. Roll No (clean alphanumeric tie-breaker)
    selectedRegistrations.sort((a: any, b: any) => {
      const vA = a.volunteer || {};
      const vB = b.volunteer || {};

      // 1. Primary: Project name alphabetical order
      const projA = String(vA.project || '').trim();
      const projB = String(vB.project || '').trim();
      const projDiff = projA.localeCompare(projB, undefined, { sensitivity: 'base' });
      if (projDiff !== 0) return projDiff;

      // 2. Secondary: Year ascending
      const yearA = extractYearNumber(vA.year);
      const yearB = extractYearNumber(vB.year);
      if (yearA !== yearB) return yearA - yearB;

      // 3. Tertiary: Roll No
      const rollA = String(vA.roll_no || '').trim();
      const rollB = String(vB.roll_no || '').trim();
      return rollA.localeCompare(rollB, undefined, { numeric: true, sensitivity: 'base' });
    });

    // Build rows:
    // Include only volunteer details and custom fields.
    // Exclude any 'Selection Status' / 'Selected' column.
    // Exclude any 'Timestamp' / 'Registration Time' column.
    const rows = selectedRegistrations.map((reg: any) => {
      const v = reg.volunteer || {};
      const row: Record<string, any> = {
        'Email Address': sanitizeFormula(v.email),
        'Name': sanitizeFormula(v.name),
        'Roll No': sanitizeFormula(v.roll_no),
        'Phone No': sanitizeFormula(v.phone),
        'Year': sanitizeFormula(v.year),
        'Gender': sanitizeFormula(v.gender || ''),
        'Domain': sanitizeFormula(v.domain || ''),
        'Project': sanitizeFormula(v.project || ''),
        'Hostel Name': sanitizeFormula(v.hostel_name || 'NA'),
        'Hostel Email': sanitizeFormula(v.hostel_email || 'NA')
      };

      // Add custom event fields in display order (excluding any timestamp/status fields)
      for (const cf of customFields) {
        if (cf.field_key === 'submitted_at' || cf.field_key === 'selected' || cf.field_key === 'status') continue;
        const customVal = reg.custom_data?.[cf.field_key];
        row[cf.label] = sanitizeFormula(customVal !== undefined && customVal !== null ? customVal : '');
      }

      return row;
    });

    const cleanEventName = event.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const today = new Date().toISOString().split('T')[0];
    const scopeTag = filters?.project ? `_${filters.project.replace(/[^a-zA-Z0-9]/g, '')}` : '';
    const yearTag = filters?.year ? `_${filters.year.replace(/[^a-zA-Z0-9]/g, '')}` : '';

    const defaultHeaders = [
      'Email Address',
      'Name',
      'Roll No',
      'Phone No',
      'Year',
      'Gender',
      'Domain',
      'Project',
      'Hostel Name',
      'Hostel Email',
      ...customFields
        .filter(cf => cf.field_key !== 'submitted_at' && cf.field_key !== 'selected' && cf.field_key !== 'status')
        .map(cf => cf.label)
    ];

    if (format === 'csv') {
      const csvString = rows.length > 0
        ? Papa.unparse(rows)
        : Papa.unparse({ fields: defaultHeaders, data: [] });

      return {
        buffer: Buffer.from(csvString, 'utf-8'),
        filename: `NSS_${cleanEventName}${scopeTag}${yearTag}_Selected_${today}.csv`,
        mimeType: 'text/csv'
      };
    }

    // Default: XLSX
    const worksheet = rows.length > 0
      ? XLSX.utils.json_to_sheet(rows)
      : XLSX.utils.aoa_to_sheet([defaultHeaders]);

    // Auto-fit column widths
    const keys = rows.length > 0 ? Object.keys(rows[0]) : defaultHeaders;
    const colWidths = keys.map(key => ({
      wch: Math.max(key.length, 14)
    }));
    worksheet['!cols'] = colWidths;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Selected Volunteers');
    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' });

    return {
      buffer: excelBuffer,
      filename: `NSS_${cleanEventName}${scopeTag}${yearTag}_Selected_${today}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    };
  }
}
