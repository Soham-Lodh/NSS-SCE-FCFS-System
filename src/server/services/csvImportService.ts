import Papa from 'papaparse';
import { db } from '../db/index.ts';
import { Volunteer } from '../db/schema.ts';
import {
  normalizePhoneNumber,
  isValidKiitEmail,
  validateHostelDetails,
  CORE_YEARS,
  CORE_GENDERS,
  CORE_DOMAINS,
  CORE_PROJECTS,
  MANDATORY_CSV_COLUMNS,
  normalizeCoreYear,
  normalizeCoreGender,
  normalizeCoreDomain,
  normalizeCoreProject
} from '../validation/schemas.ts';

export interface CSVRowPreview {
  rowNumber: number;
  data: Record<string, any>;
  status: 'NEW' | 'ALREADY_EXISTS' | 'DUPLICATE_IN_FILE' | 'INVALID';
  reason?: string;
}

export interface CSVValidationResult {
  totalRows: number;
  newRecordsCount: number;
  alreadyExistsCount: number;
  duplicatesInFileCount: number;
  invalidCount: number;
  previewRows: CSVRowPreview[];
  validNewRecords: Volunteer[];
  invalidRows: { rowNumber: number; reason: string; row: Record<string, any> }[];
}

export class CSVImportService {
  static normalizeHeader(header: string): string {
    const clean = header.trim().toLowerCase().replace(/[\s\-_]+/g, '');
    if (clean.includes('hostelemail')) return 'hostel_email';
    if (clean.includes('hostelname') || clean === 'hostel') return 'hostel_name';
    if (clean.includes('emailaddress') || clean === 'email' || clean === 'mail') return 'email';
    if (clean.includes('rollno') || clean.includes('rollnumber') || clean === 'roll') return 'roll_no';
    if (clean.includes('phoneno') || clean.includes('phonenumber') || clean === 'phone' || clean === 'contact') return 'phone';
    if (clean === 'name' || clean.includes('fullname')) return 'name';
    if (clean === 'year') return 'year';
    if (clean === 'gender') return 'gender';
    if (clean === 'domain') return 'domain';
    if (clean === 'project') return 'project';
    return header.trim().toLowerCase();
  }

  static async validateAndPreview(csvContent: string): Promise<CSVValidationResult> {
    // 1. Initial parse without header transform to verify exact mandatory columns
    const initialParse = Papa.parse<string[]>(csvContent, {
      header: false,
      preview: 1,
      skipEmptyLines: 'greedy'
    });

    if (initialParse.errors.length > 0 && (!initialParse.data || initialParse.data.length === 0)) {
      throw {
        statusCode: 400,
        code: 'INVALID_CSV',
        message: 'Could not parse CSV file: ' + (initialParse.errors[0]?.message || 'Unknown syntax error')
      };
    }

    const rawHeaders = (initialParse.data[0] || []).map(h => (h || '').trim());
    const normalizedHeadersMap = new Map<string, string>();
    for (const h of rawHeaders) {
      normalizedHeadersMap.set(this.normalizeHeader(h), h);
    }

    // Check all 10 mandatory columns
    for (const col of MANDATORY_CSV_COLUMNS) {
      const targetNormalizedKey = this.normalizeHeader(col);
      if (!normalizedHeadersMap.has(targetNormalizedKey)) {
        throw {
          statusCode: 400,
          code: 'REQUIRED_COLUMN_MISSING',
          message: `Required column missing: ${col}`
        };
      }
    }

    // 2. Full parse with transformed headers
    const parsed = Papa.parse<Record<string, string>>(csvContent, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: this.normalizeHeader
    });

    const rows = parsed.data;
    const totalRows = rows.length;

    const seenRollsInFile = new Set<string>();
    const seenEmailsInFile = new Set<string>();

    const rowRollNumbers: string[] = [];
    const rowEmails: string[] = [];

