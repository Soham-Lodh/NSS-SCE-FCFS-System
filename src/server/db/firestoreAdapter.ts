import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  getDocs,
  runTransaction,
  writeBatch
} from 'firebase/firestore';
import type {
  Volunteer,
  Event,
  EventProjectTarget,
  EventCustomField,
  Registration,
  RegistrationWithVolunteer,
  EventStatus
} from './schema.ts';

// Read configuration from firebase-applet-config.json
const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let firebaseConfig: any = {};
if (fs.existsSync(configPath)) {
  firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
}

const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const firestoreDb = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);

export class FirestoreAdapter {
  private db = firestoreDb;

  // Compute authoritative server-side event status
  private computeEventStatus(data: any): EventStatus {
    if (data.archived_at || data.archivedAt) return 'ARCHIVED';
    const now = new Date();
    const startStr = data.fcfs_start_at || data.fcfsStartAt;
    const endStr = data.fcfs_end_at || data.fcfsEndAt;

    if (!startStr) return 'UPCOMING';
    const start = new Date(startStr);
    const end = endStr ? new Date(endStr) : null;

    if (now < start) return 'UPCOMING';
    if (end && now >= end) return 'CLOSED';
    return 'ACTIVE';
  }

  // --- Volunteers ---
  async getVolunteers(params: {
    page?: number;
    limit?: number;
    search?: string;
    project?: string;
    year?: string;
    gender?: string;
    domain?: string;
    active?: boolean;
  } = {}) {
    const page = params.page || 1;
    const limit = params.limit || 50;

    const volCol = collection(this.db, 'volunteers');
    const snapshot = await getDocs(volCol);

    let list: Volunteer[] = [];
    snapshot.forEach(docSnap => {
      const d = docSnap.data() as any;
      list.push({
        id: docSnap.id,
        name: d.name || '',
        roll_no: d.roll_no || d.rollNo || docSnap.id,
        email: d.email || '',
        phone: d.phone || '',
        year: d.year || '',
        gender: d.gender || '',
        domain: d.domain || '',
        project: d.project || '',
        hostel_name: d.hostel_name || d.hostelName || '',
        hostel_email: d.hostel_email || d.hostelEmail || '',
        created_at: d.created_at || d.createdAt || new Date().toISOString(),
        updated_at: d.updated_at || d.updatedAt || new Date().toISOString(),
        deleted_at: d.deleted_at || null
      });
    });

    // Filter out deleted
    list = list.filter(v => !v.deleted_at);

    // Apply query filters
    if (params.project && params.project !== 'ALL') {
      list = list.filter(v => v.project === params.project);
    }
    if (params.year && params.year !== 'ALL') {
      list = list.filter(v => v.year === params.year);
    }
    if (params.gender && params.gender !== 'ALL') {
      list = list.filter(v => v.gender === params.gender);
    }
    if (params.domain && params.domain !== 'ALL') {
      list = list.filter(v => v.domain === params.domain);
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim().toLowerCase();
      list = list.filter(v =>
        (v.name && v.name.toLowerCase().includes(q)) ||
        (v.roll_no && v.roll_no.toLowerCase().includes(q)) ||
        (v.email && v.email.toLowerCase().includes(q))
      );
    }

    // Sort by name or roll number
    list.sort((a, b) => a.roll_no.localeCompare(b.roll_no));

    const total = list.length;
    const offset = (page - 1) * limit;
    const paginated = list.slice(offset, offset + limit);

    return {
      volunteers: paginated,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    };
  }

  async getVolunteerById(id: string): Promise<Volunteer | null> {
    const snap = await getDoc(doc(this.db, 'volunteers', id));
    if (!snap.exists()) return null;
    const d = snap.data() as any;
    return {
      id: snap.id,
      name: d.name || '',
      roll_no: d.roll_no || d.rollNo || snap.id,
      email: d.email || '',
      phone: d.phone || '',
      year: d.year || '',
      gender: d.gender || null,
      domain: d.domain || null,
      project: d.project || null,
      hostel_name: d.hostel_name || d.hostelName || null,
      hostel_email: d.hostel_email || d.hostelEmail || null,
      created_at: d.created_at || d.createdAt || new Date().toISOString(),
      updated_at: d.updated_at || d.updatedAt || new Date().toISOString(),
      deleted_at: d.deleted_at || null
    };
  }

