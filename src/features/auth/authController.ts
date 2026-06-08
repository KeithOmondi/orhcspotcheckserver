// src/controllers/authController.ts
import { Request, Response } from 'express';
import crypto from 'crypto';
import { catchAsync } from '../../utils/catchAsync';
import { AppError } from '../../utils/AppError';
import { pool } from '../../config/db';
import { generateOTP } from '../../utils/sendOTP';
import { sendOtpMail } from '../../utils/sendMail';
import { sendTokenResponse } from '../../utils/sendToken';

// ─── Helper: fetch admin's station_ids from junction table ───────────────────
const getAdminStationIds = async (adminId: string | number): Promise<number[]> => {
  const { rows } = await pool.query(
    'SELECT station_id FROM admin_stations WHERE admin_id = $1 ORDER BY station_id',
    [adminId]
  );
  return rows.map((r: { station_id: number }) => r.station_id);
};

/**
 * Super Admin: Create a new user account
 *
 * Body for role='admin' : { full_name, email, pj_number, role, station_ids: number[] }
 * Body for role='user'  : { full_name, email, pj_number, role, station_id: number }
 * Body for role='super_admin': no station required
 */
export const createUser = catchAsync(async (req: Request, res: Response) => {
  const { full_name, email, pj_number, role, station_id, station_ids } = req.body;

  if (!full_name || !email || !pj_number) {
    throw new AppError('full_name, email, and pj_number are required.', 400);
  }

  const assignedRole = (role ?? 'user') as string;

  // ── Validate station requirements by role ────────────────────────────────
  if (assignedRole === 'admin') {
    const ids: number[] = Array.isArray(station_ids) ? station_ids : [];
    if (ids.length === 0) {
      throw new AppError('At least one station_id is required when creating an admin account.', 400);
    }
    if (ids.length > 5) {
      throw new AppError('An admin can be assigned to a maximum of 5 stations.', 400);
    }

    // Validate all station IDs exist
    const { rows: foundStations } = await pool.query(
      'SELECT id FROM stations WHERE id = ANY($1::int[])',
      [ids]
    );
    if (foundStations.length !== ids.length) {
      throw new AppError('One or more of the specified stations do not exist.', 404);
    }
  }

  if (assignedRole === 'user') {
    if (!station_id) {
      throw new AppError('A station_id is required when creating a user account.', 400);
    }
    const { rows } = await pool.query('SELECT id FROM stations WHERE id = $1', [station_id]);
    if (rows.length === 0) {
      throw new AppError('The specified station does not exist.', 404);
    }
  }

  // ── Prevent duplicates ───────────────────────────────────────────────────
  const existing = await pool.query(
    'SELECT id FROM users WHERE UPPER(pj_number) = UPPER($1) OR LOWER(email) = LOWER($2)',
    [pj_number.trim(), email.trim()]
  );
  if (existing.rows.length > 0) {
    throw new AppError('A user with that PJ number or email already exists.', 409);
  }

  // ── Insert user ──────────────────────────────────────────────────────────
  // Admins: station_id stays NULL — their stations live in admin_stations
  // Users : station_id is set directly on the users row
  const insertStationId = assignedRole === 'user' ? (station_id ?? null) : null;

  const result = await pool.query(
    `INSERT INTO users (full_name, email, pj_number, role, station_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, full_name, email, pj_number, role, station_id, created_at`,
    [
      full_name.trim(),
      email.trim().toLowerCase(),
      pj_number.trim().toUpperCase(),
      assignedRole,
      insertStationId,
    ]
  );

  const newUser = result.rows[0];

  // ── Insert admin_stations rows for admin role ────────────────────────────
  if (assignedRole === 'admin') {
    const ids: number[] = Array.isArray(station_ids) ? station_ids : [];
    const insertValues = ids.map((_, i) => `($1, $${i + 2})`).join(', ');
    await pool.query(
      `INSERT INTO admin_stations (admin_id, station_id) VALUES ${insertValues}`,
      [newUser.id, ...ids]
    );
    newUser.station_ids = ids;
  }

  res.status(201).json({
    success: true,
    message: 'User account created successfully.',
    data: newUser,
  });
});

/**
 * Phase 1: Request an OTP code using a PJ Number
 */
export const requestLogin = catchAsync(async (req: Request, res: Response) => {
  const { pj_number } = req.body;

  if (!pj_number) throw new AppError('Please provide a valid PJ Number', 400);

  const userResult = await pool.query(
    'SELECT id, email, pj_number, full_name FROM users WHERE UPPER(pj_number) = UPPER($1)',
    [pj_number.trim()]
  );

  if (userResult.rows.length === 0) {
    return res.status(200).json({
      success: true,
      message: 'If your registration details match, a verification code has been dispatched to your registered email.',
    });
  }

  const user = userResult.rows[0];
  const { rawOTP, hashedOTP, expiresAt } = generateOTP(10);

  await pool.query(
    'UPDATE users SET hashed_otp = $1, otp_expires_at = $2 WHERE id = $3',
    [hashedOTP, expiresAt, user.id]
  );

  try {
    await sendOtpMail(user.email, user.pj_number, rawOTP);
  } catch (error) {
    await pool.query('UPDATE users SET hashed_otp = NULL, otp_expires_at = NULL WHERE id = $1', [user.id]);
    console.error('Brevo Delivery Error: ', error);
    throw new AppError('Mailing server encountered an issue processing code delivery.', 500);
  }

  res.status(200).json({
    success: true,
    message: 'If your registration details match, a verification code has been dispatched to your registered email.',
  });
});

/**
 * Phase 2: Verify OTP and issue tokens
 * — Loads station_ids from admin_stations for admin role
 */
export const verifyLogin = catchAsync(async (req: Request, res: Response) => {
  const { pj_number, otp } = req.body;

  if (!pj_number || !otp) {
    throw new AppError('Please provide both your PJ Number and the 6-digit verification code.', 400);
  }

  const userResult = await pool.query(
    `SELECT id, email, role, full_name, pj_number, station_id, hashed_otp, otp_expires_at
     FROM users WHERE UPPER(pj_number) = UPPER($1)`,
    [pj_number.trim()]
  );

  if (userResult.rows.length === 0) {
    throw new AppError('Invalid credentials or code combination.', 401);
  }

  const user = userResult.rows[0];

  if (!user.hashed_otp || !user.otp_expires_at) {
    throw new AppError('No active authentication challenge found. Please request a new code.', 400);
  }
  if (new Date() > new Date(user.otp_expires_at)) {
    throw new AppError('The verification code has expired. Please request a new one.', 401);
  }

  const inputHash = crypto.createHash('sha256').update(otp.trim()).digest('hex');
  if (inputHash !== user.hashed_otp) {
    throw new AppError('Invalid credentials or code combination.', 401);
  }

  await pool.query('UPDATE users SET hashed_otp = NULL, otp_expires_at = NULL WHERE id = $1', [user.id]);

  // Load station_ids for admin role
  const station_ids = user.role === 'admin' ? await getAdminStationIds(user.id) : [];
  console.log('Admin ID:', user.id, 'Station IDs from DB:', station_ids);

  sendTokenResponse(
    {
      id          : user.id,
      email       : user.email,
      role        : user.role,
      station_id  : user.station_id,
      station_ids,
    },
    200,
    res
  );
});