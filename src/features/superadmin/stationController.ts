// src/features/super-admin/controllers/stationController.ts
import { Request, Response } from 'express';
import { catchAsync } from '../../utils/catchAsync';
import { AppError } from '../../utils/AppError';
import { pool } from '../../config/db';
import { TokenPayload } from '../../utils/sendToken';

// ─────────────────────────────────────────────────────────────────────────────
// Station Management
// ─────────────────────────────────────────────────────────────────────────────

export const createStation = catchAsync(async (req: Request, res: Response) => {
  const { name, code } = req.body;
  
  if (!name || !code) {
    throw new AppError('Name and code are required', 400);
  }

  const existing = await pool.query(
    'SELECT id FROM stations WHERE name = $1 OR code = $2',
    [name, code]
  );
  
  if (existing.rows.length) {
    throw new AppError('Station name or code already exists', 400);
  }

  const result = await pool.query(
    'INSERT INTO stations (name, code) VALUES ($1, $2) RETURNING *',
    [name, code]
  );
  
  console.log(`✅ Station created: ${name} (${code})`);
  res.status(201).json({ success: true, data: result.rows[0] });
});

export const getStations = catchAsync(async (req: Request, res: Response) => {
  const result = await pool.query('SELECT * FROM stations ORDER BY name');
  console.log(`📦 Retrieved ${result.rows.length} stations`);
  res.status(200).json({ success: true, data: result.rows });
});

export const getStationById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await pool.query('SELECT * FROM stations WHERE id = $1', [id]);
  
  if (result.rows.length === 0) {
    throw new AppError('Station not found', 404);
  }
  
  res.status(200).json({ success: true, data: result.rows[0] });
});

export const updateStation = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, code } = req.body;
  
  const result = await pool.query(
    `UPDATE stations
     SET name = COALESCE($1, name), 
         code = COALESCE($2, code),
         updated_at = NOW()
     WHERE id = $3 
     RETURNING *`,
    [name, code, id]
  );
  
  if (result.rows.length === 0) {
    throw new AppError('Station not found', 404);
  }
  
  console.log(`✅ Station updated: ${result.rows[0].name}`);
  res.status(200).json({ success: true, data: result.rows[0] });
});

export const deleteStation = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;

  // Check if any admins are assigned to this station
  const adminCheck = await pool.query(
    'SELECT id FROM users WHERE station_id = $1 AND role = $2',
    [id, 'admin']
  );
  
  if (adminCheck.rows.length > 0) {
    throw new AppError(
      `Cannot delete station: ${adminCheck.rows.length} admin(s) are still assigned to it. Reassign or delete them first.`,
      400
    );
  }

  const result = await pool.query(
    'DELETE FROM stations WHERE id = $1 RETURNING id',
    [id]
  );
  
  if (result.rows.length === 0) {
    throw new AppError('Station not found', 404);
  }
  
  console.log(`🗑️ Station deleted: ID ${id}`);
  res.status(204).send();
});

