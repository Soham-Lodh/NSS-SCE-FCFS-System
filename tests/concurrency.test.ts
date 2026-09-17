import { db } from '../src/server/db/index.ts';
import { RegistrationService } from '../src/server/services/registrationService.ts';

async function runConcurrencyTest() {
  console.log('===============================================================');
  console.log('--- NSS SCE KIIT FCFS Cloud Firestore Concurrency Test ---');
  console.log('===============================================================\n');

  const testRoll = 'test_same_99999999';
  const testEmail = 'test_same_99999999@kiit.ac.in';

  // 1. Create dedicated test volunteer
  let vol: any;
  try {
    vol = await db.createVolunteer({
      name: 'Stress Test Volunteer',
      roll_no: testRoll,
      email: testEmail,
      phone: '+91 9999999999',
      year: '3rd Year',
      gender: 'Other',
      domain: 'Testing',
      project: 'QA',
      hostel_name: 'Test-Hostel',
      hostel_email: 'test.hostel@kiit.ac.in'
    }, 'test-runner');
  } catch (err: any) {
    vol = await db.getVolunteerById(testRoll);
  }

  // 2. Create active test event
  const now = new Date();
  const testEventId = 'ev-stress-' + Date.now().toString(36);
  const testEvent = await db.createEvent({
    id: testEventId,
    name: 'FCFS Concurrency Stress Event',
    description: 'Cloud Firestore ACID Race Condition Verification',
    fcfs_start_at: new Date(now.getTime() - 60000).toISOString(),
    fcfs_end_at: new Date(now.getTime() + 3600000).toISOString(),
    event_start_at: null,
    status: 'ACTIVE',
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
    deleted_at: null
  });

  console.log(`[Setup] Event created: "${testEvent.name}" (${testEvent.id})`);
  console.log(`[Setup] Volunteer: "${vol.name}" (${vol.roll_no})`);

  console.log('\n[Suite 1] Executing 100 simultaneous concurrent registration requests for SAME volunteer...');
  const CONCURRENT_COUNT = 100;
  const t0 = Date.now();

  const promises = Array.from({ length: CONCURRENT_COUNT }).map((_, idx) =>
    RegistrationService.register(
      testEvent.id,
      vol.id,
      { attempt: idx + 1 }
    )
      .then(res => ({ success: true, attempt: idx + 1, res }))
      .catch(err => ({ success: false, attempt: idx + 1, error: err.message, code: err.code }))
  );

  const results: any[] = await Promise.all(promises);
  const duration = Date.now() - t0;

  const successes = results.filter(r => r.success);
  const duplicatesBlocked = results.filter(r => !r.success && (r.code === 'ALREADY_REGISTERED' || r.error?.includes('already registered')));

  console.log(`Completed in ${duration}ms.`);
  console.log(`- Total Concurrent Requests: ${results.length}`);
  console.log(`- Exactly Successful:        ${successes.length} (Expected: 1)`);
  console.log(`- Safely Blocked Duplicates: ${duplicatesBlocked.length} (Expected: 99)`);

  if (successes.length !== 1 || duplicatesBlocked.length !== CONCURRENT_COUNT - 1) {
    console.error('>>> TEST SUITE 1 FAILED! Unexpected success count:', successes.length);
    process.exit(1);
  }
  console.log('>>> TEST SUITE 1 PASSED: Deterministic Firestore doc ID & ACID transaction prevented duplicate registration perfectly!');

  // Suite 2: Distinct volunteers registering simultaneously
  console.log('\n[Suite 2] Executing simultaneous concurrent registrations for 25 DISTINCT volunteers...');
  const DISTINCT_COUNT = 25;
  const distinctVolunteers: any[] = [];
  for (let i = 1; i <= DISTINCT_COUNT; i++) {
    const roll = `test_distinct_${Date.now()}_${i}`;
    const v = await db.createVolunteer({
      name: `Distinct Volunteer ${i}`,
      roll_no: roll,
      email: `${roll}@kiit.ac.in`,
      phone: `+91 90000000${i.toString().padStart(2, '0')}`,
      year: '2nd Year',
      gender: 'Male',
      domain: 'Technical',
      project: 'Nidaan',
      hostel_name: 'QC-1',
      hostel_email: 'qc1@kiit.ac.in'
    }, 'test-runner');
    distinctVolunteers.push(v);
  }

  const distinctPromises = distinctVolunteers.map((dv, idx) =>
    RegistrationService.register(
      testEvent.id,
      dv.id,
      { distinctIndex: idx + 1 }
    )
      .then(res => ({ success: true, res }))
      .catch(err => ({ success: false, error: err.message }))
  );

  const distinctResults = await Promise.all(distinctPromises);
  const distinctSuccesses = distinctResults.filter(r => r.success);
  console.log(`- Distinct Requests:  ${DISTINCT_COUNT}`);
  console.log(`- Successful:         ${distinctSuccesses.length} (Expected: ${DISTINCT_COUNT})`);

  if (distinctSuccesses.length !== DISTINCT_COUNT) {
    console.error('>>> TEST SUITE 2 FAILED: Some distinct registrations were lost!');
    process.exit(1);
  }
  console.log('>>> TEST SUITE 2 PASSED: All distinct volunteer registrations succeeded concurrently without data loss!');

  // Cleanup test event and volunteers
  console.log('\n[Cleanup] Cleaning up stress test documents...');
  await db.deleteEvent(testEvent.id);
  await db.deleteVolunteer(vol.id);
  for (const dv of distinctVolunteers) {
    await db.deleteVolunteer(dv.id);
  }
  console.log('[Cleanup] Done. All tests PASSED!\n');
  process.exit(0);
}

runConcurrencyTest().catch(err => {
  console.error('Test execution fatal error:', err);
  process.exit(1);
});