  // Public verification endpoint: roll_no AND email must match the same active record
  async getVolunteerByRollAndEmail(rollNo: string, email: string): Promise<Volunteer | null> {
    const normRoll = rollNo.trim();
    const normEmail = email.trim().toLowerCase();

    // Check by doc ID first (since roll number is the document ID)
    const snap = await getDoc(doc(this.db, 'volunteers', normRoll));
    if (snap.exists()) {
      const d = snap.data() as any;
      if (!d.deleted_at && (d.email || '').trim().toLowerCase() === normEmail) {
        return {
          id: snap.id,
          name: d.name || '',
          roll_no: d.roll_no || d.rollNo || snap.id,
          email: d.email || '',
          phone: d.phone || '',
          year: d.year || '',
          gender: d.gender || null,
          domain: d.domain || null,
          project: d.project || null,
          hostel_name: d.hostel_name || d.hostelName || null,
          hostel_email: d.hostel_email || d.hostelEmail || null,
          created_at: d.created_at || d.createdAt || new Date().toISOString(),
          updated_at: d.updated_at || d.updatedAt || new Date().toISOString(),
          deleted_at: d.deleted_at || null
        };
      }
    }

    // Fallback query if roll number was stored with different casing or doc ID
    const q = query(
      collection(this.db, 'volunteers'),
      where('email', '==', normEmail)
    );
    const querySnap = await getDocs(q);
    for (const dSnap of querySnap.docs) {
      const d = dSnap.data() as any;
      if (
        !d.deleted_at &&
        (d.roll_no || d.rollNo || dSnap.id).trim().toLowerCase() === normRoll.toLowerCase()
      ) {
        return {
          id: dSnap.id,
          name: d.name || '',
          roll_no: d.roll_no || d.rollNo || dSnap.id,
          email: d.email || '',
          phone: d.phone || '',
          year: d.year || '',
          gender: d.gender || null,
          domain: d.domain || null,
          project: d.project || null,
          hostel_name: d.hostel_name || d.hostelName || null,
          hostel_email: d.hostel_email || d.hostelEmail || null,
          created_at: d.created_at || d.createdAt || new Date().toISOString(),
          updated_at: d.updated_at || d.updatedAt || new Date().toISOString(),
          deleted_at: d.deleted_at || null
        };
      }
    }

    return null;
  }

  async findExistingVolunteers(rollNumbers: string[], emails: string[]) {
    const existingRolls = new Set<string>();
    const existingEmails = new Set<string>();

    const rollSet = new Set(rollNumbers.map(r => r.trim()));
    const emailSet = new Set(emails.map(e => e.trim().toLowerCase()));

    // Fast check: check doc IDs for rolls
    for (const roll of rollSet) {
      if (!roll) continue;
      const snap = await getDoc(doc(this.db, 'volunteers', roll));
      if (snap.exists()) {
        const d = snap.data() as any;
        if (!d.deleted_at) {
          existingRolls.add(roll);
          if (d.email) {
            existingEmails.add(d.email.toLowerCase());
          }
        }
      }
    }

    // Also scan all volunteers to catch email collisions
    const allSnap = await getDocs(collection(this.db, 'volunteers'));
    allSnap.forEach(dSnap => {
      const d = dSnap.data() as any;
      if (!d.deleted_at) {
        const r = (d.roll_no || d.rollNo || dSnap.id).trim();
        const e = (d.email || '').trim().toLowerCase();
        if (rollSet.has(r)) existingRolls.add(r);
        if (emailSet.has(e)) existingEmails.add(e);
      }
    });

    return { rollNumbers: existingRolls, emails: existingEmails };
  }

  async createVolunteer(data: any, adminUsername = 'admin'): Promise<Volunteer> {
    const rollNo = (data.roll_no || data.rollNo).trim();
    const email = data.email.trim().toLowerCase();
    const now = new Date().toISOString();

    // Check roll
    const snap = await getDoc(doc(this.db, 'volunteers', rollNo));
    if (snap.exists()) {
      const d = snap.data() as any;
      if (!d.deleted_at) {
        throw { statusCode: 409, code: 'ALREADY_EXISTS', message: 'Volunteer with this Roll Number already exists.' };
      }
    }

    // Check email
    const emailQuery = query(collection(this.db, 'volunteers'), where('email', '==', email));
    const emailSnap = await getDocs(emailQuery);
    if (!emailSnap.empty) {
      const existing = emailSnap.docs.find(d => !(d.data() as any).deleted_at);
      if (existing) {
        throw { statusCode: 409, code: 'ALREADY_EXISTS', message: 'Volunteer with this Email already exists.' };
      }
    }

    const volunteerRecord = {
      name: data.name.trim(),
      rollNo,
      roll_no: rollNo,
      email,
      phone: data.phone.trim(),
      year: data.year.trim(),
      gender: data.gender || null,
      domain: data.domain || null,
      project: data.project || null,
      hostelName: data.hostel_name || data.hostelName || null,
      hostel_name: data.hostel_name || data.hostelName || null,
      hostelEmail: data.hostel_email || data.hostelEmail || null,
      hostel_email: data.hostel_email || data.hostelEmail || null,
      active: true,
      createdAt: now,
      created_at: now,
      updatedAt: now,
      updated_at: now,
      deleted_at: null
    };

    await setDoc(doc(this.db, 'volunteers', rollNo), volunteerRecord);

    return {
      id: rollNo,
      name: volunteerRecord.name,
      roll_no: rollNo,
      email,
      phone: volunteerRecord.phone,
      year: volunteerRecord.year,
      gender: volunteerRecord.gender,
      domain: volunteerRecord.domain,
      project: volunteerRecord.project,
      hostel_name: volunteerRecord.hostel_name,
      hostel_email: volunteerRecord.hostel_email,
      created_at: now,
      updated_at: now,
      deleted_at: null
    };
  }

