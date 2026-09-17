import { Router, Request, Response } from 'express';
import { EventService } from '../services/eventService.ts';
import { VolunteerService } from '../services/volunteerService.ts';
import { RegistrationService } from '../services/registrationService.ts';
import { rateLimit } from '../middleware/rateLimitMiddleware.ts';
import { volunteerVerificationSchema } from '../validation/schemas.ts';

const router = Router();

// Rate limiters for public endpoints
const verifyLimiter = rateLimit({ maxRequests: 60, windowMs: 60_000, keyPrefix: 'verify' });
const registerLimiter = rateLimit({ maxRequests: 60, windowMs: 60_000, keyPrefix: 'register' });

// 1. GET /api/events/active
router.get('/events/active', async (req: Request, res: Response) => {
  try {
    const event = await EventService.getActiveOrUpcomingEvent();
    if (!event) {
      res.json({
        success: true,
        data: null,
        message: 'No events scheduled currently.'
      });
      return;
    }

    // Sanitize event info for public consumption
    const publicEvent = {
      id: event.id,
      name: event.name,
      description: event.description,
      event_start_at: event.event_start_at,
      fcfs_start_at: event.fcfs_start_at,
      fcfs_end_at: event.fcfs_end_at,
      status: event.status,
      targets: event.targets?.map((t: any) => ({
        project: t.project,
        year: t.year,
        target_count: t.target_count
      })) || [],
      customFields: event.customFields?.map((f: any) => ({
        id: f.id,
        label: f.label,
        field_key: f.field_key,
        field_type: f.field_type,
        required: f.required,
        options: f.options,
        display_order: f.display_order
      })) || []
    };

    res.json({
      success: true,
      data: publicEvent,
      serverTime: new Date().toISOString()
    });
  } catch (err: any) {
    console.error('Error fetching active event:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to load event data.' }
    });
  }
});

// 2. POST /api/volunteers/verify
router.post('/volunteers/verify', verifyLimiter, async (req: Request, res: Response) => {
  try {
    const parsed = volunteerVerificationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Please provide valid roll number and KIIT email.'
        }
      });
      return;
    }

    const { roll_no, email } = parsed.data;
    const volunteer = await VolunteerService.verifyVolunteer(roll_no, email);

    if (!volunteer) {
      res.status(404).json({
        success: false,
        error: {
          code: 'VOLUNTEER_NOT_VERIFIED',
          message: 'Your details could not be verified. Please check your Roll Number and KIIT Email Address.'
        }
      });
      return;
    }

    res.json({
      success: true,
      data: volunteer
    });
  } catch (err: any) {
    console.error('Verification error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'An unexpected verification error occurred.' }
    });
  }
});

// 3. POST /api/register (CRITICAL ATOMIC REGISTRATION)
router.post('/register', registerLimiter, async (req: Request, res: Response) => {
  try {
    const { eventId, volunteerId, customData, coreData } = req.body;

    if (!eventId || !volunteerId) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Missing event or volunteer identifier.'
        }
      });
      return;
    }

    const result = await RegistrationService.register(eventId, volunteerId, customData || {}, coreData);

    res.status(200).json({
      success: true,
      data: result
    });
  } catch (err: any) {
    const status = err.statusCode || 500;
    res.status(status).json({
      success: false,
      error: {
        code: err.code || 'INTERNAL_ERROR',
        message: err.message || 'An error occurred while submitting your registration.',
        errors: err.errors
      }
    });
  }
});

// 4. GET /api/registration/status
router.get('/registration/status', async (req: Request, res: Response) => {
  try {
    const { eventId, volunteerId } = req.query;
    if (!eventId || !volunteerId) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Event ID and Volunteer ID are required.' }
      });
      return;
    }

    const regs = await RegistrationService.getRegistrations({
      eventId: String(eventId),
      page: 1,
      limit: 10
    });

    const userReg = regs.registrations.find((r: any) => r.volunteer_id === String(volunteerId));

    if (!userReg) {
      res.json({
        success: true,
        data: { registered: false }
      });
      return;
    }

    res.json({
      success: true,
      data: {
        registered: true,
        registrationId: userReg.id,
        status: userReg.status,
        submittedAt: userReg.submitted_at
      }
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Could not check status.' }
    });
  }
});

export default router;
