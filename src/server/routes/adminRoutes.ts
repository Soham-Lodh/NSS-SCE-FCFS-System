import { Router, Request, Response } from 'express';
import { AdminAuthService } from '../services/adminAuthService.ts';
import { VolunteerService } from '../services/volunteerService.ts';
import { CSVImportService } from '../services/csvImportService.ts';
import { EventService } from '../services/eventService.ts';
import { RegistrationService } from '../services/registrationService.ts';
import { ExportService } from '../services/exportService.ts';
import { requireAdmin, AdminRequest } from '../middleware/authMiddleware.ts';
import { rateLimit } from '../middleware/rateLimitMiddleware.ts';
import { db } from '../db/index.ts';

const router = Router();

// Rate limiter for admin login (max 15 attempts / 10 minutes)
const loginLimiter = rateLimit({ maxRequests: 15, windowMs: 10 * 60 * 1000, keyPrefix: 'admin-login' });

// 1. POST /api/admin/login
router.post('/login', loginLimiter, async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;
    const result = await AdminAuthService.login(username, password);

    if (!result.success || !result.token) {
      res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid username or password'
        }
      });
      return;
    }

    // Set secure HttpOnly cookie (supports iframes and cross-site requests)
    const isSecure = process.env.NODE_ENV === 'production' || req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.cookie('nss_admin_token', result.token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: isSecure ? 'none' : 'lax',
      path: '/',
      maxAge: 8 * 60 * 60 * 1000 // 8 hours
    });

    res.json({
      success: true,
      data: {
        username: username.trim(),
        role: 'admin',
        token: result.token
      }
    });
  } catch (err: any) {
    console.error('Login error:', err);
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to authenticate.' }
    });
  }
});

// 2. POST /api/admin/logout
router.post('/logout', (req: Request, res: Response) => {
  const isSecure = process.env.NODE_ENV === 'production' || req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.clearCookie('nss_admin_token', {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? 'none' : 'lax',
    path: '/'
  });
  res.json({ success: true, message: 'Logged out successfully.' });
});

// 3. GET /api/admin/me
router.get('/me', requireAdmin, (req: AdminRequest, res: Response) => {
  res.json({
    success: true,
    data: {
      username: req.admin?.username,
      role: req.admin?.role
    }
  });
});

// 4. GET /api/admin/dashboard
router.get('/dashboard', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const stats = await db.getDashboardStats();
    res.json({ success: true, data: stats });
  } catch (err: any) {
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: err.message } });
  }
});

// 5. Volunteers Endpoints
router.get('/volunteers', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const { search, project, year, gender, domain, page, limit, includeArchived } = req.query;
    const result = await VolunteerService.getVolunteers({
      search: search ? String(search) : undefined,
      project: project ? String(project) : undefined,
      year: year ? String(year) : undefined,
      gender: gender ? String(gender) : undefined,
      domain: domain ? String(domain) : undefined,
      page: page ? parseInt(String(page), 10) : 1,
      limit: limit ? parseInt(String(limit), 10) : 50,
      includeArchived: includeArchived === 'true'
    });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: err.message } });
  }
});

router.post('/volunteers', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const volunteer = await VolunteerService.createVolunteer(req.body, req.admin!.username);
    res.status(201).json({ success: true, data: volunteer });
  } catch (err: any) {
    const status = err.statusCode || 400;
    res.status(status).json({
      success: false,
      error: { code: err.code || 'VALIDATION_ERROR', message: err.message }
    });
  }
});

router.patch('/volunteers/:id', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const volunteer = await VolunteerService.updateVolunteer(req.params.id, req.body, req.admin!.username);
    res.json({ success: true, data: volunteer });
  } catch (err: any) {
    const status = err.statusCode || 400;
    res.status(status).json({
      success: false,
      error: { code: err.code || 'VALIDATION_ERROR', message: err.message }
    });
  }
});

router.post('/volunteers/:id/archive', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const result = await VolunteerService.archiveVolunteer(req.params.id, req.admin!.username);
    res.json({ success: true, data: result });
  } catch (err: any) {
    const status = err.statusCode || 400;
    res.status(status).json({
      success: false,
      error: { code: err.code || 'ACTION_FAILED', message: err.message }
    });
  }
});

// CSV Import Endpoints
router.post('/volunteers/csv-preview', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const { csvContent } = req.body;
    if (!csvContent || typeof csvContent !== 'string') {
      res.status(400).json({
        success: false,
        error: { code: 'INVALID_CSV', message: 'No CSV content provided.' }
      });
      return;
    }

    if (csvContent.length > 10 * 1024 * 1024) {
      res.status(413).json({
        success: false,
        error: { code: 'FILE_TOO_LARGE', message: 'CSV exceeds 10MB limit.' }
      });
      return;
    }

    const preview = await CSVImportService.validateAndPreview(csvContent);
    res.json({ success: true, data: preview });
  } catch (err: any) {
    const status = err.statusCode || 500;
    res.status(status).json({
      success: false,
      error: { code: err.code || 'INTERNAL_ERROR', message: err.message }
    });
  }
});

