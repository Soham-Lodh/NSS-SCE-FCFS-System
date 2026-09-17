export * from './volunteerConstants.ts';

export interface Volunteer {
  id: string;
  name: string;
  roll_no: string;
  email: string;
  phone: string;
  year: string;
  gender: string;
  domain: string;
  project: string;
  hostel_name: string;
  hostel_email: string;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export type EventStatus = 'UPCOMING' | 'ACTIVE' | 'CLOSED' | 'ARCHIVED';

export interface EventProjectTarget {
  id?: string;
  event_id?: string;
  project: string;
  year: string;
  target_count: number;
}

export type CustomFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'email'
  | 'phone'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'date';

export interface EventCustomField {
  id?: string;
  event_id?: string;
  label: string;
  field_key: string;
  field_type: CustomFieldType;
  required: boolean;
  options?: string[];
  validation_regex?: string | null;
  display_order?: number;
}

export interface AppEvent {
  id: string;
  name: string;
  description: string | null;
  event_start_at: string | null;
  fcfs_start_at: string;
  fcfs_end_at: string | null;
  status: EventStatus;
  created_at?: string;
  targets?: EventProjectTarget[];
  customFields?: EventCustomField[];
}

export interface Registration {
  id: string;
  event_id: string;
  volunteer_id: string;
  custom_data: Record<string, any>;
  status: 'REGISTERED' | 'SELECTED' | 'REJECTED' | 'WAITLISTED';
  selected: boolean;
  selected_at: string | null;
  selected_by: string | null;
  submitted_at: string;
  volunteer: Volunteer;
}

export interface CSVPreviewResult {
  totalRows: number;
  newRecordsCount: number;
  alreadyExistsCount: number;
  duplicatesInFileCount: number;
  invalidCount: number;
  previewRows: {
    rowNumber: number;
    data: Record<string, any>;
    status: 'NEW' | 'ALREADY_EXISTS' | 'DUPLICATE_IN_FILE' | 'INVALID';
    reason?: string;
  }[];
  validNewRecords: Volunteer[];
  invalidRows: { rowNumber: number; reason: string; row: Record<string, any> }[];
}

export interface DashboardStats {
  totalVolunteers: number;
  totalEvents: number;
  totalRegistrations: number;
  totalSelected: number;
}
