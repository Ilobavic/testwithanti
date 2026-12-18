import { ZodError } from 'zod';
import multer from 'multer';

export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({
        path: e.path.join('.'),
        message: e.message,
      })),
    });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File exceeds the maximum allowed size limit (10 MB)' });
    }
    return res.status(400).json({ error: err.message });
  }

  if (err?.code === 'P2002') {
    return res.status(409).json({ error: 'A record with this unique value already exists' });
  }

  if (err?.code === 'P2025') {
    return res.status(404).json({ error: 'Requested resource was not found' });
  }

  const status = err.status || err.statusCode || 500;
  if (status >= 500) {
    console.error('Server error:', err);
  }

  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : err.message || 'Request failed',
  });
}

export function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route ${req.method} ${req.originalUrl} not found` });
}
