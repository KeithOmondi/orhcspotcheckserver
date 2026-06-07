// src/middlewares/authMiddleware.ts
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { catchAsync } from '../utils/catchAsync';
import { TokenPayload, UserRole } from '../utils/sendToken';

// Extend Express Request declaration to hold the authorized user payload contextually
declare global {
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

export const protect = catchAsync(async (req: Request, res: Response, next: NextFunction) => {
  let token: string | undefined;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    throw new AppError('You are not logged in. Please log in to get access.', 401);
  }

  try {
    // Validate the signature and token freshness
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as TokenPayload;
    
    // Attach user profile context directly onto the request sequence
    req.user = decoded;
    next();
  } catch (error) {
    throw new AppError('Invalid or expired access token.', 401);
  }
});

// Restrict access specifically to allowed roles (e.g., authorize('admin'))
export const authorize = (...allowedRoles: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Authentication context missing.', 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to perform this action.', 403));
    }

    next();
  };
};