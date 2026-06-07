// src/middlewares/errorMiddleware.ts
import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';

interface CustomError extends Error {
  statusCode?: number;
  status?: string;
  isOperational?: boolean;
  code?: string | number; // For database/driver specific errors
}

export const globalErrorHandler = (
  err: CustomError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  err.statusCode = err.statusCode || 500;
  err.status = err.status || 'error';

  if (env.NODE_ENV === 'development') {
    res.status(err.statusCode).json({
      status: err.status,
      error: err,
      message: err.message,
      stack: err.stack,
    });
  } else {
    // Production Mode
    if (err.isOperational) {
      // Known operational errors (e.g., Validation failures, invalid route)
      res.status(err.statusCode).json({
        status: err.status,
        message: err.message,
      });
    } else {
      // Unknown programmer/system bugs (Don't leak details)
      console.error('❌ CRITICAL ERROR:', err);
      res.status(500).json({
        status: 'error',
        message: 'Something went wrong on our end.',
      });
    }
  }
};