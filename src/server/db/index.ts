import { firestoreAdapter } from './firestoreAdapter.ts';

// Cloud Firestore native database instance
export const db = firestoreAdapter;

console.log('[Database] Connected to Cloud Firestore Native Backend');
