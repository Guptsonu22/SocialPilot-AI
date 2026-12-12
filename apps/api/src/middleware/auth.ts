import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { WorkspaceRole } from '@socialpilot/shared';
import { env } from '../config/env';
import { prisma } from '../lib/prisma';
import { ForbiddenError, UnauthorizedError } from '../lib/errors';

export interface AuthContext {
  userId: string;
  email: string;
  name: string;
  timezone: string;
  workspaceId: string;
  workspaceName: string;
  role: WorkspaceRole;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

interface JwtPayload {
  sub: string;
  email: string;
}

export function signAuthToken(user: { id: string; email: string }): string {
  return jwt.sign({ sub: user.id, email: user.email }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function setAuthCookie(res: Response, token: string): void {
  const secure = env.COOKIE_SECURE || env.NODE_ENV === 'production';
  const sameSite = secure ? ('none' as const) : ('lax' as const);
  res.cookie(env.COOKIE_NAME, token, {
    httpOnly: true,
    sameSite,
    secure,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  res.cookie('sp_logged_in', '1', {
    httpOnly: false,
    sameSite,
    secure,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res: Response): void {
  const secure = env.COOKIE_SECURE || env.NODE_ENV === 'production';
  const sameSite = secure ? ('none' as const) : ('lax' as const);
  res.clearCookie(env.COOKIE_NAME, {
    httpOnly: true,
    sameSite,
    secure,
    path: '/',
  });
  res.clearCookie('sp_logged_in', {
    httpOnly: false,
    sameSite,
    secure,
    path: '/',
  });
}

function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.[env.COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = extractToken(req);
    if (!token) {
      throw new UnauthorizedError('Authentication token missing');
    }

    let decoded: JwtPayload;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    } catch {
      throw new UnauthorizedError('Invalid or expired authentication token');
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      include: {
        memberships: {
          include: {
            workspace: {
              select: { id: true, name: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedError('Authenticated user no longer exists');
    }

    const requestedWorkspaceId = req.header('x-workspace-id')?.trim();
    if (requestedWorkspaceId) {
      const membership = user.memberships.find((m) => m.workspaceId === requestedWorkspaceId);
      if (!membership) {
        throw new ForbiddenError('Access denied for the requested workspace');
      }
      req.auth = {
        userId: user.id,
        email: user.email,
        name: user.name,
        timezone: user.timezone,
        workspaceId: membership.workspaceId,
        workspaceName: membership.workspace.name,
        role: membership.role,
      };
      return next();
    }

    const primaryMembership = user.memberships[0];
    if (!primaryMembership) {
      throw new ForbiddenError('User has no workspace membership');
    }

    req.auth = {
      userId: user.id,
      email: user.email,
      name: user.name,
      timezone: user.timezone,
      workspaceId: primaryMembership.workspaceId,
      workspaceName: primaryMembership.workspace.name,
      role: primaryMembership.role,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRole(...allowedRoles: WorkspaceRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      return next(new UnauthorizedError());
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return next(
        new ForbiddenError(
          `Role "${req.auth.role}" is not authorized for this action. Required: ${allowedRoles.join(' or ')}.`,
        ),
      );
    }
    return next();
  };
}
