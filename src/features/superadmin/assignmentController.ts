// src/features/assignment/assignmentController.ts
import { Request, Response } from 'express';
import { AppError } from '../../utils/AppError';
import { catchAsync } from '../../utils/catchAsync';
import { pool } from '../../config/db';
import { TokenPayload } from '../../utils/sendToken';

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
// HELPER – station access validation for admin (used only in delete)
// ─────────────────────────────────────────────────────────────────────────────

const canManageAssignment = async (currentUser: TokenPayload, assignmentId: number): Promise<boolean> => {
  if (currentUser.role === 'super_admin') return true;
  if (currentUser.role !== 'admin') return false;

  const assignmentRes = await pool.query(
    `SELECT a.user_id, u.station_id
     FROM spotcheck_assignments a
     JOIN users u ON a.user_id = u.id
     WHERE a.id = $1`,
    [assignmentId]
  );
  if (assignmentRes.rows.length === 0) return false;
  const userStationId = assignmentRes.rows[0].station_id;
  if (userStationId === null) return false;
  const adminStationIds = currentUser.station_ids ?? [];
  return adminStationIds.includes(userStationId);
};

// ─────────────────────────────────────────────────────────────────────────────
// ASSIGNMENT CRUD (for both super_admin and admin)
// ─────────────────────────────────────────────────────────────────────────────

export const createAssignment = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const { component_id, user_id } = req.body;

  console.log('=== createAssignment Debug ===');
  console.log('Current user role:', currentUser.role);
  console.log('Current user station_ids:', currentUser.station_ids);
  console.log('Request body:', { component_id, user_id });

  if (!component_id || !user_id) {
    throw new AppError('component_id and user_id are required', 400);
  }

  const componentIdNum = toNumber(component_id);
  const userIdNum = toNumber(user_id);
  if (componentIdNum === null || userIdNum === null) {
    throw new AppError('Invalid component_id or user_id', 400);
  }

  const userRes = await pool.query('SELECT id, station_id FROM users WHERE id = $1', [userIdNum]);
  if (userRes.rows.length === 0) throw new AppError('User not found', 404);
  const userStationId = userRes.rows[0].station_id;

  console.log('Target user station_id:', userStationId);

  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    console.log('Admin station_ids from token:', adminStationIds);
    if (adminStationIds.length === 0) {
      console.error('❌ Admin has no stations configured (station_ids empty)');
      throw new AppError('Admin has no stations configured', 403);
    }
    if (!adminStationIds.includes(userStationId)) {
      console.warn(`⚠️ User station ${userStationId} not in admin's stations:`, adminStationIds);
      throw new AppError('You can only assign to users from your assigned courts', 403);
    }
    console.log('✅ Station check passed');
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Only super_admin or admin can create assignments', 403);
  }

  const compRes = await pool.query('SELECT id FROM components WHERE id = $1', [componentIdNum]);
  if (compRes.rows.length === 0) throw new AppError('Component not found', 404);

  const existing = await pool.query(
    'SELECT id FROM spotcheck_assignments WHERE component_id = $1',
    [componentIdNum]
  );
  if (existing.rows.length > 0) {
    throw new AppError('This component is already assigned to a user. Update instead.', 409);
  }

  const result = await pool.query(
    `INSERT INTO spotcheck_assignments (component_id, user_id, assigned_by, status, assigned_at)
     VALUES ($1, $2, $3, 'pending', NOW())
     RETURNING id, component_id, user_id, assigned_by, status, assigned_at`,
    [componentIdNum, userIdNum, currentUser.id]
  );

  console.log(`✅ Assignment created: component ${componentIdNum} -> user ${userIdNum} by ${currentUser.role}`);
  res.status(201).json({ success: true, assignment: result.rows[0] });
});
export const updateAssignment = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const { id } = req.params;
  const { user_id } = req.body;

  const assignmentId = parseIdParam(id);
  if (!user_id) throw new AppError('user_id is required', 400);

  const newUserId = toNumber(user_id);
  if (newUserId === null) throw new AppError('Invalid user_id', 400);

  const existingRes = await pool.query(
    `SELECT a.id, a.component_id, u.station_id
     FROM spotcheck_assignments a
     JOIN users u ON a.user_id = u.id
     WHERE a.id = $1`,
    [assignmentId]
  );
  if (existingRes.rows.length === 0) throw new AppError('Assignment not found', 404);

  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    if (adminStationIds.length === 0) throw new AppError('Admin has no stations configured', 403);

    const newUserRes = await pool.query('SELECT station_id FROM users WHERE id = $1', [newUserId]);
    if (newUserRes.rows.length === 0) throw new AppError('New user not found', 404);
    const newUserStationId = newUserRes.rows[0].station_id;
    if (!adminStationIds.includes(newUserStationId)) {
      throw new AppError('You can only assign to users from your assigned courts', 403);
    }
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Insufficient permissions', 403);
  }

  const result = await pool.query(
    `UPDATE spotcheck_assignments
     SET user_id = $1, assigned_by = $2, assigned_at = NOW(), status = 'pending'
     WHERE id = $3
     RETURNING id, component_id, user_id, assigned_by, status, assigned_at`,
    [newUserId, currentUser.id, assignmentId]
  );

  console.log(`✅ Assignment ${assignmentId} updated to user ${newUserId} by ${currentUser.role}`);
  res.json({ success: true, assignment: result.rows[0] });
});

