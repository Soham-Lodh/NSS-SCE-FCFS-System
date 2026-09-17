import { z } from 'zod';
import type { EventCustomField } from '../db/schema.ts';
import {
  CORE_YEARS,
  CORE_GENDERS,
  CORE_DOMAINS,
  CORE_PROJECTS,
  MANDATORY_CSV_COLUMNS
} from '../../client/types/volunteerConstants.ts';

export {
  CORE_YEARS,
  CORE_GENDERS,
  CORE_DOMAINS,
  CORE_PROJECTS,
  MANDATORY_CSV_COLUMNS
};

// 1. Email validation: case-insensitive, must end with @kiit.ac.in
export function isValidKiitEmail(email: string): boolean {
  if (!email || typeof email !== 'string') return false;
  const normalized = email.trim().toLowerCase();
  return normalized.endsWith('@kiit.ac.in') && normalized.indexOf('@') > 0;
}

// 2. Phone validation: accept +91 with space/dash or raw 10 digits
export function normalizePhoneNumber(phone: string): string | null {
  if (!phone || typeof phone !== 'string') return null;
  const cleaned = phone.replace(/[\s\-]/g, '');
  if (/^\+91[6-9]\d{9}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }
  if (/^91[6-9]\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return null;
}

// 3. Hostel validation:
// Day scholar: hostel_name = 'NA' and hostel_email = 'NA'
// Hosteller: hostel_name starts with 'KP' or 'QC' (e.g. KP-25I, QC-21E)
// hostel_email must end with @kiit.ac.in
export function validateHostelDetails(hostelName: string, hostelEmail: string): { valid: boolean; reason?: string } {
  const hName = (hostelName || '').trim();
  const hEmail = (hostelEmail || '').trim();

  // Day scholar check
  if (hName.toUpperCase() === 'NA') {
    if (hEmail.toUpperCase() !== 'NA') {
      return { valid: false, reason: 'For day scholars (hostel NA), Hostel Email must be NA' };
    }
    return { valid: true };
  }

  // Hostel resident check: name must start with KP or QC
  const upperHName = hName.toUpperCase();
  if (!upperHName.startsWith('KP') && !upperHName.startsWith('QC')) {
    return { valid: false, reason: 'Hostel Name must start with KP or QC (e.g. KP-25I, QC-21E) or be NA for day scholars' };
  }

  // For hosteller, Hostel Email must end with @kiit.ac.in
  if (!isValidKiitEmail(hEmail)) {
    return { valid: false, reason: 'For hostel residents, Hostel Email must end with @kiit.ac.in' };
  }

  return { valid: true };
}

// 4. Core Dropdown Normalization & Validation
export function normalizeCoreYear(year: string): string | null {
  if (!year) return null;
  const trimmed = year.trim();
  const found = CORE_YEARS.find(y => y.toLowerCase() === trimmed.toLowerCase());
  if (found) return found;
  if (trimmed === '2' || trimmed.toLowerCase() === '2nd') return '2nd Year';
  if (trimmed === '3' || trimmed.toLowerCase() === '3rd') return '3rd Year';
  if (trimmed === '4' || trimmed.toLowerCase() === '4th') return '4th Year';
  return null;
}

export function normalizeCoreGender(gender: string): string | null {
  if (!gender) return null;
  const trimmed = gender.trim();
  const found = CORE_GENDERS.find(g => g.toLowerCase() === trimmed.toLowerCase());
  return found || null;
}

export function normalizeCoreDomain(domain: string): string | null {
  if (!domain) return null;
  const trimmed = domain.trim();
  const found = CORE_DOMAINS.find(d => d.toLowerCase() === trimmed.toLowerCase());
  if (found) return found;
  const lower = trimmed.toLowerCase();
  if (lower.includes('graphic')) return 'Graphic Designing';
  if (lower.includes('photo')) return 'Photography';
  if (lower.includes('video')) return 'Video Editing';
  if (lower.includes('content') || lower.includes('write') || lower.includes('writing')) return 'Content Writing';
  if (lower.includes('general') || lower.includes('volunteer')) return 'General Volunteering';
  return null;
}

export function normalizeCoreProject(project: string): string | null {
  if (!project) return null;
  const trimmed = project.trim();
  const found = CORE_PROJECTS.find(p => p.toLowerCase() === trimmed.toLowerCase());
  return found || null;
}

// Zod schema for single volunteer creation / edit — ALL 10 CORE FIELDS MANDATORY
export const volunteerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  roll_no: z.string().min(4, 'Roll number is required').max(30),
  email: z.string().refine(isValidKiitEmail, {
    message: 'Email must be a valid @kiit.ac.in address'
  }),
  phone: z.string().refine(p => normalizePhoneNumber(p) !== null, {
    message: 'Invalid phone number format'
  }),
  year: z.enum(['2nd Year', '3rd Year', '4th Year']),
  gender: z.enum(['Male', 'Female']),
  domain: z.enum([
    'Video Editing',
    'General Volunteering',
    'Photography',
    'Content Writing',
    'Graphic Designing'
  ]),
  project: z.enum([
    'Bandhutva',
    'Dhara',
    'Nidaan',
    'Riddhi',
    'Sanyukt',
    'Sparsh',
    'Swet',
    'Udaan',
    'Urja'
  ]),
  hostel_name: z.string().min(1, 'Hostel Name is compulsory (use NA for day scholar)'),
  hostel_email: z.string().min(1, 'Hostel Email is compulsory (use NA for day scholar)')
}).refine(data => {
  const res = validateHostelDetails(data.hostel_name, data.hostel_email);
  return res.valid;
}, {
  message: 'Invalid hostel details (hostel must start with KP/QC or be NA; hostel email must be NA or @kiit.ac.in)',
  path: ['hostel_name']
});

