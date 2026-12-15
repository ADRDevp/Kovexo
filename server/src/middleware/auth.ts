import type { NextFunction, Request, Response } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { UserRoleSchema, type UserDTO } from '@kovexo/shared';
import { env } from '../config/env.js';
import type { AuthenticatedUser } from '../types/express.js';
import { AppError } from '../utils/errors.js';

interface AccessTokenPayload {
  sub: string;
  email: string;
  name: string;
  role: string;
}

export function signAccessToken(user: Pick<UserDTO, 'id' | 'email' | 'name' | 'role'>): string {
  const payload: AccessTokenPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) {
    return null;
  }
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    return null;
  }
  return token;
}

function verifyTokenToUser(token: string): AuthenticatedUser {
  const decoded = jwt.verify(token, env.JWT_SECRET) as Partial<AccessTokenPayload>;
  if (!decoded.sub || !decoded.email || !decoded.name || !decoded.role) {
    throw new AppError(401, 'UNAUTHORIZED', 'Malformed authentication token');
  }
  const role = UserRoleSchema.parse(decoded.role);
  return {
    id: decoded.sub,
    email: decoded.email,
    name: decoded.name,
    role,
  };
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }
  try {
    req.user = verifyTokenToUser(token);
  } catch {
    // Ignore invalid optional token on public/guest endpoints
  }
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required'));
    return;
  }
  try {
    req.user = verifyTokenToUser(token);
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required'));
    return;
  }
  if (req.user.role !== 'ADMIN') {
    next(new AppError(403, 'FORBIDDEN', 'Administrator privileges are required'));
    return;
  }
  next();
}