  async insertVolunteer(volunteer: Volunteer): Promise<void> {
    const rollNo = volunteer.roll_no.trim();
    const docRef = doc(this.db, 'volunteers', rollNo);
    const now = new Date().toISOString();
    await setDoc(docRef, {
      name: volunteer.name,
      rollNo,
      roll_no: rollNo,
      email: volunteer.email.toLowerCase(),
      phone: volunteer.phone,
      year: volunteer.year,
      gender: volunteer.gender || null,
      domain: volunteer.domain || null,
      project: volunteer.project || null,
      hostelName: volunteer.hostel_name || null,
      hostel_name: volunteer.hostel_name || null,
      hostelEmail: volunteer.hostel_email || null,
      hostel_email: volunteer.hostel_email || null,
      active: true,
      createdAt: volunteer.created_at || now,
      created_at: volunteer.created_at || now,
      updatedAt: now,
      updated_at: now,
      deleted_at: null
    });
  }

  // Batched writes for CSV import (max 400 ops per batch)
  async bulkCreateVolunteers(volunteers: Volunteer[], adminUsername = 'admin'): Promise<number> {
    if (!volunteers.length) return 0;
    const chunkSize = 400;
    let count = 0;

    for (let i = 0; i < volunteers.length; i += chunkSize) {
      const chunk = volunteers.slice(i, i + chunkSize);
      const batch = writeBatch(this.db);
      const now = new Date().toISOString();

      for (const v of chunk) {
        const rollNo = v.roll_no.trim();
        const docRef = doc(this.db, 'volunteers', rollNo);
        batch.set(docRef, {
          name: v.name,
          rollNo,
          roll_no: rollNo,
          email: v.email.toLowerCase(),
          phone: v.phone,
          year: v.year,
          gender: v.gender,
          domain: v.domain,
          project: v.project,
          hostelName: v.hostel_name,
          hostel_name: v.hostel_name,
          hostelEmail: v.hostel_email,
          hostel_email: v.hostel_email,
          active: true,
          createdAt: v.created_at || now,
          created_at: v.created_at || now,
          updatedAt: now,
          updated_at: now,
          deleted_at: null
        });
        count++;
      }
      await batch.commit();
    }

    return count;
  }

  async insertVolunteersBatch(volunteers: Volunteer[]): Promise<number> {
    return await this.bulkCreateVolunteers(volunteers);
  }

  async updateVolunteer(id: string, data: Partial<Volunteer>): Promise<Volunteer | null> {
    const docRef = doc(this.db, 'volunteers', id);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;

    const now = new Date().toISOString();
    const updateData: any = {
      updatedAt: now,
      updated_at: now
    };
    if (data.name !== undefined) updateData.name = data.name;
    if (data.email !== undefined) updateData.email = data.email.toLowerCase();
    if (data.phone !== undefined) updateData.phone = data.phone;
    if (data.year !== undefined) updateData.year = data.year;
    if (data.gender !== undefined) updateData.gender = data.gender;
    if (data.domain !== undefined) updateData.domain = data.domain;
    if (data.project !== undefined) updateData.project = data.project;
    if (data.hostel_name !== undefined) {
      updateData.hostel_name = data.hostel_name;
      updateData.hostelName = data.hostel_name;
    }
    if (data.hostel_email !== undefined) {
      updateData.hostel_email = data.hostel_email;
      updateData.hostelEmail = data.hostel_email;
    }

    await updateDoc(docRef, updateData);
    return await this.getVolunteerById(id);
  }

  async archiveVolunteer(id: string): Promise<boolean> {
    return await this.deleteVolunteer(id);
  }

