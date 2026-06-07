// src/utils/sendToken.ts
import { Response } from 'express';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from './AppError';
import { catchAsync } from './catchAsync';
import { pool } from '../config/db';

// Type definition expanded to handle super administrative tiers
export type UserRole = 'super_admin' | 'admin' | 'user';

export interface TokenPayload {
  id: string;
  email: string;
  role: UserRole;
  station_id?: number | null;  // ← ADD THIS
  [key: string]: any; 
}

export const signAccessToken = (payload: TokenPayload): string => {
  return jwt.sign({ ...payload }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  });
};

export const signRefreshToken = (payload: TokenPayload): string => {
  return jwt.sign({ ...payload }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
  });
};

export const sendTokenResponse = (
  user: { id: string; email: string; role: UserRole; station_id?: number | null },  // ← ADD station_id
  statusCode: number,
  res: Response
) => {
  const payload: TokenPayload = { 
    id: user.id, 
    email: user.email, 
    role: user.role,
    station_id: user.station_id  // ← ADD THIS
  };
  
  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);

  // Configure production-safe cookie settings
  const isProduction = env.NODE_ENV === 'production';
  
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'strict' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  // Strip sensitive internal tracking variables out of response payload
  res.status(statusCode).json({
    success: true,
    accessToken,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      station_id: user.station_id,  // ← ADD THIS (optional for response)
    },
  });
};


// src/controllers/authController.ts (add at the bottom)

/**
 * Refresh Access Token using the HTTP-only Refresh Token cookie
 */
export const refreshToken = catchAsync(async (req: Request, res: Response) => {
  const refreshToken = (req as any).cookies.refreshToken;
  if (!refreshToken) {
    throw new AppError('No refresh token provided', 401);
  }

  try {
    const decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as TokenPayload;

    // ← station_id added to SELECT
    const userResult = await pool.query(
      'SELECT id, email, role, station_id FROM users WHERE id = $1',
      [decoded.id]
    );
    if (userResult.rows.length === 0) {
      throw new AppError('User no longer exists', 401);
    }
    const user = userResult.rows[0];

    // ← station_id added to payload
    const payload: TokenPayload = {
      id: user.id,
      email: user.email,
      role: user.role,
      station_id: user.station_id,
    };

    const newAccessToken = signAccessToken(payload);
    const newRefreshToken = signRefreshToken(payload);

    const isProduction = env.NODE_ENV === 'production';
    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'strict' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.status(200).json({
      success: true,
      accessToken: newAccessToken,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        station_id: user.station_id, // ← added
      },
    });
  } catch (error) {
    throw new AppError('Invalid or expired refresh token', 401);
  }
});

/**
 * Logout – clear refresh token cookie
 */
export const logout = catchAsync(async (req: Request, res: Response) => {
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.NODE_ENV === 'production' ? 'strict' : 'lax',
  });
  res.status(200).json({ success: true, message: 'Logged out successfully' });
});