// src/features/admin/controllers/userController.ts
import { Request, Response } from 'express';
import { catchAsync } from '../../utils/catchAsync';
import { TokenPayload } from '../../utils/sendToken';
import { AppError } from '../../utils/AppError';
import { pool } from '../../config/db';

const toNumber = (id: string | number | null | undefined): number | null => {
  if (id === null || id === undefined) return null;
  const n = typeof id === 'string' ? parseInt(id, 10) : id;
  return isNaN(n) ? null : n;
};

// ─── Helper: get admin's station IDs from junction table ─────────────────────
const getAdminStationIds = async (adminId: string | number): Promise<number[]> => {
  const { rows } = await pool.query(
    'SELECT station_id FROM admin_stations WHERE admin_id = $1',
    [adminId]
  );
  return rows.map((r: { station_id: number }) => r.station_id);
};

// ─── Helper: verify admin has access to a given station ──────────────────────
const adminOwnsStation = async (adminId: string | number, stationId: number): Promise<boolean> => {
  const { rows } = await pool.query(
    'SELECT 1 FROM admin_stations WHERE admin_id = $1 AND station_id = $2',
    [adminId, stationId]
  );
  return rows.length > 0;
};

// ────────────────────────────────────────────────────────────
// GET /users
// Returns users belonging to ANY of the admin's stations
// ────────────────────────────────────────────────────────────
export const getUsers = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const { role } = req.query;

  const params: (string | number | number[] | null)[] = [];
  const conditions: string[] = [];

  let query = `
    SELECT id, email, full_name, role, pj_number, station_id, created_at
    FROM users
  `;

  if (currentUser.role === 'admin') {
    const stationIds = await getAdminStationIds(currentUser.id);
    if (stationIds.length === 0) {
      return res.json({ success: true, users: [] });
    }
    params.push(stationIds as unknown as number);
    conditions.push(`station_id = ANY($${params.length}::int[])`);
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Unauthorized to view users', 403);
  }

  if (role) {
    params.push(role as string);
    conditions.push(`role = $${params.length}`);
  }

  if (conditions.length) query += ' WHERE ' + conditions.join(' AND ');
  query += ' ORDER BY created_at DESC';

  const { rows } = await pool.query(query, params);
  res.json({ success: true, users: rows });
});

// ────────────────────────────────────────────────────────────
// GET /users/:id
// ────────────────────────────────────────────────────────────
export const getUserById = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const userId = toNumber(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  if (userId === null) throw new AppError('Invalid user ID', 400);

  const { rows } = await pool.query(
    `SELECT id, email, full_name, role, pj_number, station_id, created_at
     FROM users WHERE id = $1`,
    [userId]
  );
  if (!rows.length) throw new AppError('User not found', 404);

  const user = rows[0];

  if (currentUser.role === 'admin') {
    if (!user.station_id) throw new AppError('Unauthorized to view this user', 403);
    const hasAccess = await adminOwnsStation(currentUser.id, user.station_id);
    if (!hasAccess) throw new AppError('Unauthorized to view this user', 403);
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Unauthorized', 403);
  }

  res.json({ success: true, user });
});

// ────────────────────────────────────────────────────────────
// POST /users  (admin creates a user within one of their stations)
// ────────────────────────────────────────────────────────────
export const createUser = catchAsync(async (req: Request, res: Response) => {
  const { email, full_name, role, pj_number, station_id } = req.body;
  const currentUser = req.user as TokenPayload;

  if (!email || !full_name || !role) {
    throw new AppError('email, full_name and role are required', 400);
  }

  const allowedRoles = ['super_admin', 'admin', 'user'];
  if (!allowedRoles.includes(role)) {
    throw new AppError(`Invalid role. Allowed: ${allowedRoles.join(', ')}`, 400);
  }
  if (['super_admin', 'admin'].includes(role) && currentUser.role !== 'super_admin') {
    throw new AppError('Only super_admin can create admin or super_admin accounts', 403);
  }

  let targetStationId: number | null = toNumber(station_id);

  if (currentUser.role === 'admin') {
    const adminStationIds = await getAdminStationIds(currentUser.id);
    if (adminStationIds.length === 0) {
      throw new AppError('Admin has no stations configured', 403);
    }

    if (targetStationId !== null) {
      // Validate the requested station belongs to this admin
      if (!adminStationIds.includes(targetStationId)) {
        throw new AppError('Admin can only create users within their assigned stations', 403);
      }
    } else {
      // Default to first station if none specified
      targetStationId = adminStationIds[0];
    }
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Only super_admin or admin can create users', 403);
  }

  const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.rows.length) throw new AppError('A user with this email already exists', 409);

  const { rows } = await pool.query(
    `INSERT INTO users (email, full_name, role, pj_number, station_id, created_at)
     VALUES ($1, $2, $3, $4, $5, NOW())
     RETURNING id, email, full_name, role, pj_number, station_id, created_at`,
    [email, full_name, role, pj_number ?? null, targetStationId]
  );

  res.status(201).json({ success: true, user: rows[0] });
});