  async deleteVolunteer(id: string): Promise<boolean> {
    const docRef = doc(this.db, 'volunteers', id);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return false;
    await updateDoc(docRef, { deleted_at: new Date().toISOString() });
    return true;
  }

  // --- Events ---
  async getEvents(includeArchived = false): Promise<Event[]> {
    const snapshot = await getDocs(collection(this.db, 'events'));
    const events: Event[] = [];

    snapshot.forEach(docSnap => {
      const d = docSnap.data() as any;
      if (d.deleted_at) return;
      if (!includeArchived && (d.archived_at || d.archivedAt)) return;

      const dynamicStatus = this.computeEventStatus(d);

      events.push({
        id: docSnap.id,
        name: d.name || '',
        description: d.description || null,
        event_start_at: d.event_start_at || d.eventStartAt || null,
        fcfs_start_at: d.fcfs_start_at || d.fcfsStartAt || '',
        fcfs_end_at: d.fcfs_end_at || d.fcfsEndAt || null,
        status: dynamicStatus,
        created_at: d.created_at || d.createdAt || new Date().toISOString(),
        updated_at: d.updated_at || d.updatedAt || new Date().toISOString(),
        deleted_at: d.deleted_at || null
      });
    });

    events.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return events;
  }

  async getEventById(id: string): Promise<Event | null> {
    const snap = await getDoc(doc(this.db, 'events', id));
    if (!snap.exists()) return null;
    const d = snap.data() as any;
    if (d.deleted_at) return null;

    return {
      id: snap.id,
      name: d.name || '',
      description: d.description || null,
      event_start_at: d.event_start_at || d.eventStartAt || null,
      fcfs_start_at: d.fcfs_start_at || d.fcfsStartAt || '',
      fcfs_end_at: d.fcfs_end_at || d.fcfsEndAt || null,
      status: this.computeEventStatus(d),
      created_at: d.created_at || d.createdAt || new Date().toISOString(),
      updated_at: d.updated_at || d.updatedAt || new Date().toISOString(),
      deleted_at: d.deleted_at || null
    };
  }

  async getActiveOrUpcomingEvent(): Promise<Event | null> {
    const events = await this.getEvents(false);
    const active = events.find(e => e.status === 'ACTIVE');
    if (active) return active;
    const upcoming = events.filter(e => e.status === 'UPCOMING').sort((a, b) =>
      new Date(a.fcfs_start_at).getTime() - new Date(b.fcfs_start_at).getTime()
    );
    return upcoming[0] || null;
  }

  async createEvent(event: Event, targets: EventProjectTarget[] = [], customFields: EventCustomField[] = []): Promise<Event> {
    const now = new Date().toISOString();
    const eventRef = doc(this.db, 'events', event.id);

    await setDoc(eventRef, {
      name: event.name,
      description: event.description || null,
      eventStartAt: event.event_start_at || null,
      event_start_at: event.event_start_at || null,
      fcfsStartAt: event.fcfs_start_at,
      fcfs_start_at: event.fcfs_start_at,
      fcfsEndAt: event.fcfs_end_at || null,
      fcfs_end_at: event.fcfs_end_at || null,
      status: 'UPCOMING',
      createdAt: now,
      created_at: now,
      updatedAt: now,
      updated_at: now,
      deleted_at: null
    });

    // Save project targets
    if (targets && targets.length > 0) {
      await this.setEventTargets(event.id, targets);
    }

    // Save custom fields
    if (customFields && customFields.length > 0) {
      await this.setEventCustomFields(event.id, customFields);
    }

    return (await this.getEventById(event.id))!;
  }

  async updateEvent(
    id: string,
    data: Partial<Event>,
    targets?: EventProjectTarget[],
    customFields?: EventCustomField[]
  ): Promise<Event | null> {
    const docRef = doc(this.db, 'events', id);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return null;

    const now = new Date().toISOString();
    const updateData: any = {
      updatedAt: now,
      updated_at: now
    };
    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.event_start_at !== undefined) {
      updateData.event_start_at = data.event_start_at;
      updateData.eventStartAt = data.event_start_at;
    }
    if (data.fcfs_start_at !== undefined) {
      updateData.fcfs_start_at = data.fcfs_start_at;
      updateData.fcfsStartAt = data.fcfs_start_at;
    }
    if (data.fcfs_end_at !== undefined) {
      updateData.fcfs_end_at = data.fcfs_end_at;
      updateData.fcfsEndAt = data.fcfs_end_at;
    }

    await updateDoc(docRef, updateData);

    if (targets !== undefined) {
      await this.setEventTargets(id, targets);
    }
    if (customFields !== undefined) {
      await this.setEventCustomFields(id, customFields);
    }

