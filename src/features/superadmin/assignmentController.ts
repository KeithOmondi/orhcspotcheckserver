// src/features/super-admin/controllers/assignmentController.ts
import { Request, Response } from 'express';
import { AppError } from '../../utils/AppError';
import { catchAsync } from '../../utils/catchAsync';
import { pool } from '../../config/db';

const toNumber = (id: string | number | null | undefined): number | null => {
  if (id === null || id === undefined) return null;
  const n = typeof id === 'string' ? parseInt(id, 10) : id;
  return isNaN(n) ? null : n;
};

const parseIdParam = (id: string | string[] | undefined): number => {
  if (!id) throw new AppError('ID parameter is required', 400);
  const idStr = Array.isArray(id) ? id[0] : id;
  const num = parseInt(idStr, 10);
  if (isNaN(num)) throw new AppError('Invalid ID format', 400);
  return num;
};

// ─────────────────────────────────────────────────────────────────────────────
// ASSIGNMENT MANAGEMENT (SUPER ADMIN - READ ONLY)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Get all assignments across all stations (super admin view)
 * Can filter by station, user, component, status
 */
export const getAllAssignments = catchAsync(async (req: Request, res: Response) => {
  const { station_id, user_id, component_id, status } = req.query;

  let query = `
    SELECT 
      a.id,
      a.component_id,
      a.user_id,
      a.assigned_by,
      a.status,
      a.assigned_at,
      a.submitted_at,
      a.answers,
      c.name AS component_name,
      c.section AS component_section,
      u.email AS user_email,
      u.full_name AS user_full_name,
      u.pj_number AS user_pj_number,
      u.station_id AS user_station_id,
      s.name AS station_name,
      s.code AS station_code,
      assigned.email AS assigned_by_email,
      assigned.full_name AS assigned_by_name
    FROM spotcheck_assignments a
    JOIN components c ON a.component_id = c.id
    JOIN users u ON a.user_id = u.id
    JOIN stations s ON u.station_id = s.id
    JOIN users assigned ON a.assigned_by = assigned.id
  `;
  
  const conditions: string[] = [];
  const params: (string | number | null)[] = [];

  if (station_id) {
    conditions.push(`u.station_id = $${params.length + 1}`);
    params.push(parseIdParam(station_id as string));
  }
  if (user_id) {
    conditions.push(`a.user_id = $${params.length + 1}`);
    params.push(parseIdParam(user_id as string));
  }
  if (component_id) {
    conditions.push(`a.component_id = $${params.length + 1}`);
    params.push(parseIdParam(component_id as string));
  }
  if (status) {
    conditions.push(`a.status = $${params.length + 1}`);
    params.push(status as string);
  }

  if (conditions.length) {
    query += ' WHERE ' + conditions.join(' AND ');
  }
  
  query += ' ORDER BY a.assigned_at DESC';

  const result = await pool.query(query, params);
  
  console.log(`📦 Super Admin: Retrieved ${result.rows.length} assignments across all stations`);
  res.json({ success: true, assignments: result.rows });
});

/**
 * Get a single assignment by ID (super admin view)
 */
export const getAssignmentById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const assignmentId = parseIdParam(id);

  const query = `
    SELECT 
      a.*,
      c.name AS component_name,
      c.section AS component_section,
      c.form_json,
      u.email AS user_email,
      u.full_name AS user_full_name,
      u.pj_number AS user_pj_number,
      u.station_id AS user_station_id,
      s.name AS station_name,
      s.code AS station_code,
      assigned.email AS assigned_by_email,
      assigned.full_name AS assigned_by_name
    FROM spotcheck_assignments a
    JOIN components c ON a.component_id = c.id
    JOIN users u ON a.user_id = u.id
    JOIN stations s ON u.station_id = s.id
    JOIN users assigned ON a.assigned_by = assigned.id
    WHERE a.id = $1
  `;
  
  const result = await pool.query(query, [assignmentId]);
  
  if (result.rows.length === 0) {
    throw new AppError('Assignment not found', 404);
  }

  const assignment = result.rows[0];
  // Parse form_json if it's a string
  if (assignment.form_json && typeof assignment.form_json === 'string') {
    assignment.form_json = JSON.parse(assignment.form_json);
  }

  res.json({ success: true, assignment });
});

