// src/utils/sendToken.ts
import { Response } from 'express';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from './AppError';
import { catchAsync } from './catchAsync';
import { pool } from '../config/db';

export type UserRole = 'super_admin' | 'admin' | 'user';

export interface TokenPayload {
  id          : string;
  email       : string;
  role        : UserRole;
  station_id ?: number | null;  // 'user' role — single station
  station_ids?: number[];       // 'admin' role — up to 5 stations
  [key: string]: unknown;
}

export const signAccessToken = (payload: TokenPayload): string =>
  jwt.sign({ ...payload }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  });

export const signRefreshToken = (payload: TokenPayload): string =>
  jwt.sign({ ...payload }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
  });

export const sendTokenResponse = (
  user: {
    id          : string;
    email       : string;
    role        : UserRole;
    station_id ?: number | null;
    station_ids?: number[];
  },
  statusCode: number,
  res: Response
) => {
  const payload: TokenPayload = {
    id          : user.id,
    email       : user.email,
    role        : user.role,
    station_id  : user.station_id  ?? null,
    station_ids : user.station_ids ?? [],
  };

  const accessToken  = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);

  const isProduction = env.NODE_ENV === 'production';

  res.cookie('refreshToken', refreshToken, {
    httpOnly : true,
    secure   : isProduction,
    sameSite : isProduction ? 'strict' : 'lax',
    maxAge   : 7 * 24 * 60 * 60 * 1000,
  });

  res.status(statusCode).json({
    success: true,
    accessToken,
    user: {
      id          : user.id,
      email       : user.email,
      role        : user.role,
      station_id  : user.station_id  ?? null,
      station_ids : user.station_ids ?? [],
    },
  });
};

// ─── Helper (used by refreshToken + verifyLogin in authController) ────────────
export const getAdminStationIds = async (adminId: string | number): Promise<number[]> => {
  const { rows } = await pool.query(
    'SELECT station_id FROM admin_stations WHERE admin_id = $1 ORDER BY station_id',
    [adminId]
  );
  return rows.map((r: { station_id: number }) => r.station_id);
};

/**
 * Refresh Access Token using the HTTP-only Refresh Token cookie
 */
export const refreshToken = catchAsync(async (req: Request, res: Response) => {
  const token = (req as any).cookies.refreshToken;
  if (!token) throw new AppError('No refresh token provided', 401);

  try {
    const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as TokenPayload;

    const userResult = await pool.query(
      'SELECT id, email, role, station_id FROM users WHERE id = $1',
      [decoded.id]
    );
    if (userResult.rows.length === 0) throw new AppError('User no longer exists', 401);

    const user = userResult.rows[0];

    // Reload station_ids live from DB — picks up any admin station changes immediately
    const station_ids = user.role === 'admin' ? await getAdminStationIds(user.id) : [];

    const payload: TokenPayload = {
      id          : user.id,
      email       : user.email,
      role        : user.role,
      station_id  : user.station_id,
      station_ids,
    };

    const newAccessToken  = signAccessToken(payload);
    const newRefreshToken = signRefreshToken(payload);

    const isProduction = env.NODE_ENV === 'production';
    res.cookie('refreshToken', newRefreshToken, {
      httpOnly : true,
      secure   : isProduction,
      sameSite : isProduction ? 'strict' : 'lax',
      maxAge   : 7 * 24 * 60 * 60 * 1000,
    });

    res.status(200).json({
      success     : true,
      accessToken : newAccessToken,
      user: {
        id          : user.id,
        email       : user.email,
        role        : user.role,
        station_id  : user.station_id,
        station_ids,
      },
    });
  } catch (error) {
    throw new AppError('Invalid or expired refresh token', 401);
  }
});

/**
 * Logout — clear refresh token cookie
 */
export const logout = catchAsync(async (req: Request, res: Response) => {
  res.clearCookie('refreshToken', {
    httpOnly : true,
    secure   : env.NODE_ENV === 'production',
    sameSite : env.NODE_ENV === 'production' ? 'strict' : 'lax',
  });
  res.status(200).json({ success: true, message: 'Logged out successfully' });
});