export const deleteAssignment = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const { id } = req.params;
  const assignmentId = parseIdParam(id);

  if (currentUser.role === 'admin') {
    const allowed = await canManageAssignment(currentUser, assignmentId);
    if (!allowed) throw new AppError('You cannot delete this assignment', 403);
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Insufficient permissions', 403);
  }

  const result = await pool.query('DELETE FROM spotcheck_assignments WHERE id = $1 RETURNING id', [assignmentId]);
  if (result.rows.length === 0) throw new AppError('Assignment not found', 404);

  console.log(`🗑️ Assignment ${assignmentId} deleted by ${currentUser.role}`);
  res.json({ success: true, message: 'Assignment deleted successfully' });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET ENDPOINTS (with role-based filtering)
// ─────────────────────────────────────────────────────────────────────────────

export const getAllAssignments = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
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
  const params: any[] = [];

  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    if (adminStationIds.length === 0) {
      return res.json({ success: true, assignments: [] });
    }
    conditions.push(`u.station_id = ANY($${params.length + 1}::int[])`);
    params.push(adminStationIds);
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Unauthorized to view assignments', 403);
  }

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
  console.log(`📦 Retrieved ${result.rows.length} assignments for ${currentUser.role}`);
  res.json({ success: true, assignments: result.rows });
});

export const getAssignmentById = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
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
  if (result.rows.length === 0) throw new AppError('Assignment not found', 404);

  const assignment = result.rows[0];

  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    if (!adminStationIds.includes(assignment.user_station_id)) {
      throw new AppError('You do not have permission to view this assignment', 403);
    }
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Unauthorized', 403);
  }

  if (assignment.form_json && typeof assignment.form_json === 'string') {
    assignment.form_json = JSON.parse(assignment.form_json);
  }

  res.json({ success: true, assignment });
});

export const getAssignmentStats = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;

  let statsQuery = `
    SELECT 
      COUNT(*) as total_assignments,
      COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
      COUNT(CASE WHEN status = 'in_progress' THEN 1 END) as in_progress,
      COUNT(CASE WHEN status = 'submitted' THEN 1 END) as submitted,
      COUNT(DISTINCT u.station_id) as stations_with_assignments,
      COUNT(DISTINCT a.user_id) as unique_inspectors
    FROM spotcheck_assignments a
    JOIN users u ON a.user_id = u.id
  `;

  const params: any[] = [];

  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    if (adminStationIds.length === 0) {
      return res.json({
        success: true,
        stats: {
          overview: { total_assignments: 0, pending: 0, in_progress: 0, submitted: 0, stations_with_assignments: 0, unique_inspectors: 0 },
          byStation: [],
          timeline: [],
        },
      });
    }
    statsQuery += ` WHERE u.station_id = ANY($1::int[])`;
    params.push(adminStationIds);
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Unauthorized', 403);
  }

  const statsResult = await pool.query(statsQuery, params);

  let byStationQuery = `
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
  `;
  const byStationParams: any[] = [];

  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    if (adminStationIds.length > 0) {
      byStationQuery += ` WHERE s.id = ANY($1::int[])`;
      byStationParams.push(adminStationIds);
    } else {
      byStationQuery += ` WHERE 1=0`;
    }
  }
  byStationQuery += ` GROUP BY s.id, s.name, s.code ORDER BY total_assignments DESC`;

  const byStationResult = await pool.query(byStationQuery, byStationParams);

  let timelineQuery = `
    SELECT 
      DATE(a.assigned_at) as date,
      COUNT(*) as total,
      COUNT(CASE WHEN a.status = 'submitted' THEN 1 END) as submitted
    FROM spotcheck_assignments a
    JOIN users u ON a.user_id = u.id
  `;
  const timelineParams: any[] = [];

  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    if (adminStationIds.length > 0) {
      timelineQuery += ` WHERE u.station_id = ANY($1::int[])`;
      timelineParams.push(adminStationIds);
    } else {
      timelineQuery += ` WHERE 1=0`;
    }
  }
  timelineQuery += ` AND a.assigned_at >= NOW() - INTERVAL '30 days'
    GROUP BY DATE(a.assigned_at)
    ORDER BY date DESC`;

  const timelineResult = await pool.query(timelineQuery, timelineParams);

  res.json({
    success: true,
    stats: {
      overview: statsResult.rows[0] || { total_assignments: 0, pending: 0, in_progress: 0, submitted: 0, stations_with_assignments: 0, unique_inspectors: 0 },
      byStation: byStationResult.rows,
      timeline: timelineResult.rows,
    },
  });
});

export const exportAssignments = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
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

  const params: any[] = [];
  let paramCounter = 1;

  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    if (adminStationIds.length === 0) {
      return res.json({ success: true, data: [] });
    }
    query += ` AND s.id = ANY($${paramCounter++}::int[])`;
    params.push(adminStationIds);
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Unauthorized', 403);
  }

  if (station_id) {
    query += ` AND s.id = $${paramCounter++}`;
    params.push(parseIdParam(station_id as string));
  }
  if (status) {
    query += ` AND a.status = $${paramCounter++}`;
    params.push(status as string);
  }

  query += ` ORDER BY a.assigned_at DESC`;

  const result = await pool.query(query, params);

  if (format === 'csv') {
    const rows = result.rows;
    if (rows.length === 0) {
      return res.send('No data');
    }
    const headers = Object.keys(rows[0]);
    const csvRows = rows.map(row => headers.map(h => JSON.stringify(row[h])).join(','));
    const csv = [headers.join(','), ...csvRows].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=assignments_export.csv');
    return res.send(csv);
  }

  res.json({ success: true, data: result.rows });
});