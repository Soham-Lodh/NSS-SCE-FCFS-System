import { db } from '../db/index.ts';
import type { Event, EventProjectTarget, EventCustomField } from '../db/schema.ts';
import { eventSchema } from '../validation/schemas.ts';

export class EventService {
  static async getEvents(includeArchived = false) {
    return await db.getEvents(includeArchived);
  }

  static async getEventById(id: string) {
    const event = await db.getEventById(id);
    if (!event) return null;

    const targets = await db.getEventTargets(id);
    const customFields = await db.getEventCustomFields(id);

    return {
      ...event,
      targets,
      customFields
    };
  }

  static async getActiveOrUpcomingEvent() {
    const event = await db.getActiveOrUpcomingEvent();
    if (!event) return null;

    const targets = await db.getEventTargets(event.id);
    const customFields = await db.getEventCustomFields(event.id);

    return {
      ...event,
      targets,
      customFields
    };
  }

  static async createEvent(data: any, adminUsername: string) {
    const validated = eventSchema.parse(data);
    const now = new Date().toISOString();
    const eventId = 'ev-' + Math.random().toString(36).substring(2, 11) + '-' + Date.now().toString(36);

    const event: Event = {
      id: eventId,
      name: validated.name.trim(),
      description: validated.description?.trim() || null,
      event_start_at: validated.event_start_at || null,
      fcfs_start_at: validated.fcfs_start_at,
      fcfs_end_at: validated.fcfs_end_at || null,
      status: 'UPCOMING', // dynamically calculated in queries
      created_at: now,
      updated_at: now,
      deleted_at: null
    };

    const targets: EventProjectTarget[] = (validated.targets || []).map((t, idx) => ({
      id: `tgt-${eventId}-${idx}`,
      event_id: eventId,
      project: t.project.trim(),
      year: t.year.trim(),
      target_count: t.target_count,
      created_at: now,
      updated_at: now
    }));

    const customFields: EventCustomField[] = (validated.customFields || []).map((f, idx) => ({
      id: `cf-${eventId}-${idx}`,
      event_id: eventId,
      label: f.label.trim(),
      field_key: f.field_key.trim(),
      field_type: f.field_type,
      required: Boolean(f.required),
      options: f.options || [],
      validation_regex: f.validation_regex?.trim() || null,
      display_order: f.display_order ?? idx,
      created_at: now,
      updated_at: now
    }));

    await db.createEvent(event, targets, customFields);
    return { ...event, targets, customFields };
  }

  static async updateEvent(id: string, data: any, adminUsername: string) {
    const current = await db.getEventById(id);
    if (!current) {
      throw { statusCode: 404, code: 'NOT_FOUND', message: 'Event not found.' };
    }

    const validated = eventSchema.parse(data);
    const now = new Date().toISOString();

    const targets: EventProjectTarget[] = (validated.targets || []).map((t, idx) => ({
      id: `tgt-${id}-${idx}`,
      event_id: id,
      project: t.project.trim(),
      year: t.year.trim(),
      target_count: t.target_count,
      created_at: now,
      updated_at: now
    }));

    const customFields: EventCustomField[] = (validated.customFields || []).map((f, idx) => ({
      id: `cf-${id}-${idx}`,
      event_id: id,
      label: f.label.trim(),
      field_key: f.field_key.trim(),
      field_type: f.field_type,
      required: Boolean(f.required),
      options: f.options || [],
      validation_regex: f.validation_regex?.trim() || null,
      display_order: f.display_order ?? idx,
      created_at: now,
      updated_at: now
    }));

    const updated = await db.updateEvent(
      id,
      {
        name: validated.name.trim(),
        description: validated.description?.trim() || null,
        event_start_at: validated.event_start_at || null,
        fcfs_start_at: validated.fcfs_start_at,
        fcfs_end_at: validated.fcfs_end_at || null
      },
      targets,
      customFields
    );

    return { ...updated, targets, customFields };
  }

  static async deleteEvent(id: string, adminUsername: string) {
    const success = await db.deleteEvent(id);
    if (!success) {
      throw { statusCode: 404, code: 'NOT_FOUND', message: 'Event not found.' };
    }
    return { success: true };
  }
}
