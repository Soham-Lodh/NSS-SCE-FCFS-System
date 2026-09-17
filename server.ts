import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import cookieParser from 'cookie-parser';
import { createServer as createViteServer } from 'vite';
import publicRoutes from './src/server/routes/publicRoutes.ts';
import adminRoutes from './src/server/routes/adminRoutes.ts';

async function startServer() {
  const app = express();
  const PORT = 3000;

  // 1. Basic security & parsing middleware
  app.use(express.json({ limit: '15mb' }));
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));
  app.use(cookieParser());

  // Security headers
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Health and authoritative server time
  app.get('/api/health', (req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'NSS SCE KIIT FCFS System',
      timestamp: new Date().toISOString()
    });
  });

  app.get('/api/time', (req: Request, res: Response) => {
    res.json({
      serverTime: new Date().toISOString(),
      timezone: 'UTC',
      displayTimezone: 'Asia/Kolkata'
    });
  });

  // 2. API Routes
  app.use('/api', publicRoutes);
  app.use('/api/admin', adminRoutes);

  // 3. Global Error Handler (Sanitizes stack traces)
  app.use((err: any, req: Request, res: Response, next: NextFunction) => {
    console.error(`[Server Error] [${req.method} ${req.url}]:`, err.message || err);
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
      success: false,
      error: {
        code: err.code || 'INTERNAL_ERROR',
        message: err.message || 'An unexpected internal error occurred.'
      }
    });
  });

  // 4. Vite middleware (development) or Static serving (production)
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[NSS SCE KIIT FCFS System] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('Fatal server boot failure:', err);
  process.exit(1);
});