/**
 * Get assignment statistics across all stations
 */
export const getAssignmentStats = catchAsync(async (req: Request, res: Response) => {
  const statsQuery = `
    SELECT 
      COUNT(*) as total_assignments,
      COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
      COUNT(CASE WHEN status = 'in_progress' THEN 1 END) as in_progress,
      COUNT(CASE WHEN status = 'submitted' THEN 1 END) as submitted,
      COUNT(DISTINCT station_id) as stations_with_assignments,
      COUNT(DISTINCT user_id) as unique_inspectors
    FROM spotcheck_assignments a
    JOIN users u ON a.user_id = u.id
  `;
  
  const statsResult = await pool.query(statsQuery);
  
  // Get assignments by station
  const byStationQuery = `
    SELECT 
      s.id,
      s.name,
      s.code,
      COUNT(a.id) as total_assignments,
      COUNT(CASE WHEN a.status = 'pending' THEN 1 END) as pending,
      COUNT(CASE WHEN a.status = 'in_progress' THEN 1 END) as in_progress,
      COUNT(CASE WHEN a.status = 'submitted' THEN 1 END) as submitted
    FROM stations s
    LEFT JOIN users u ON u.station_id = s.id
    LEFT JOIN spotcheck_assignments a ON a.user_id = u.id
    GROUP BY s.id, s.name, s.code
    ORDER BY total_assignments DESC
  `;
  
  const byStationResult = await pool.query(byStationQuery);
  
  // Get assignments by status over time (last 30 days)
  const timelineQuery = `
    SELECT 
      DATE(assigned_at) as date,
      COUNT(*) as total,
      COUNT(CASE WHEN status = 'submitted' THEN 1 END) as submitted
    FROM spotcheck_assignments
    WHERE assigned_at >= NOW() - INTERVAL '30 days'
    GROUP BY DATE(assigned_at)
    ORDER BY date DESC
  `;
  
  const timelineResult = await pool.query(timelineQuery);
  
  res.json({
    success: true,
    stats: {
      overview: statsResult.rows[0],
      byStation: byStationResult.rows,
      timeline: timelineResult.rows
    }
  });
});

/**
 * Export assignments data (CSV/JSON) for reporting
 */
export const exportAssignments = catchAsync(async (req: Request, res: Response) => {
  const { format = 'json', station_id, status } = req.query;
  
  let query = `
    SELECT 
      a.id,
      a.status,
      a.assigned_at,
      a.submitted_at,
      c.name as component_name,
      c.section as component_section,
      u.full_name as inspector_name,
      u.email as inspector_email,
      u.pj_number as inspector_pj,
      s.name as station_name,
      s.code as station_code,
      assigned.full_name as assigned_by
    FROM spotcheck_assignments a
    JOIN components c ON a.component_id = c.id
    JOIN users u ON a.user_id = u.id
    JOIN stations s ON u.station_id = s.id
    JOIN users assigned ON a.assigned_by = assigned.id
    WHERE 1=1
  `;
  
  const params: (string | number)[] = [];
  let paramCounter = 1;
  
  if (station_id) {
    query += ` AND s.id = $${paramCounter++}`;
    params.push(station_id as string);
  }
  if (status) {
    query += ` AND a.status = $${paramCounter++}`;
    params.push(status as string);
  }
  
  query += ` ORDER BY a.assigned_at DESC`;
  
  const result = await pool.query(query, params);
  
  if (format === 'csv') {
    // Return as CSV
    const csvRows = result.rows.map(row => Object.values(row).join(','));
    const csv = [Object.keys(result.rows[0] || {}).join(','), ...csvRows].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=assignments_export.csv');
    return res.send(csv);
  }
  
  // Default: JSON
  res.json({ success: true, data: result.rows });
});