// Zod schema for public verification
export const volunteerVerificationSchema = z.object({
  roll_no: z.string().min(1, 'Roll number is required'),
  email: z.string().refine(isValidKiitEmail, {
    message: 'Email must end with @kiit.ac.in'
  })
});

// Schema for registration submission: Must submit ALL 10 core fields + event custom fields
export const publicRegistrationSubmissionSchema = z.object({
  eventId: z.string().min(1, 'Event ID is required'),
  volunteerId: z.string().min(1, 'Volunteer ID is required'),
  // Submitted core details (ALL 10 COMPULSORY)
  name: z.string().min(1, 'Name is compulsory'),
  roll_no: z.string().min(1, 'Roll No is compulsory'),
  email: z.string().refine(isValidKiitEmail, { message: 'Email must end with @kiit.ac.in' }),
  phone: z.string().min(1, 'Phone No is compulsory'),
  year: z.enum(['2nd Year', '3rd Year', '4th Year']),
  gender: z.enum(['Male', 'Female']),
  domain: z.enum(['Video Editing', 'General Volunteering', 'Photography', 'Content Writing', 'Graphic Designing']),
  project: z.enum(['Bandhutva', 'Dhara', 'Nidaan', 'Riddhi', 'Sanyukt', 'Sparsh', 'Swet', 'Udaan', 'Urja']),
  hostel_name: z.string().min(1, 'Hostel Name is compulsory'),
  hostel_email: z.string().min(1, 'Hostel Email is compulsory'),
  customData: z.record(z.string(), z.any()).default({})
});

// Zod schema for event creation / update
export const eventSchema = z.object({
  name: z.string().min(3, 'Event name must be at least 3 characters'),
  description: z.string().optional().nullable(),
  event_start_at: z.string().optional().nullable(),
  fcfs_start_at: z.string().refine(s => !isNaN(Date.parse(s)), {
    message: 'Valid FCFS start date/time is required'
  }),
  fcfs_end_at: z.string().optional().nullable().refine(s => !s || !isNaN(Date.parse(s)), {
    message: 'Invalid FCFS end date/time'
  }),
  targets: z.array(z.object({
    project: z.string().min(1),
    year: z.string().min(1),
    target_count: z.number().int().nonnegative()
  })).default([]),
  customFields: z.array(z.object({
    label: z.string().min(1),
    field_key: z.string().min(1).regex(/^[a-z0-9_]+$/, 'Field key must be lowercase alphanumeric with underscores'),
    field_type: z.enum(['text', 'textarea', 'number', 'email', 'phone', 'select', 'radio', 'checkbox', 'date']),
    required: z.boolean().default(false),
    options: z.array(z.string()).optional(),
    validation_regex: z.string().optional().nullable(),
    display_order: z.number().int().default(0)
  })).default([])
}).refine(data => {
  if (data.fcfs_end_at) {
    return new Date(data.fcfs_start_at).getTime() < new Date(data.fcfs_end_at).getTime();
  }
  return true;
}, {
  message: 'FCFS start time must be before FCFS end time',
  path: ['fcfs_end_at']
});

// Helper to validate submitted custom fields against event custom field configuration
export function validateCustomData(
  submitted: Record<string, any>,
  config: EventCustomField[]
): { valid: boolean; errors: Record<string, string>; sanitized: Record<string, any> } {
  const errors: Record<string, string> = {};
  const sanitized: Record<string, any> = {};

  for (const field of config) {
    const val = submitted[field.field_key];

    // Check required
    if (field.required && (val === undefined || val === null || val === '')) {
      errors[field.field_key] = `${field.label} is required`;
      continue;
    }

    if (val === undefined || val === null || val === '') {
      sanitized[field.field_key] = null;
      continue;
    }

    // Check select/radio options
    if ((field.field_type === 'select' || field.field_type === 'radio') && field.options && field.options.length > 0) {
      if (!field.options.includes(String(val))) {
        errors[field.field_key] = `Invalid option for ${field.label}`;
        continue;
      }
    }

    // Check regex if provided
    if (field.validation_regex && typeof val === 'string') {
      try {
        const re = new RegExp(field.validation_regex);
        if (!re.test(val)) {
          errors[field.field_key] = `Invalid format for ${field.label}`;
          continue;
        }
      } catch {
        // Ignore bad server regex
      }
    }

    sanitized[field.field_key] = val;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized
  };
}
