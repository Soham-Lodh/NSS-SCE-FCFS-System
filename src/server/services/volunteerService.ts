import { db } from '../db/index.ts';
import type { Volunteer } from '../db/schema.ts';
import {
  volunteerSchema,
  normalizePhoneNumber,
  normalizeCoreYear,
  normalizeCoreGender,
  normalizeCoreDomain,
  normalizeCoreProject,
  isValidKiitEmail,
  validateHostelDetails
} from '../validation/schemas.ts';

export class VolunteerService {
  static async getVolunteers(params: any) {
    return await db.getVolunteers(params);
  }

  static async getVolunteerById(id: string) {
    return await db.getVolunteerById(id);
  }

  // Public verification endpoint: roll_no AND email must match the same active record
  static async verifyVolunteer(rollNo: string, email: string) {
    if (!rollNo || !email) return null;
    const volunteer = await db.getVolunteerByRollAndEmail(rollNo, email);
    if (!volunteer || volunteer.deleted_at) return null;

    // Return ALL 10 core fields for form population
    return {
      id: volunteer.id,
      name: volunteer.name,
      roll_no: volunteer.roll_no,
      email: volunteer.email,
      phone: volunteer.phone,
      year: volunteer.year,
      gender: volunteer.gender,
      domain: volunteer.domain,
      project: volunteer.project,
      hostel_name: volunteer.hostel_name,
      hostel_email: volunteer.hostel_email
    };
  }

  static async createVolunteer(data: any, adminUsername: string) {
    // Validate with strict Zod schema enforcing all 10 core fields
    const validated = volunteerSchema.parse(data);

    const normalizedEmail = validated.email.trim().toLowerCase();
    const normalizedPhone = normalizePhoneNumber(validated.phone)!;
    const rollNo = validated.roll_no.trim();

    // Check existing
    const existing = await db.findExistingVolunteers([rollNo], [normalizedEmail]);
    if (existing.rollNumbers.has(rollNo) || existing.emails.has(normalizedEmail)) {
      throw {
        statusCode: 409,
        code: 'DUPLICATE_VOLUNTEER',
        message: 'Volunteer with this roll number or email already exists in database.'
      };
    }

    const now = new Date().toISOString();
    const volunteer: Volunteer = {
      id: rollNo,
      name: validated.name.trim(),
      roll_no: rollNo,
      email: normalizedEmail,
      phone: normalizedPhone,
      year: validated.year,
      gender: validated.gender,
      domain: validated.domain,
      project: validated.project,
      hostel_name: validated.hostel_name.trim(),
      hostel_email: validated.hostel_email.trim(),
      created_at: now,
      updated_at: now,
      deleted_at: null
    };

    await db.insertVolunteer(volunteer);
    return volunteer;
  }

  static async updateVolunteer(id: string, updates: any, adminUsername: string) {
    const current = await db.getVolunteerById(id);
    if (!current) {
      throw { statusCode: 404, code: 'NOT_FOUND', message: 'Volunteer not found.' };
    }

    // Merge and validate all 10 core fields
    const merged = {
      name: updates.name !== undefined ? updates.name : current.name,
      roll_no: updates.roll_no !== undefined ? updates.roll_no : current.roll_no,
      email: updates.email !== undefined ? updates.email : current.email,
      phone: updates.phone !== undefined ? updates.phone : current.phone,
      year: updates.year !== undefined ? updates.year : current.year,
      gender: updates.gender !== undefined ? updates.gender : current.gender,
      domain: updates.domain !== undefined ? updates.domain : current.domain,
      project: updates.project !== undefined ? updates.project : current.project,
      hostel_name: updates.hostel_name !== undefined ? updates.hostel_name : current.hostel_name,
      hostel_email: updates.hostel_email !== undefined ? updates.hostel_email : current.hostel_email
    };

    const validated = volunteerSchema.parse(merged);
    const normalizedEmail = validated.email.trim().toLowerCase();
    const rollNo = validated.roll_no.trim();

    // Check unique conflicts if roll or email changed
    if (rollNo !== current.roll_no || normalizedEmail !== current.email.toLowerCase()) {
      const check = await db.findExistingVolunteers(
        rollNo !== current.roll_no ? [rollNo] : [],
        normalizedEmail !== current.email.toLowerCase() ? [normalizedEmail] : []
      );
      if (check.rollNumbers.has(rollNo) || check.emails.has(normalizedEmail)) {
        throw {
          statusCode: 409,
          code: 'DUPLICATE_VOLUNTEER',
          message: 'Volunteer with this roll number or email already exists.'
        };
      }
    }

    const updated = await db.updateVolunteer(id, {
      name: validated.name.trim(),
      roll_no: rollNo,
      email: normalizedEmail,
      phone: normalizePhoneNumber(validated.phone)!,
      year: validated.year,
      gender: validated.gender,
      domain: validated.domain,
      project: validated.project,
      hostel_name: validated.hostel_name.trim(),
      hostel_email: validated.hostel_email.trim()
    });

    return updated;
  }

  static async archiveVolunteer(id: string, adminUsername: string) {
    const success = await db.archiveVolunteer(id);
    if (!success) {
      throw { statusCode: 404, code: 'NOT_FOUND', message: 'Volunteer not found or already archived.' };
    }
    return { success: true };
  }
}