// ────────────────────────────────────────────────────────────
// PATCH /users/:id
// ────────────────────────────────────────────────────────────
export const updateUser = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const userId = toNumber(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  if (userId === null) throw new AppError('Invalid user ID', 400);

  const existing = await pool.query(
    'SELECT id, role, station_id FROM users WHERE id = $1',
    [userId]
  );
  if (!existing.rows.length) throw new AppError('User not found', 404);

  const targetUser = existing.rows[0];

  if (currentUser.role === 'admin') {
    if (!targetUser.station_id) throw new AppError('Unauthorized to update this user', 403);
    const hasAccess = await adminOwnsStation(currentUser.id, targetUser.station_id);
    if (!hasAccess) throw new AppError('Admin can only update users within their assigned stations', 403);
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Unauthorized to update users', 403);
  }

  const { email, full_name, role, pj_number, station_id } = req.body;

  if (role) {
    const allowedRoles = ['super_admin', 'admin', 'user'];
    if (!allowedRoles.includes(role)) throw new AppError(`Invalid role. Allowed: ${allowedRoles.join(', ')}`, 400);
    if (['super_admin', 'admin'].includes(role) && currentUser.role !== 'super_admin') {
      throw new AppError('Only super_admin can assign admin or super_admin roles', 403);
    }
  }

  const fields: string[] = [];
  const params: (string | number | null)[] = [];

  if (email)     { fields.push(`email     = $${params.length + 1}`); params.push(email); }
  if (full_name) { fields.push(`full_name = $${params.length + 1}`); params.push(full_name); }
  if (role)      { fields.push(`role      = $${params.length + 1}`); params.push(role); }
  if (pj_number !== undefined) { fields.push(`pj_number = $${params.length + 1}`); params.push(pj_number ?? null); }
  if (station_id !== undefined && currentUser.role === 'super_admin') {
    fields.push(`station_id = $${params.length + 1}`);
    params.push(toNumber(station_id));
  }

  if (!fields.length) throw new AppError('No fields provided to update', 400);

  params.push(userId);
  const { rows } = await pool.query(
    `UPDATE users SET ${fields.join(', ')} WHERE id = $${params.length}
     RETURNING id, email, full_name, role, pj_number, station_id, created_at`,
    params
  );

  res.json({ success: true, user: rows[0] });
});

// ────────────────────────────────────────────────────────────
// DELETE /users/:id
// ────────────────────────────────────────────────────────────
export const deleteUser = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const userId = toNumber(Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
  if (userId === null) throw new AppError('Invalid user ID', 400);
  if (userId === toNumber(currentUser.id)) throw new AppError('You cannot delete your own account', 400);

  const existing = await pool.query(
    'SELECT id, role, station_id FROM users WHERE id = $1',
    [userId]
  );
  if (!existing.rows.length) throw new AppError('User not found', 404);

  const targetUser = existing.rows[0];

  if (currentUser.role === 'admin') {
    if (!targetUser.station_id) throw new AppError('Unauthorized to delete this user', 403);
    const hasAccess = await adminOwnsStation(currentUser.id, targetUser.station_id);
    if (!hasAccess) throw new AppError('Admin can only delete users within their assigned stations', 403);
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Unauthorized to delete users', 403);
  }

  if (['super_admin', 'admin'].includes(targetUser.role) && currentUser.role !== 'super_admin') {
    throw new AppError('Only super_admin can delete admin accounts', 403);
  }

  await pool.query('DELETE FROM users WHERE id = $1', [userId]);
  res.json({ success: true, message: 'User deleted successfully' });
});