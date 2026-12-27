import type { ErrorRequestHandler, NextFunction, Request, Response } from 'express';
import { AppError, UnauthorizedError } from '../domain/errors.js';
import type { AuthService } from '../services/AuthService.js';

declare module 'express-serve-static-core' {
  interface Request {
    userId?: string;
  }
}

export function bearerToken(header: string | null | undefined): string | null {
  if (!header?.startsWith('Bearer ')) return null;
  return header.slice('Bearer '.length).trim() || null;
}

export function requireAuth(auth: AuthService) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const token = bearerToken(req.headers.authorization);
    if (!token) throw new UnauthorizedError();
    req.userId = auth.verifyToken(token);
    next();
  };
}

/** Narrow helper so route handlers get a typed, guaranteed user id. */
export function userId(req: Request): string {
  if (!req.userId) throw new UnauthorizedError();
  return req.userId;
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'BAD_JSON', message: 'Malformed JSON body' } });
    return;
  }
  console.error(err);
  // Never leak stack traces or internal messages to clients.
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong' } });
};
