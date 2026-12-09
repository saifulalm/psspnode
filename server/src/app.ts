import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type Router } from 'express';
import session from 'express-session';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { router } from './routes';

/**
 * Factory aplikasi Express.
 *
 * Dipisah dari `index.ts` supaya test integrasi bisa membangun app tanpa
 * membuka port.
 *
 * @param extraRoutes Router tambahan yang dipasang sebelum handler 404 —
 *                    dipakai test untuk menyimulasikan route yang melempar error.
 */
export function buildApp(extraRoutes?: Router): Express {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet());
  const daftarOrigin = (env.CORS_ORIGINS ?? env.WEB_ORIGIN)
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || daftarOrigin.includes(origin)) return callback(null, true);
        // Saat pengembangan, dev server dan preview boleh memakai port berbeda.
        if (env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(
    session({
      name: 'pssp.sid',
      secret: env.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.NODE_ENV === 'production',
        maxAge: 8 * 60 * 60 * 1000, // 8 jam
      },
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api', router);

  if (extraRoutes) {
    app.use('/api', extraRoutes);
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
