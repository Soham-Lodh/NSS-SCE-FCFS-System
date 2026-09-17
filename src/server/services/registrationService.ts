import { db } from '../db/index.ts';
import { validateCustomData, normalizePhoneNumber } from '../validation/schemas.ts';

export class RegistrationService {
  static async register(
    eventId: string,
    volunteerId: string,
    rawCustomData: Record<string, any>,
    submittedCoreData?: Record<string, any>
  ) {
    // 1. Verify event exists
    const event = await db.getEventById(eventId);
    if (!event || event.deleted_at) {
      throw {
        statusCode: 404,
        code: 'EVENT_NOT_FOUND',
        message: 'The requested event does not exist.'
      };
    }

    // 2. Authoritative server-side time validation
    const now = new Date();
    const start = new Date(event.fcfs_start_at);
    const end = event.fcfs_end_at ? new Date(event.fcfs_end_at) : null;

    if (now < start) {
      throw {
        statusCode: 400,
        code: 'EVENT_NOT_ACTIVE',
        message: 'Registration has not opened yet.'
      };
    }

    if (end && now >= end) {
      throw {
        statusCode: 400,
        code: 'EVENT_CLOSED',
        message: 'Registration for this event has closed.'
      };
    }

    // 3. Verify authoritative volunteer in database
    const volunteer = await db.getVolunteerById(volunteerId);
    if (!volunteer || volunteer.deleted_at) {
      throw {
        statusCode: 404,
        code: 'VOLUNTEER_NOT_FOUND',
        message: 'Volunteer details could not be verified in NSS database.'
      };
    }

    // 4. USER SUBMISSION VALIDATION: Submitted core info must match stored volunteer record
    if (submittedCoreData) {
      const mismatches: string[] = [];

      const checkField = (
        fieldKey: string,
        submittedVal: any,
        storedVal: any,
        normalizeFn?: (val: any) => string
      ) => {
        const s = normalizeFn ? normalizeFn(submittedVal) : String(submittedVal || '').trim().toLowerCase();
        const d = normalizeFn ? normalizeFn(storedVal) : String(storedVal || '').trim().toLowerCase();
        if (s !== d) {
          mismatches.push(fieldKey);
        }
      };

      checkField('roll_no', submittedCoreData.roll_no, volunteer.roll_no);
      checkField('email', submittedCoreData.email, volunteer.email);
      checkField('name', submittedCoreData.name, volunteer.name);
      checkField(
        'phone',
        submittedCoreData.phone,
        volunteer.phone,
        v => normalizePhoneNumber(String(v || '')) || String(v || '').trim()
      );
      checkField('year', submittedCoreData.year, volunteer.year);
      checkField('gender', submittedCoreData.gender, volunteer.gender);
      checkField('domain', submittedCoreData.domain, volunteer.domain);
      checkField('project', submittedCoreData.project, volunteer.project);
      checkField('hostel_name', submittedCoreData.hostel_name, volunteer.hostel_name);
      checkField('hostel_email', submittedCoreData.hostel_email, volunteer.hostel_email);

      if (mismatches.length > 0) {
        throw {
          statusCode: 400,
          code: 'CORE_DATA_MISMATCH',
          message: 'Your submitted details do not match the NSS volunteer record.'
        };
      }
    }

    // 5. Retrieve event custom fields and validate against schema
    const customFields = await db.getEventCustomFields(eventId);
    const validation = validateCustomData(rawCustomData || {}, customFields);

    if (!validation.valid) {
      throw {
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Please complete all required fields correctly.',
        errors: validation.errors
      };
    }

    // 6. ATOMIC database execution enforcing UNIQUE(event_id, volunteer_id)
    // NEVER updates volunteer master database from public user input
    const result = await db.registerForEvent(eventId, volunteerId, validation.sanitized);

    if (!result.success || !result.registration) {
      if (result.code === 'ALREADY_REGISTERED') {
        throw {
          statusCode: 409,
          code: 'ALREADY_REGISTERED',
          message: 'You have already registered for this event.'
        };
      }
      throw {
        statusCode: 400,
        code: result.code || 'REGISTRATION_FAILED',
        message: result.message || 'Registration could not be completed.'
      };
    }

    return {
      registrationId: result.registration.id,
      eventName: event.name,
      participantName: volunteer.name,
      rollNo: volunteer.roll_no,
      email: volunteer.email,
      phone: volunteer.phone,
      year: volunteer.year,
      gender: volunteer.gender,
      domain: volunteer.domain,
      project: volunteer.project,
      hostelName: volunteer.hostel_name,
      hostelEmail: volunteer.hostel_email,
      submittedAt: result.registration.submitted_at
    };
  }

  static async getRegistrations(params: any) {
    return await db.getRegistrations(params);
  }

  static async updateSelection(id: string, selected: boolean, adminUsername: string) {
    const success = await db.updateRegistrationSelection(id, selected, adminUsername);
    if (!success) {
      throw { statusCode: 404, code: 'NOT_FOUND', message: 'Registration record not found.' };
    }
    return { success: true };
  }

  static async bulkSelection(ids: string[], selected: boolean, adminUsername: string) {
    const updatedCount = await db.bulkUpdateSelection(ids, selected, adminUsername);
    return { success: true, updatedCount };
  }
}