    // Pre-pass: collect roll numbers and emails to check with database
    for (const r of rows) {
      if (r.roll_no) rowRollNumbers.push(r.roll_no.trim());
      if (r.email) rowEmails.push(r.email.trim().toLowerCase());
    }

    // Query DB for existing roll numbers and emails
    const { rollNumbers: dbExistingRolls, emails: dbExistingEmails } =
      await db.findExistingVolunteers(rowRollNumbers, rowEmails);

    const previewRows: CSVRowPreview[] = [];
    const validNewRecords: Volunteer[] = [];
    const invalidRows: { rowNumber: number; reason: string; row: Record<string, any> }[] = [];

    let newCount = 0;
    let existsCount = 0;
    let dupInFileCount = 0;
    let invalidCount = 0;

    const now = new Date().toISOString();

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2; // header is line 1

      const name = (row.name || '').trim();
      const rawRoll = (row.roll_no || '').trim();
      const rawEmail = (row.email || '').trim().toLowerCase();
      const rawPhone = (row.phone || '').trim();
      const rawYear = (row.year || '').trim();
      const rawGender = (row.gender || '').trim();
      const rawDomain = (row.domain || '').trim();
      const rawProject = (row.project || '').trim();
      const hostelName = (row.hostel_name || '').trim();
      const hostelEmail = (row.hostel_email || '').trim();

      // 1. Mandatory presence check
      if (!name) {
        invalidCount++;
        invalidRows.push({ rowNumber: rowNum, reason: 'Name is missing', row });
        previewRows.push({ rowNumber: rowNum, data: row, status: 'INVALID', reason: 'Name is missing' });
        continue;
      }
      if (!rawRoll) {
        invalidCount++;
        invalidRows.push({ rowNumber: rowNum, reason: 'Roll No is missing', row });
        previewRows.push({ rowNumber: rowNum, data: row, status: 'INVALID', reason: 'Roll No is missing' });
        continue;
      }

      // 2. Email Address validation (must end with @kiit.ac.in)
      if (!isValidKiitEmail(rawEmail)) {
        invalidCount++;
        invalidRows.push({ rowNumber: rowNum, reason: 'Email Address must end with @kiit.ac.in', row });
        previewRows.push({ rowNumber: rowNum, data: row, status: 'INVALID', reason: 'Email Address must end with @kiit.ac.in' });
        continue;
      }

      // 3. Phone No validation
      const normalizedPhone = normalizePhoneNumber(rawPhone);
      if (!normalizedPhone) {
        invalidCount++;
        invalidRows.push({ rowNumber: rowNum, reason: 'Invalid Phone No format', row });
        previewRows.push({ rowNumber: rowNum, data: row, status: 'INVALID', reason: 'Invalid Phone No format' });
        continue;
      }

      // 4. Year dropdown validation (ONLY 2nd Year, 3rd Year, 4th Year)
      const validYear = normalizeCoreYear(rawYear);
      if (!validYear) {
        invalidCount++;
        invalidRows.push({ rowNumber: rowNum, reason: 'Year must be 2nd Year, 3rd Year, or 4th Year (1st Year not allowed)', row });
        previewRows.push({ rowNumber: rowNum, data: row, status: 'INVALID', reason: 'Year must be 2nd Year, 3rd Year, or 4th Year' });
        continue;
      }

      // 5. Gender dropdown validation (ONLY Male or Female)
      const validGender = normalizeCoreGender(rawGender);
      if (!validGender) {
        invalidCount++;
        invalidRows.push({ rowNumber: rowNum, reason: 'Gender must be Male or Female', row });
        previewRows.push({ rowNumber: rowNum, data: row, status: 'INVALID', reason: 'Gender must be Male or Female' });
        continue;
      }

      // 6. Domain dropdown validation
      const validDomain = normalizeCoreDomain(rawDomain);
      if (!validDomain) {
        invalidCount++;
        invalidRows.push({ rowNumber: rowNum, reason: 'Domain must be one of: ' + CORE_DOMAINS.join(', '), row });
        previewRows.push({ rowNumber: rowNum, data: row, status: 'INVALID', reason: 'Invalid Domain' });
        continue;
      }