    return await this.getEventById(id);
  }

  async deleteEvent(id: string): Promise<boolean> {
    const docRef = doc(this.db, 'events', id);
    const snap = await getDoc(docRef);
    const eventExists = snap.exists();

    // Collect all documents to delete deduplicated by document path
    const docsToDelete = new Map<string, any>();

    if (eventExists) {
      docsToDelete.set(docRef.path, docRef);
    }

    // 1. Delete related event project targets
    try {
      const tgtSnap1 = await getDocs(query(collection(this.db, 'eventProjectTargets'), where('eventId', '==', id)));
      tgtSnap1.forEach(d => docsToDelete.set(d.ref.path, d.ref));
    } catch (e) {
      console.warn('Error querying eventProjectTargets by eventId:', e);
    }
    try {
      const tgtSnap2 = await getDocs(query(collection(this.db, 'eventProjectTargets'), where('event_id', '==', id)));
      tgtSnap2.forEach(d => docsToDelete.set(d.ref.path, d.ref));
    } catch (e) {
      console.warn('Error querying eventProjectTargets by event_id:', e);
    }

    // 2. Delete related event custom fields
    try {
      const cfSnap1 = await getDocs(query(collection(this.db, 'eventCustomFields'), where('eventId', '==', id)));
      cfSnap1.forEach(d => docsToDelete.set(d.ref.path, d.ref));
    } catch (e) {
      console.warn('Error querying eventCustomFields by eventId:', e);
    }
    try {
      const cfSnap2 = await getDocs(query(collection(this.db, 'eventCustomFields'), where('event_id', '==', id)));
      cfSnap2.forEach(d => docsToDelete.set(d.ref.path, d.ref));
    } catch (e) {
      console.warn('Error querying eventCustomFields by event_id:', e);
    }

    // 3. Delete all related participant registrations (members who signed up for this event)
    try {
      const regSnap1 = await getDocs(query(collection(this.db, 'registrations'), where('eventId', '==', id)));
      regSnap1.forEach(d => docsToDelete.set(d.ref.path, d.ref));
    } catch (e) {
      console.warn('Error querying registrations by eventId:', e);
    }
    try {
      const regSnap2 = await getDocs(query(collection(this.db, 'registrations'), where('event_id', '==', id)));
      regSnap2.forEach(d => docsToDelete.set(d.ref.path, d.ref));
    } catch (e) {
      console.warn('Error querying registrations by event_id:', e);
    }

    // Comprehensive fallback: scan registrations collection for any document belonging to this event
    // (e.g. document ID starting with `${id}_` or matching eventId / event_id properties)
    try {
      const allRegsSnap = await getDocs(collection(this.db, 'registrations'));
      allRegsSnap.forEach(d => {
        const data = d.data() as any;
        if (
          d.id.startsWith(`${id}_`) ||
          data.eventId === id ||
          data.event_id === id
        ) {
          docsToDelete.set(d.ref.path, d.ref);
        }
      });
    } catch (e) {
      console.warn('Error scanning registrations collection:', e);
    }

    if (!eventExists && docsToDelete.size === 0) {
      return false;
    }

    // 4. Safely execute deletions in batches of 400 (under Firestore limit of 500)
    const allRefs = Array.from(docsToDelete.values());
    const CHUNK_SIZE = 400;
    for (let i = 0; i < allRefs.length; i += CHUNK_SIZE) {
      const batch = writeBatch(this.db);
      const chunk = allRefs.slice(i, i + CHUNK_SIZE);
      chunk.forEach(ref => batch.delete(ref));
      await batch.commit();
    }

    return true;
  }

  // --- Event Project Targets ---
  async getEventTargets(eventId: string): Promise<EventProjectTarget[]> {
    const q = query(
      collection(this.db, 'eventProjectTargets'),
      where('eventId', '==', eventId)
    );
    const snap = await getDocs(q);
    const targets: EventProjectTarget[] = [];
    snap.forEach(d => {
      const data = d.data() as any;
      targets.push({
        id: d.id,
        event_id: data.eventId || data.event_id,
        project: data.project,
        year: data.year,
        target_count: data.targetCount || data.target_count,
        created_at: data.createdAt || data.created_at,
        updated_at: data.updatedAt || data.updated_at
      });
    });
    return targets;
  }

  async setEventTargets(eventId: string, targets: EventProjectTarget[]): Promise<void> {
    const existing = await this.getEventTargets(eventId);
    const batch = writeBatch(this.db);
    for (const ex of existing) {
      batch.delete(doc(this.db, 'eventProjectTargets', ex.id));
    }
    const now = new Date().toISOString();
    for (const t of targets) {
      const docId = `${eventId}_${t.project}_${t.year}`.replace(/[\s\/#]/g, '_');
      const docRef = doc(this.db, 'eventProjectTargets', docId);
      batch.set(docRef, {
        eventId,
        event_id: eventId,
        project: t.project,
        year: t.year,
        targetCount: t.target_count,
        target_count: t.target_count,
        createdAt: now,
        created_at: now,
        updatedAt: now,
        updated_at: now
      });
    }
    await batch.commit();
  }

  // --- Event Custom Fields ---
  async getEventCustomFields(eventId: string): Promise<EventCustomField[]> {
    const q = query(
      collection(this.db, 'eventCustomFields'),
      where('eventId', '==', eventId)
    );
    const snap = await getDocs(q);
    const fields: EventCustomField[] = [];
    snap.forEach(d => {
      const data = d.data() as any;
      fields.push({
        id: d.id,
        event_id: data.eventId || data.event_id,
        label: data.label,
        field_key: data.fieldKey || data.field_key,
        field_type: data.fieldType || data.field_type,
        required: Boolean(data.required),
        options: data.options || [],
        validation_regex: data.validationRegex || data.validation_regex || null,
        display_order: data.displayOrder || data.display_order || 0,
        created_at: data.createdAt || data.created_at,
        updated_at: data.updatedAt || data.updated_at
      });
    });
    fields.sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0));
    return fields;
  }

  async setEventCustomFields(eventId: string, fields: EventCustomField[]): Promise<void> {
    const existing = await this.getEventCustomFields(eventId);
    const batch = writeBatch(this.db);
    for (const ex of existing) {
      batch.delete(doc(this.db, 'eventCustomFields', ex.id));
    }
    const now = new Date().toISOString();
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      const docId = `${eventId}_${f.field_key}`.replace(/[\s\/#]/g, '_');
      const docRef = doc(this.db, 'eventCustomFields', docId);
      batch.set(docRef, {
        eventId,
        event_id: eventId,
        label: f.label,
        fieldKey: f.field_key,
        field_key: f.field_key,
        fieldType: f.field_type,
        field_type: f.field_type,
        required: f.required,
        options: f.options || [],
        validationRegex: f.validation_regex || null,
        validation_regex: f.validation_regex || null,
        displayOrder: f.display_order ?? i,
        display_order: f.display_order ?? i,
        createdAt: now,
        created_at: now,
        updatedAt: now,
        updated_at: now
      });
    }
    await batch.commit();
  }

  // --- Registrations ---
  // Atomic FCFS transaction with deterministic document ID {eventId}_{volunteerId}
  async registerForEvent(
    eventId: string,
    volunteerId: string,
    customData: Record<string, any>
  ): Promise<{ success: boolean; registration?: Registration; code?: string; message?: string }> {
    const registrationDocId = `${eventId}_${volunteerId}`;
    const regDocRef = doc(this.db, 'registrations', registrationDocId);
    const eventDocRef = doc(this.db, 'events', eventId);
    const volDocRef = doc(this.db, 'volunteers', volunteerId);

    try {
      const result = await runTransaction(this.db, async (tx) => {
        // 1. Transactionally read registration document
        const regSnap = await tx.get(regDocRef);
        if (regSnap.exists()) {
          return {
            success: false,
            code: 'ALREADY_REGISTERED',
            message: 'You have already registered for this event.'
          };
        }

        // 2. Authoritative event verification
        const eventSnap = await tx.get(eventDocRef);
        if (!eventSnap.exists()) {
          return {
            success: false,
            code: 'EVENT_NOT_FOUND',
            message: 'The requested event does not exist.'
          };
        }
        const eventData = eventSnap.data() as any;
        if (eventData.deleted_at) {
          return {
            success: false,
            code: 'EVENT_NOT_FOUND',
            message: 'The requested event has been deleted.'
          };
        }

        const now = new Date();
        const startStr = eventData.fcfs_start_at || eventData.fcfsStartAt;
        const endStr = eventData.fcfs_end_at || eventData.fcfsEndAt;
        const start = new Date(startStr);
        const end = endStr ? new Date(endStr) : null;

        if (now < start) {
          return {
            success: false,
            code: 'EVENT_NOT_ACTIVE',
            message: 'Registration has not opened yet.'
          };
        }
        if (end && now >= end) {
          return {
            success: false,
            code: 'EVENT_CLOSED',
            message: 'Registration for this event has closed.'
          };
        }

        // 3. Verify volunteer document
        const volSnap = await tx.get(volDocRef);
        if (!volSnap.exists()) {
          return {
            success: false,
            code: 'VOLUNTEER_NOT_FOUND',
            message: 'Volunteer details could not be verified in database.'
          };
        }
        const volData = volSnap.data() as any;
        if (volData.deleted_at) {
          return {
            success: false,
            code: 'VOLUNTEER_NOT_FOUND',
            message: 'Volunteer account is no longer active.'
          };
        }

        // 4. Create registration record atomically
        const nowIso = now.toISOString();
        const newRecord: Registration = {
          id: registrationDocId,
          event_id: eventId,
          volunteer_id: volunteerId,
          custom_data: customData || {},
          status: 'REGISTERED',
          selected: false,
          selected_at: null,
          selected_by: null,
          submitted_at: nowIso,
          updated_at: nowIso
        };

        tx.set(regDocRef, {
          eventId,
          event_id: eventId,
          volunteerId,
          volunteer_id: volunteerId,
          submittedAt: nowIso,
          submitted_at: nowIso,
          status: 'REGISTERED',
          selected: false,
          selectedAt: null,
          selected_at: null,
          selectedBy: null,
          selected_by: null,
          customData: customData || {},
          custom_data: customData || {},
          updatedAt: nowIso,
          updated_at: nowIso
        });

        return {
          success: true,
          registration: newRecord
        };
      });

      return result;
    } catch (err: any) {
      console.error('Registration transaction error:', err);
      return {
        success: false,
        code: 'TRANSACTION_ERROR',
        message: err.message || 'An error occurred during registration.'
      };
    }
  }

  async getRegistration(eventId: string, volunteerId: string): Promise<Registration | null> {
    const docId = `${eventId}_${volunteerId}`;
    const snap = await getDoc(doc(this.db, 'registrations', docId));
    if (!snap.exists()) return null;
    const d = snap.data() as any;
    return {
      id: snap.id,
      event_id: d.eventId || d.event_id,
      volunteer_id: d.volunteerId || d.volunteer_id,
      custom_data: d.customData || d.custom_data || {},
      status: d.status || 'REGISTERED',
      selected: Boolean(d.selected),
      selected_at: d.selectedAt || d.selected_at || null,
      selected_by: d.selectedBy || d.selected_by || null,
      submitted_at: d.submittedAt || d.submitted_at,
      updated_at: d.updatedAt || d.updated_at
    };
  }

  async getRegistrations(params: {
    eventId?: string;
    project?: string;
    year?: string;
    gender?: string;
    domain?: string;
    selected?: boolean;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  } = {}) {
    const page = params.page || 1;
    const limit = params.limit || 50;

    let qRef: any = collection(this.db, 'registrations');
    if (params.eventId) {
      qRef = query(qRef, where('eventId', '==', params.eventId));
    }

    const regSnap = await getDocs(qRef);
    const rawList: Registration[] = [];
    regSnap.forEach(d => {
      const data = d.data() as any;
      rawList.push({
        id: d.id,
        event_id: data.eventId || data.event_id,
        volunteer_id: data.volunteerId || data.volunteer_id,
        custom_data: data.customData || data.custom_data || {},
        status: data.status || 'REGISTERED',
        selected: Boolean(data.selected),
        selected_at: data.selectedAt || data.selected_at || null,
        selected_by: data.selectedBy || data.selected_by || null,
        submitted_at: data.submittedAt || data.submitted_at,
        updated_at: data.updatedAt || data.updated_at
      });
    });

    // Fetch volunteers
    const volunteerIds = Array.from(new Set(rawList.map(r => r.volunteer_id)));
    const volunteersMap = new Map<string, Volunteer>();

    for (const vId of volunteerIds) {
      const v = await this.getVolunteerById(vId);
      if (v) volunteersMap.set(vId, v);
    }

    let joined: RegistrationWithVolunteer[] = [];
    for (const r of rawList) {
      const vol = volunteersMap.get(r.volunteer_id);
      if (vol && !vol.deleted_at) {
        joined.push({
          ...r,
          volunteer: vol
        });
      }
    }

    // Filters
    if (params.project && params.project !== 'ALL') {
      joined = joined.filter(r => r.volunteer.project === params.project);
    }
    if (params.year && params.year !== 'ALL') {
      joined = joined.filter(r => r.volunteer.year === params.year);
    }
    if (params.gender && params.gender !== 'ALL') {
      joined = joined.filter(r => r.volunteer.gender === params.gender);
    }
    if (params.domain && params.domain !== 'ALL') {
      joined = joined.filter(r => r.volunteer.domain === params.domain);
    }
    if (params.selected !== undefined) {
      joined = joined.filter(r => r.selected === params.selected);
    }
    if (params.status && params.status !== 'ALL') {
      joined = joined.filter(r => r.status === params.status);
    }
    if (params.search && params.search.trim()) {
      const s = params.search.trim().toLowerCase();
      joined = joined.filter(r =>
        (r.volunteer.name && r.volunteer.name.toLowerCase().includes(s)) ||
        (r.volunteer.roll_no && r.volunteer.roll_no.toLowerCase().includes(s)) ||
        (r.volunteer.email && r.volunteer.email.toLowerCase().includes(s))
      );
    }

    // FCFS sort by submitted_at ASC
    joined.sort((a, b) => new Date(a.submitted_at).getTime() - new Date(b.submitted_at).getTime());

    const total = joined.length;
    const offset = (page - 1) * limit;
    const paginated = joined.slice(offset, offset + limit);

    return {
      registrations: paginated,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1
    };
  }

  // Targeted document updates for selection (does not replace whole list)
  async updateRegistrationSelection(registrationId: string, selected: boolean, adminUsername: string): Promise<boolean> {
    const docRef = doc(this.db, 'registrations', registrationId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return false;

    const now = new Date().toISOString();
    await updateDoc(docRef, {
      selected,
      selectedAt: selected ? now : null,
      selected_at: selected ? now : null,
      selectedBy: selected ? adminUsername : null,
      selected_by: selected ? adminUsername : null,
      status: selected ? 'SELECTED' : 'REGISTERED',
      updatedAt: now,
      updated_at: now
    });

    return true;
  }

  async bulkUpdateSelection(ids: string[], selected: boolean, adminUsername: string): Promise<number> {
    if (!ids.length) return 0;
    const batch = writeBatch(this.db);
    const now = new Date().toISOString();
    let count = 0;

    for (const id of ids) {
      const docRef = doc(this.db, 'registrations', id);
      batch.update(docRef, {
        selected,
        selectedAt: selected ? now : null,
        selected_at: selected ? now : null,
        selectedBy: selected ? adminUsername : null,
        selected_by: selected ? adminUsername : null,
        status: selected ? 'SELECTED' : 'REGISTERED',
        updatedAt: now,
        updated_at: now
      });
      count++;
    }

    await batch.commit();
    return count;
  }

  async updateRegistrationStatus(registrationId: string, status: any, adminUsername: string): Promise<boolean> {
    const docRef = doc(this.db, 'registrations', registrationId);
    const snap = await getDoc(docRef);
    if (!snap.exists()) return false;

    const now = new Date().toISOString();
    const isSelected = status === 'SELECTED';
    await updateDoc(docRef, {
      status,
      selected: isSelected,
      selectedAt: isSelected ? now : null,
      selected_at: isSelected ? now : null,
      selectedBy: isSelected ? adminUsername : null,
      selected_by: isSelected ? adminUsername : null,
      updatedAt: now,
      updated_at: now
    });

    return true;
  }

  async getSelectedRegistrationsForExport(
    eventId: string,
    filters?: { project?: string; year?: string; domain?: string; gender?: string; selected?: boolean; search?: string }
  ): Promise<RegistrationWithVolunteer[]> {
    const res = await this.getRegistrations({
      eventId,
      selected: true,
      project: filters?.project,
      year: filters?.year,
      domain: filters?.domain,
      gender: filters?.gender,
      search: filters?.search,
      limit: 10000
    });
    return res.registrations.filter(r => r.selected === true);
  }



  // --- Statistics ---
  async getStats() {
    const [eventsSnap, volSnap, regSnap] = await Promise.all([
      getDocs(collection(this.db, 'events')),
      getDocs(collection(this.db, 'volunteers')),
      getDocs(collection(this.db, 'registrations'))
    ]);

    let totalEvents = 0;
    let activeEvents = 0;
    eventsSnap.forEach(d => {
      const data = d.data() as any;
      if (!data.deleted_at) {
        totalEvents++;
        if (this.computeEventStatus(data) === 'ACTIVE') {
          activeEvents++;
        }
      }
    });

    let totalVolunteers = 0;
    volSnap.forEach(d => {
      const data = d.data() as any;
      if (!data.deleted_at) totalVolunteers++;
    });

    let totalRegistrations = 0;
    let selectedRegistrations = 0;
    regSnap.forEach(d => {
      const data = d.data() as any;
      totalRegistrations++;
      if (data.selected) selectedRegistrations++;
    });

    return {
      totalEvents,
      activeEvents,
      totalVolunteers,
      totalRegistrations,
      selectedRegistrations
    };
  }

  async getDashboardStats() {
    return await this.getStats();
  }
}

export const firestoreAdapter = new FirestoreAdapter();