router.post('/volunteers/csv-commit', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const { records } = req.body;
    if (!records || !Array.isArray(records) || records.length === 0) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'No valid records to insert.' }
      });
      return;
    }

    const insertedCount = await CSVImportService.commitImport(records, req.admin!.username);
    res.json({
      success: true,
      data: {
        insertedCount,
        message: `Successfully imported ${insertedCount} new volunteers.`
      }
    });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: err.message || 'Import failed.' }
    });
  }
});

// 6. Events Endpoints
router.get('/events', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const events = await EventService.getEvents(true);
    res.json({ success: true, data: events });
  } catch (err: any) {
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: err.message } });
  }
});

router.get('/events/:id', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const event = await EventService.getEventById(req.params.id);
    if (!event) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
      return;
    }
    res.json({ success: true, data: event });
  } catch (err: any) {
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: err.message } });
  }
});

router.post('/events', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const event = await EventService.createEvent(req.body, req.admin!.username);
    res.status(201).json({ success: true, data: event });
  } catch (err: any) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: err.message }
    });
  }
});

router.patch('/events/:id', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const event = await EventService.updateEvent(req.params.id, req.body, req.admin!.username);
    res.json({ success: true, data: event });
  } catch (err: any) {
    const status = err.statusCode || 400;
    res.status(status).json({
      success: false,
      error: { code: err.code || 'VALIDATION_ERROR', message: err.message }
    });
  }
});

router.delete('/events/:id', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const result = await EventService.deleteEvent(req.params.id, req.admin!.username);
    res.json({ success: true, data: result });
  } catch (err: any) {
    const status = err.statusCode || 400;
    res.status(status).json({
      success: false,
      error: { code: err.code || 'ACTION_FAILED', message: err.message }
    });
  }
});

// 7. Registrations & Selection Endpoints
router.get('/registrations', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const { eventId, project, year, gender, domain, selected, search, page, limit, sortBy, sortOrder } = req.query;

    if (!eventId) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Event ID is required.' }
      });
      return;
    }

    const result = await RegistrationService.getRegistrations({
      eventId: String(eventId),
      project: project ? String(project) : undefined,
      year: year ? String(year) : undefined,
      gender: gender ? String(gender) : undefined,
      domain: domain ? String(domain) : undefined,
      selected: selected !== undefined ? selected === 'true' : undefined,
      search: search ? String(search) : undefined,
      page: page ? parseInt(String(page), 10) : 1,
      limit: limit ? parseInt(String(limit), 10) : 50,
      sortBy: (sortBy as any) || 'submitted_at',
      sortOrder: (sortOrder as any) || 'ASC'
    });

    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: err.message } });
  }
});

router.patch('/registrations/:id/selection', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const { selected } = req.body;
    if (typeof selected !== 'boolean') {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Selected boolean value is required.' }
      });
      return;
    }

    const result = await RegistrationService.updateSelection(req.params.id, selected, req.admin!.username);
    res.json({ success: true, data: result });
  } catch (err: any) {
    const status = err.statusCode || 500;
    res.status(status).json({
      success: false,
      error: { code: err.code || 'INTERNAL_ERROR', message: err.message }
    });
  }
});

router.post('/registrations/bulk-selection', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const { ids, selected } = req.body;
    if (!Array.isArray(ids) || typeof selected !== 'boolean') {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Array of registration IDs and selected boolean required.' }
      });
      return;
    }

    const result = await RegistrationService.bulkSelection(ids, selected, req.admin!.username);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: err.message }
    });
  }
});

// 8. Export Endpoint (XLSX / CSV)
router.post('/export', requireAdmin, async (req: AdminRequest, res: Response) => {
  try {
    const { eventId, format = 'xlsx', filters } = req.body;

    if (!eventId) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Event ID is required for export.' }
      });
      return;
    }

    const result = await ExportService.exportSelected(
      eventId,
      format === 'csv' ? 'csv' : 'xlsx',
      filters,
      req.admin!.username
    );

    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.buffer);
  } catch (err: any) {
    console.error('Export error:', err);
    const status = err.statusCode || 500;
    res.status(status).json({
      success: false,
      error: { code: err.code || 'EXPORT_FAILED', message: err.message || 'Export generation failed.' }
    });
  }
});

export default router;