      // 7. Project dropdown validation
      const validProject = normalizeCoreProject(rawProject);
      if (!validProject) {
        invalidCount++;
        invalidRows.push({ rowNumber: rowNum, reason: 'Project must be one of: ' + CORE_PROJECTS.join(', '), row });
        previewRows.push({ rowNumber: rowNum, data: row, status: 'INVALID', reason: 'Invalid Project name' });
        continue;
      }

      // 8. Hostel Name & Hostel Email validation
      if (!hostelName) {
        invalidCount++;
        invalidRows.push({ rowNumber: rowNum, reason: 'Hostel Name is compulsory (use NA for day scholar)', row });
        previewRows.push({ rowNumber: rowNum, data: row, status: 'INVALID', reason: 'Hostel Name is compulsory' });
        continue;
      }
      if (!hostelEmail) {
        invalidCount++;
        invalidRows.push({ rowNumber: rowNum, reason: 'Hostel Email is compulsory (use NA for day scholar)', row });
        previewRows.push({ rowNumber: rowNum, data: row, status: 'INVALID', reason: 'Hostel Email is compulsory' });
        continue;
      }
      const hostelCheck = validateHostelDetails(hostelName, hostelEmail);
      if (!hostelCheck.valid) {
        invalidCount++;
        invalidRows.push({ rowNumber: rowNum, reason: hostelCheck.reason || 'Invalid hostel info', row });
        previewRows.push({ rowNumber: rowNum, data: row, status: 'INVALID', reason: hostelCheck.reason });
        continue;
      }

      // 9. Duplicate in file check
      if (seenRollsInFile.has(rawRoll) || seenEmailsInFile.has(rawEmail)) {
        dupInFileCount++;
        previewRows.push({
          rowNumber: rowNum,
          data: row,
          status: 'DUPLICATE_IN_FILE',
          reason: 'Roll number or email appears multiple times in this CSV'
        });
        continue;
      }
      seenRollsInFile.add(rawRoll);
      seenEmailsInFile.add(rawEmail);

      // 10. Database existing check
      if (dbExistingRolls.has(rawRoll) || dbExistingEmails.has(rawEmail)) {
        existsCount++;
        previewRows.push({
          rowNumber: rowNum,
          data: row,
          status: 'ALREADY_EXISTS',
          reason: 'Volunteer details already exist in database'
        });
        continue;
      }

      // Clean, valid new record with ALL 10 core fields
      newCount++;
      const newVol: Volunteer = {
        id: rawRoll,
        name,
        roll_no: rawRoll,
        email: rawEmail,
        phone: normalizedPhone,
        year: validYear,
        gender: validGender,
        domain: validDomain,
        project: validProject,
        hostel_name: hostelName,
        hostel_email: hostelEmail,
        created_at: now,
        updated_at: now,
        deleted_at: null
      };

      validNewRecords.push(newVol);
      previewRows.push({
        rowNumber: rowNum,
        data: {
          name,
          roll_no: rawRoll,
          email: rawEmail,
          phone: normalizedPhone,
          year: validYear,
          gender: validGender,
          domain: validDomain,
          project: validProject,
          hostel_name: hostelName,
          hostel_email: hostelEmail
        },
        status: 'NEW'
      });
    }

    return {
      totalRows,
      newRecordsCount: newCount,
      alreadyExistsCount: existsCount,
      duplicatesInFileCount: dupInFileCount,
      invalidCount,
      previewRows: previewRows.slice(0, 100),
      validNewRecords,
      invalidRows: invalidRows.slice(0, 50)
    };
  }

  static async commitImport(validRecords: Volunteer[], adminUsername: string): Promise<number> {
    if (!validRecords || validRecords.length === 0) return 0;

    const count = await db.insertVolunteersBatch(validRecords);
    return count;
  }
}
