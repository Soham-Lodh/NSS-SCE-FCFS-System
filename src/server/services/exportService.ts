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
    filters?: { project?: string; year?: string; domain?: string },
    adminUsername = 'admin'
  ): Promise<{ buffer: Buffer; filename: string; mimeType: string }> {
    const event = await db.getEventById(eventId);
    if (!event) {
      throw { statusCode: 404, code: 'NOT_FOUND', message: 'Event not found.' };
    }

    const customFields = await db.getEventCustomFields(eventId);
    const selectedRegistrations = await db.getSelectedRegistrationsForExport(eventId, filters);

    // Build ordered columns
    // 1. Master volunteer columns
    // 2. Custom fields in display order
    const rows = selectedRegistrations.map((reg: any) => {
      const v = reg.volunteer;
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
        'Hostel Email': sanitizeFormula(v.hostel_email || 'NA'),
        'Selection Status': reg.selected ? 'Selected' : 'Registered',
        'Registration Time': sanitizeFormula(reg.submitted_at)
      };

      // Add custom event fields in display order
      for (const cf of customFields) {
        const customVal = reg.custom_data?.[cf.field_key];
        row[cf.label] = sanitizeFormula(customVal !== undefined && customVal !== null ? customVal : '');
      }

      return row;
    });

    const cleanEventName = event.name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const today = new Date().toISOString().split('T')[0];
    const scopeTag = filters?.project ? `_${filters.project.replace(/[^a-zA-Z0-9]/g, '')}` : '';
    const yearTag = filters?.year ? `_${filters.year.replace(/[^a-zA-Z0-9]/g, '')}` : '';



    if (format === 'csv') {
      const csvString = Papa.unparse(rows);
      return {
        buffer: Buffer.from(csvString, 'utf-8'),
        filename: `NSS_${cleanEventName}${scopeTag}${yearTag}_Selected_${today}.csv`,
        mimeType: 'text/csv'
      };
    }

    // Default: XLSX
    const worksheet = XLSX.utils.json_to_sheet(rows);
    // Auto-fit column widths
    const colWidths = Object.keys(rows[0] || {}).map(key => ({
      wch: Math.max(key.length, 14)
    }));
    worksheet['!cols'] = colWidths;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Selected Participants');
    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'buffer' });

    return {
      buffer: excelBuffer,
      filename: `NSS_${cleanEventName}${scopeTag}${yearTag}_Selected_${today}.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    };
  }
}
