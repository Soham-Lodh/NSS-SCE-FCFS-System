import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api.ts';
import { formatIST, formatISTDateOnly } from '../lib/date.ts';
import { PublicHeader } from '../components/PublicHeader.tsx';
import { Countdown } from '../components/Countdown.tsx';
import { StatusBadge } from '../components/StatusBadge.tsx';
import { AppEvent, Volunteer } from '../types/index.ts';
import {
  Calendar,
  Clock,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  Printer,
  ChevronLeft,
  Loader2,
  FileCheck2
} from 'lucide-react';

export const PublicRegistrationPage: React.FC = () => {
  const [event, setEvent] = useState<AppEvent | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshKey, setRefreshKey] = useState<number>(0);

  // Registration flow state
  const [step, setStep] = useState<'VERIFY' | 'PROFILE' | 'FIELDS' | 'REVIEW' | 'SUCCESS'>('VERIFY');
  const [rollNo, setRollNo] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [verifying, setVerifying] = useState<boolean>(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [verifiedVolunteer, setVerifiedVolunteer] = useState<Volunteer | null>(null);
  const [customData, setCustomData] = useState<Record<string, any>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [registrationSuccess, setRegistrationSuccess] = useState<{
    registrationId: string;
    eventName: string;
    participantName: string;
    rollNo: string;
    project: string;
    submittedAt: string;
  } | null>(null);

  const loadEvent = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.getActiveEvent();
      setEvent(data);
    } catch (err: any) {
      console.error('Failed to load event:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEvent();
  }, [loadEvent, refreshKey]);

  // Step 1: Verify
  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifyError(null);

    const r = rollNo.trim();
    const em = email.trim().toLowerCase();

    if (!r || !em) {
      setVerifyError('Please enter both your Roll Number and KIIT Email.');
      return;
    }

    if (!em.endsWith('@kiit.ac.in')) {
      setVerifyError('Email must be an authoritative @kiit.ac.in student address.');
      return;
    }

    try {
      setVerifying(true);
      const volunteer = await api.verifyVolunteer(r, em);
      setVerifiedVolunteer(volunteer);

      // Check if already registered for this event
      if (event?.id) {
        try {
          const statusRes = await api.getRegistrationStatus(event.id, volunteer.id);
          if (statusRes && statusRes.registered) {
            setVerifyError('You have already registered for this event.');
            setVerifying(false);
            return;
          }
        } catch {
          // continue
        }
      }

      setStep('PROFILE');
    } catch (err: any) {
      setVerifyError(
        err?.message || 'Your details could not be verified. Please check your Roll Number and KIIT Email Address.'
      );
    } finally {
      setVerifying(false);
    }
  };

  // Step 3: Validate custom fields
  const handleProceedFromFields = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};

    if (event?.customFields) {
      for (const field of event.customFields) {
        const val = customData[field.field_key];
        if (field.required && (val === undefined || val === null || val === '')) {
          errors[field.field_key] = `${field.label} is required`;
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setStep('REVIEW');
  };

  // Step 5: Submit Registration
  const handleSubmitRegistration = async () => {
    if (!event || !verifiedVolunteer) return;
    setSubmitError(null);
    setSubmitting(true);

    try {
      const coreData = {
        name: verifiedVolunteer.name,
        roll_no: verifiedVolunteer.roll_no,
        email: verifiedVolunteer.email,
        phone: verifiedVolunteer.phone,
        year: verifiedVolunteer.year,
        gender: verifiedVolunteer.gender,
        domain: verifiedVolunteer.domain,
        project: verifiedVolunteer.project,
        hostel_name: verifiedVolunteer.hostel_name,
        hostel_email: verifiedVolunteer.hostel_email
      };
      const result = await api.register(event.id, verifiedVolunteer.id, customData, coreData);
      setRegistrationSuccess(result);
      setStep('SUCCESS');
    } catch (err: any) {
      if (err.code === 'ALREADY_REGISTERED' || err.status === 409) {
        setSubmitError('You have already registered for this event.');
      } else if (err.code === 'EVENT_CLOSED') {
        setSubmitError('Registration for this event has closed.');
      } else if (err.code === 'CORE_DATA_MISMATCH') {
        setSubmitError('Your submitted details do not match the NSS volunteer record.');
      } else {
        setSubmitError(err.message || 'Registration failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <PublicHeader />
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-[#2E3976] animate-spin" />
            <p className="text-sm font-medium text-slate-600">Checking active FCFS event...</p>
          </div>
        </main>
      </div>
    );
  }

  // STATE 1: NO EVENT OR UPCOMING EVENT
  const isNoEvent = !event;
  const isUpcoming = event && event.status === 'UPCOMING';
  const isClosed = event && event.status === 'CLOSED';
  const isActive = event && event.status === 'ACTIVE';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900">
      <PublicHeader />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8">
        {/* STATE 1: NO FCFS CURRENTLY ACTIVE */}
        {isNoEvent && (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center shadow-xs">
            <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-500">
              <Calendar className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-[#2E3976] mb-2">NO FCFS CURRENTLY ACTIVE</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              There are no event registration windows active right now. Please check back later or await notifications from the NSS SCE KIIT executive team.
            </p>
          </div>
        )}

        {/* STATE 1B: FUTURE / UPCOMING EVENT */}
        {isUpcoming && event && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs text-center">
              <div className="inline-flex items-center gap-2 mb-3">
                <StatusBadge status="UPCOMING" />
                <span className="text-xs font-semibold text-slate-500">Scheduled Registration</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-bold text-[#2E3976] mb-3">
                {event.name}
              </h2>

              {event.description && (
                <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto mb-6">
                  {event.description}
                </p>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 max-w-md mx-auto mb-6">
                <Countdown
                  targetIso={event.fcfs_start_at}
                  label="Registration Opens In"
                  onFinish={() => setRefreshKey(k => k + 1)}
                />
                <div className="mt-4 pt-4 border-t border-slate-200 text-xs text-slate-600 space-y-1">
                  <div>
                    <span className="font-semibold text-slate-700">Opening Time:</span>{' '}
                    {formatIST(event.fcfs_start_at)}
                  </div>
                  {event.fcfs_end_at && (
                    <div>
                      <span className="font-semibold text-slate-700">Closing Time:</span>{' '}
                      {formatIST(event.fcfs_end_at)}
                    </div>
                  )}
                  {event.event_start_at && (
                    <div>
                      <span className="font-semibold text-slate-700">Event Date:</span>{' '}
                      {formatISTDateOnly(event.event_start_at)}
                    </div>
                  )}
                </div>
              </div>

              <div className="text-xs text-slate-500 max-w-lg mx-auto">
                Please have your KIIT Roll Number and official student KIIT email address ready. Registration operates on an authoritative first-come, first-served mechanism.
              </div>
            </div>
          </div>
        )}

        {/* STATE 3: CLOSED FCFS */}
        {isClosed && event && (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center shadow-xs space-y-4">
            <div className="w-12 h-12 bg-amber-50 border border-amber-200 text-amber-600 rounded-full flex items-center justify-center mx-auto">
              <Clock className="w-6 h-6" />
            </div>
            <StatusBadge status="CLOSED" />
            <h2 className="text-2xl font-bold text-[#2E3976]">REGISTRATION CLOSED</h2>
            <h3 className="text-lg font-semibold text-slate-800">{event.name}</h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              The registration window for this event closed on {formatIST(event.fcfs_end_at)}. Manual selection is being finalized by the administration.
            </p>
          </div>
        )}

        {/* STATE 2: ACTIVE FCFS REGISTRATION WORKFLOW */}
        {isActive && event && (
          <div className="space-y-6">
            {/* Event Header Banner */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4 mb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <StatusBadge status="ACTIVE" />
                    <span className="text-xs font-bold text-[#E53624] tracking-wide uppercase">
                      Registration Open
                    </span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#2E3976]">{event.name}</h2>
                </div>

                {event.fcfs_end_at && (
                  <div className="sm:text-right shrink-0 bg-red-50 sm:bg-transparent p-3 sm:p-0 rounded-lg">
                    <div className="text-xs font-semibold text-slate-500">Closes at:</div>
                    <div className="text-xs font-bold text-slate-800">{formatIST(event.fcfs_end_at)}</div>
                    <div className="mt-1">
                      <Countdown
                        targetIso={event.fcfs_end_at}
                        label=""
                        onFinish={() => setRefreshKey(k => k + 1)}
                      />
                    </div>
                  </div>
                )}
              </div>

              {event.description && (
                <p className="text-sm text-slate-600 leading-relaxed">{event.description}</p>
              )}
            </div>

            {/* Stepper Indicator */}
            {step !== 'SUCCESS' && (
              <div className="grid grid-cols-4 gap-2 text-center text-xs font-semibold">
                <div
                  className={`py-2 px-1 rounded-md border transition-colors ${
                    step === 'VERIFY'
                      ? 'bg-[#2E3976] text-white border-[#2E3976]'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  1. Verify
                </div>
                <div
                  className={`py-2 px-1 rounded-md border transition-colors ${
                    step === 'PROFILE'
                      ? 'bg-[#2E3976] text-white border-[#2E3976]'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  2. Profile
                </div>
                <div
                  className={`py-2 px-1 rounded-md border transition-colors ${
                    step === 'FIELDS'
                      ? 'bg-[#2E3976] text-white border-[#2E3976]'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  3. Details
                </div>
                <div
                  className={`py-2 px-1 rounded-md border transition-colors ${
                    step === 'REVIEW'
                      ? 'bg-[#2E3976] text-white border-[#2E3976]'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  4. Review
                </div>
              </div>
            )}

            {/* STEP 1: VERIFY DETAILS */}
            {step === 'VERIFY' && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs">
                <div className="max-w-md mx-auto">
                  <div className="text-center mb-6">
                    <h3 className="text-lg font-bold text-[#2E3976]">Volunteer Verification</h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Enter your KIIT Roll Number and official KIIT email to verify your volunteer record.
                    </p>
                  </div>

                  {verifyError && (
                    <div className="mb-6 p-4 rounded-lg bg-red-50 border border-red-200 flex items-start gap-3 text-red-800 text-xs leading-relaxed">
                      <AlertCircle className="w-5 h-5 text-[#E53624] shrink-0 mt-0.5" />
                      <div>{verifyError}</div>
                    </div>
                  )}

                  <form onSubmit={handleVerify} className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        KIIT Roll Number <span className="text-[#E53624]">*</span>
                      </label>
                      <input
                        type="text"
                        value={rollNo}
                        onChange={e => setRollNo(e.target.value)}
                        placeholder="e.g. 25155029"
                        required
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2E3976] focus:border-transparent font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        KIIT Email Address <span className="text-[#E53624]">*</span>
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="e.g. 25155029@kiit.ac.in"
                        required
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2E3976] focus:border-transparent font-mono"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">Must end with @kiit.ac.in</p>
                    </div>

                    <button
                      type="submit"
                      disabled={verifying}
                      className="w-full mt-4 flex items-center justify-center gap-2 px-4 py-3 bg-[#2E3976] hover:bg-[#242d5e] text-white text-sm font-semibold rounded-lg shadow-xs transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {verifying ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Verifying Identity...</span>
                        </>
                      ) : (
                        <>
                          <span>Verify Details</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* STEP 2: VERIFIED PROFILE (READ-ONLY) */}
            {step === 'PROFILE' && verifiedVolunteer && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-6">
                  <div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full mb-1">
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                      Verified NSS Volunteer
                    </span>
                    <h3 className="text-lg font-bold text-[#2E3976]">Authoritative Profile</h3>
                  </div>
                  <button
                    onClick={() => setStep('VERIFY')}
                    className="text-xs text-slate-500 hover:text-slate-800 underline"
                  >
                    Change Roll No
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                  <div>
                    <span className="text-slate-500 font-medium">1. Email Address:</span>
                    <p className="text-sm font-mono font-semibold text-slate-900">{verifiedVolunteer.email}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">2. Name:</span>
                    <p className="text-sm font-bold text-slate-900">{verifiedVolunteer.name}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">3. Roll No:</span>
                    <p className="text-sm font-mono font-bold text-slate-900">{verifiedVolunteer.roll_no}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">4. Phone No:</span>
                    <p className="text-sm font-mono text-slate-900">{verifiedVolunteer.phone}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">5. Year:</span>
                    <p className="text-sm font-semibold text-[#2E3976]">{verifiedVolunteer.year}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">6. Gender:</span>
                    <p className="text-sm font-semibold text-slate-900">{verifiedVolunteer.gender}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">7. Domain:</span>
                    <p className="text-sm font-semibold text-slate-900">{verifiedVolunteer.domain}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">8. Project:</span>
                    <p className="text-sm font-bold text-[#E53624]">{verifiedVolunteer.project}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">9. Hostel Name:</span>
                    <p className="text-sm font-semibold text-slate-900">{verifiedVolunteer.hostel_name}</p>
                  </div>
                  <div>
                    <span className="text-slate-500 font-medium">10. Hostel Email:</span>
                    <p className="text-sm font-mono text-slate-900">{verifiedVolunteer.hostel_email}</p>
                  </div>
                </div>

                <div className="mt-6 flex justify-end gap-3">
                  <button
                    onClick={() => {
                      if (!event.customFields || event.customFields.length === 0) {
                        setStep('REVIEW');
                      } else {
                        setStep('FIELDS');
                      }
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#2E3976] hover:bg-[#242d5e] text-white text-sm font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
                  >
                    <span>Confirm & Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: EVENT-SPECIFIC CUSTOM FIELDS */}
            {step === 'FIELDS' && event && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs">
                <div className="border-b border-slate-100 pb-4 mb-6">
                  <h3 className="text-lg font-bold text-[#2E3976]">Event Details & Preferences</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Please provide the event-specific details required by the organizers.
                  </p>
                </div>

                <form onSubmit={handleProceedFromFields} className="space-y-4">
                  {event.customFields?.map(field => {
                    const err = fieldErrors[field.field_key];

                    return (
                      <div key={field.id || field.field_key}>
                        <label className="block text-xs font-bold text-slate-700 mb-1">
                          {field.label} {field.required && <span className="text-[#E53624]">*</span>}
                        </label>

                        {field.field_type === 'select' ? (
                          <select
                            value={customData[field.field_key] || ''}
                            onChange={e =>
                              setCustomData({ ...customData, [field.field_key]: e.target.value })
                            }
                            required={field.required}
                            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2E3976] bg-white"
                          >
                            <option value="">-- Select an option --</option>
                            {field.options?.map(opt => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : field.field_type === 'textarea' ? (
                          <textarea
                            value={customData[field.field_key] || ''}
                            onChange={e =>
                              setCustomData({ ...customData, [field.field_key]: e.target.value })
                            }
                            rows={3}
                            required={field.required}
                            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2E3976]"
                          />
                        ) : field.field_type === 'checkbox' ? (
                          <label className="flex items-center gap-2 cursor-pointer mt-1">
                            <input
                              type="checkbox"
                              checked={Boolean(customData[field.field_key])}
                              onChange={e =>
                                setCustomData({ ...customData, [field.field_key]: e.target.checked })
                              }
                              className="w-4 h-4 rounded text-[#2E3976] focus:ring-[#2E3976]"
                            />
                            <span className="text-xs text-slate-700 font-medium">Yes, I agree / confirm</span>
                          </label>
                        ) : (
                          <input
                            type={field.field_type === 'number' ? 'number' : field.field_type === 'date' ? 'date' : 'text'}
                            value={customData[field.field_key] || ''}
                            onChange={e =>
                              setCustomData({ ...customData, [field.field_key]: e.target.value })
                            }
                            required={field.required}
                            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#2E3976]"
                          />
                        )}

                        {err && <p className="text-xs text-[#E53624] mt-1">{err}</p>}
                      </div>
                    );
                  })}

                  <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setStep('PROFILE')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      <span>Back to Profile</span>
                    </button>

                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#2E3976] hover:bg-[#242d5e] text-white text-sm font-semibold rounded-lg shadow-xs transition-colors cursor-pointer"
                    >
                      <span>Review Submission</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* STEP 4: REVIEW & SUBMIT */}
            {step === 'REVIEW' && verifiedVolunteer && event && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-6">
                <div className="border-b border-slate-100 pb-4">
                  <h3 className="text-lg font-bold text-[#2E3976]">Review & Final Submission</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Please verify your details before submitting. Once submitted, your registration timestamp is recorded atomically.
                  </p>
                </div>

                {submitError && (
                  <div className="p-4 rounded-lg bg-red-50 border border-red-200 flex items-start gap-3 text-red-800 text-xs">
                    <AlertCircle className="w-5 h-5 text-[#E53624] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold mb-0.5">Registration Error</p>
                      <p>{submitError}</p>
                    </div>
                  </div>
                )}

                <div className="space-y-4">
                  <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Event Summary
                    </h4>
                    <p className="text-sm font-bold text-[#2E3976]">{event.name}</p>
                    <p className="text-xs text-slate-600">
                      Window Closes: {event.fcfs_end_at ? formatIST(event.fcfs_end_at) : 'Open'}
                    </p>
                  </div>

                  <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      Core Volunteer Data (Verified)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-slate-500">1. Email Address:</span>{' '}
                        <span className="font-semibold text-slate-800 font-mono">{verifiedVolunteer.email}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">2. Name:</span>{' '}
                        <span className="font-semibold text-slate-800">{verifiedVolunteer.name}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">3. Roll No:</span>{' '}
                        <span className="font-semibold text-slate-800 font-mono">{verifiedVolunteer.roll_no}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">4. Phone No:</span>{' '}
                        <span className="font-semibold text-slate-800 font-mono">{verifiedVolunteer.phone}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">5. Year:</span>{' '}
                        <span className="font-semibold text-slate-800">{verifiedVolunteer.year}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">6. Gender:</span>{' '}
                        <span className="font-semibold text-slate-800">{verifiedVolunteer.gender}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">7. Domain:</span>{' '}
                        <span className="font-semibold text-slate-800">{verifiedVolunteer.domain}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">8. Project:</span>{' '}
                        <span className="font-semibold text-[#E53624]">{verifiedVolunteer.project}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">9. Hostel Name:</span>{' '}
                        <span className="font-semibold text-slate-800">{verifiedVolunteer.hostel_name}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">10. Hostel Email:</span>{' '}
                        <span className="font-semibold text-slate-800 font-mono">{verifiedVolunteer.hostel_email}</span>
                      </div>
                    </div>
                  </div>

                  {event.customFields && event.customFields.length > 0 && (
                    <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Custom Answers
                      </h4>
                      <div className="space-y-1.5 text-xs">
                        {event.customFields.map(f => (
                          <div key={f.field_key} className="flex justify-between border-b border-slate-200/50 pb-1">
                            <span className="text-slate-500">{f.label}:</span>
                            <span className="font-medium text-slate-900">
                              {String(customData[f.field_key] || 'N/A')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      if (event.customFields && event.customFields.length > 0) {
                        setStep('FIELDS');
                      } else {
                        setStep('PROFILE');
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSubmitRegistration}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-[#E53624] hover:bg-[#c92b1b] text-white text-sm font-bold rounded-lg shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Submitting Atomically...</span>
                      </>
                    ) : (
                      <>
                        <FileCheck2 className="w-4 h-4" />
                        <span>Submit Registration</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* STEP 6: CONFIRMATION SUCCESS SCREEN */}
            {step === 'SUCCESS' && registrationSuccess && (
              <div className="bg-white rounded-xl border border-slate-200 p-8 shadow-md text-center max-w-xl mx-auto space-y-6">
                <div className="w-16 h-16 bg-emerald-50 border-2 border-emerald-200 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-xs">
                  <CheckCircle className="w-10 h-10" />
                </div>

                <div>
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 uppercase tracking-wider mb-2">
                    Confirmed
                  </span>
                  <h2 className="text-2xl font-bold text-[#2E3976]">REGISTRATION CONFIRMED</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Your response has been atomically recorded in the official NSS SCE KIIT event registry.
                  </p>
                </div>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-left space-y-3 text-xs">
                  <div className="flex justify-between pb-2 border-b border-slate-200">
                    <span className="text-slate-500 font-medium">Event:</span>
                    <span className="font-bold text-[#2E3976] text-right">{registrationSuccess.eventName}</span>
                  </div>
                  <div className="flex justify-between pb-2 border-b border-slate-200">
                    <span className="text-slate-500 font-medium">Participant Name:</span>
                    <span className="font-bold text-slate-900">{registrationSuccess.participantName}</span>
                  </div>
                  <div className="flex justify-between pb-2 border-b border-slate-200">
                    <span className="text-slate-500 font-medium">Roll Number:</span>
                    <span className="font-mono font-bold text-slate-900">{registrationSuccess.rollNo}</span>
                  </div>
                  <div className="flex justify-between pb-2 border-b border-slate-200">
                    <span className="text-slate-500 font-medium">Project:</span>
                    <span className="font-semibold text-slate-900">{registrationSuccess.project}</span>
                  </div>
                  <div className="flex justify-between pb-2 border-b border-slate-200">
                    <span className="text-slate-500 font-medium">Registration Time:</span>
                    <span className="font-mono text-slate-800">{formatIST(registrationSuccess.submittedAt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">Registration ID:</span>
                    <span className="font-mono font-semibold text-slate-800">{registrationSuccess.registrationId}</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  

                  <button
                    onClick={() => {
                      setStep('VERIFY');
                      setRollNo('');
                      setEmail('');
                      setVerifiedVolunteer(null);
                      setCustomData({});
                      setRegistrationSuccess(null);
                    }}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <span>Register Another Volunteer</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <div className="max-w-6xl mx-auto px-4">
          <p className="font-medium text-slate-700">
            NSS SCE KIIT &bull; School of Computer Engineering &bull; KIIT Deemed to be University
          </p>
          <p className="mt-1 text-slate-400">
            Institutional First-Come, First-Served Event Registry Platform &bull; Bhubaneswar, Odisha
          </p>
        </div>
      </footer>
    </div>
  );
};
