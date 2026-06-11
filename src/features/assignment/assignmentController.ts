// src/features/admin/controllers/assignmentController.ts
import { Request, Response } from 'express';
import { AppError } from '../../utils/AppError';
import { catchAsync } from '../../utils/catchAsync';
import { TokenPayload } from '../../utils/sendToken';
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

// ────────────────────────────────────────────────────────────
// ASSIGNMENT MANAGEMENT — ADMIN (with station_ids support)
// ────────────────────────────────────────────────────────────

export const assignComponent = catchAsync(async (req: Request, res: Response) => {
  const { component_id, user_id } = req.body;
  const currentUser = req.user as TokenPayload;

  console.log('=== assignComponent Debug ===');
  console.log('Current user role:', currentUser.role);
  console.log('Current user station_ids:', currentUser.station_ids);
  console.log('Request:', { component_id, user_id });

  if (!component_id || !user_id) {
    throw new AppError('component_id and user_id are required', 400);
  }

  const compIdNum = toNumber(component_id);
  const userIdNum = toNumber(user_id);
  if (compIdNum === null || userIdNum === null) {
    throw new AppError('Invalid component or user ID', 400);
  }

  const compCheck = await pool.query('SELECT id FROM components WHERE id = $1', [compIdNum]);
  if (compCheck.rows.length === 0) throw new AppError('Component not found', 404);

  const userCheck = await pool.query('SELECT id, station_id FROM users WHERE id = $1', [userIdNum]);
  if (userCheck.rows.length === 0) throw new AppError('User not found', 404);
  const userStationId = userCheck.rows[0].station_id;
  console.log('Target user station_id:', userStationId);

  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    if (adminStationIds.length === 0) {
      console.error('❌ Admin has no stations configured');
      throw new AppError('Admin has no stations configured', 403);
    }
    if (!adminStationIds.includes(userStationId)) {
      console.warn(`⚠️ User station ${userStationId} not in admin's stations:`, adminStationIds);
      throw new AppError('Admin can only assign components to users in their assigned courts', 403);
    }
    console.log('✅ Station check passed (using station_ids array)');
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Insufficient permissions to assign components', 403);
  }

  const existing = await pool.query(
    'SELECT id FROM spotcheck_assignments WHERE component_id = $1',
    [compIdNum]
  );
  if (existing.rows.length > 0) {
    throw new AppError('This component is already assigned. Use update instead.', 409);
  }

  const result = await pool.query(
    `INSERT INTO spotcheck_assignments (component_id, user_id, assigned_by, status, assigned_at)
     VALUES ($1, $2, $3, 'pending', NOW())
     RETURNING *`,
    [compIdNum, userIdNum, currentUser.id]
  );

  console.log(`✅ Assignment created: component ${compIdNum} -> user ${userIdNum}`);
  res.status(201).json({ success: true, assignment: result.rows[0] });
});

export const getAssignments = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const { user_id, component_id, status, station_id } = req.query;

  let query = `
    SELECT a.*,
           c.name AS component_name,
           u.email AS user_email,
           u.full_name AS user_full_name,
           assigned.email AS assigned_by_email,
           assigned.full_name AS assigned_by_name
    FROM spotcheck_assignments a
    JOIN components c ON a.component_id = c.id
    JOIN users u ON a.user_id = u.id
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

  if (station_id && currentUser.role === 'super_admin') {
    conditions.push(`u.station_id = $${params.length + 1}`);
    params.push(parseInt(station_id as string, 10));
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
  res.json({ success: true, assignments: result.rows });
});

export const getAssignmentById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const currentUser = req.user as TokenPayload;
  const assignmentId = parseIdParam(id);

  const query = `
    SELECT a.*,
           c.name AS component_name,
           c.form_json,
           u.email AS user_email,
           u.full_name AS user_full_name,
           u.station_id AS user_station_id,
           assigned.email AS assigned_by_email,
           assigned.full_name AS assigned_by_name
    FROM spotcheck_assignments a
    JOIN components c ON a.component_id = c.id
    JOIN users u ON a.user_id = u.id
    JOIN users assigned ON a.assigned_by = assigned.id
    WHERE a.id = $1
  `;
  const result = await pool.query(query, [assignmentId]);
  if (result.rows.length === 0) throw new AppError('Assignment not found', 404);

  const assignment = result.rows[0];

  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    const userStationId = assignment.user_station_id;
    if (adminStationIds.length === 0 || !adminStationIds.includes(userStationId)) {
      throw new AppError('Access denied to this assignment', 403);
    }
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Unauthorized', 403);
  }

  res.json({ success: true, assignment });
});

export const updateAssignment = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { status, user_id, answers } = req.body;
  const currentUser = req.user as TokenPayload;
  const assignmentId = parseIdParam(id);

  const assignmentCheck = await pool.query(
    `SELECT a.*, u.station_id AS user_station_id
     FROM spotcheck_assignments a
     JOIN users u ON a.user_id = u.id
     WHERE a.id = $1`,
    [assignmentId]
  );
  if (assignmentCheck.rows.length === 0) throw new AppError('Assignment not found', 404);
  const assignment = assignmentCheck.rows[0];

  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    if (adminStationIds.length === 0 || !adminStationIds.includes(assignment.user_station_id)) {
      throw new AppError('Access denied to this assignment', 403);
    }
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Insufficient permissions', 403);
  }

  if (assignment.status === 'submitted' && status && status !== 'submitted') {
    if (currentUser.role !== 'super_admin') {
      throw new AppError('Only super_admin can reopen a submitted assignment', 403);
    }
  }

  const updates: string[] = [];
  const values: (string | number | object | null)[] = [];
  let paramCounter = 1;

  if (status) {
    const validStatuses = ['pending', 'in_progress', 'submitted'];
    if (!validStatuses.includes(status)) {
      throw new AppError(`Invalid status. Must be one of: ${validStatuses.join(', ')}`, 400);
    }
    updates.push(`status = $${paramCounter++}`);
    values.push(status);
  }

  if (user_id) {
    const newUserId = parseIdParam(user_id);
    const newUser = await pool.query('SELECT station_id FROM users WHERE id = $1', [newUserId]);
    if (newUser.rows.length === 0) throw new AppError('New user not found', 404);
    const newUserStation = newUser.rows[0].station_id;

    if (currentUser.role === 'admin') {
      const adminStationIds = currentUser.station_ids ?? [];
      if (adminStationIds.length === 0 || !adminStationIds.includes(newUserStation)) {
        throw new AppError('Cannot reassign to user outside your assigned courts', 403);
      }
    }
    updates.push(`user_id = $${paramCounter++}`);
    values.push(newUserId);
  }

  if (answers !== undefined) {
    if (typeof answers !== 'object' || Array.isArray(answers)) {
      throw new AppError('answers must be a JSON object', 400);
    }
    updates.push(`answers = $${paramCounter++}`);
    values.push(answers);
  }

  if (updates.length === 0) throw new AppError('Nothing to update', 400);

  values.push(assignmentId);
  const updateQuery = `
    UPDATE spotcheck_assignments
    SET ${updates.join(', ')}
    WHERE id = $${paramCounter}
    RETURNING *
  `;
  const result = await pool.query(updateQuery, values);
  res.json({ success: true, assignment: result.rows[0] });
});

export const deleteAssignment = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const currentUser = req.user as TokenPayload;
  const assignmentId = parseIdParam(id);

  const assignmentCheck = await pool.query(
    `SELECT a.user_id, u.station_id
     FROM spotcheck_assignments a
     JOIN users u ON a.user_id = u.id
     WHERE a.id = $1`,
    [assignmentId]
  );
  if (assignmentCheck.rows.length === 0) throw new AppError('Assignment not found', 404);
  const { station_id: userStationId } = assignmentCheck.rows[0];

  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    if (adminStationIds.length === 0 || !adminStationIds.includes(userStationId)) {
      throw new AppError('Access denied', 403);
    }
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Insufficient permissions', 403);
  }

  await pool.query('DELETE FROM spotcheck_assignments WHERE id = $1', [assignmentId]);
  res.status(204).send();
});

// ────────────────────────────────────────────────────────────
// ASSIGNMENT MANAGEMENT — USER (field inspector)
// These remain unchanged because they only concern the logged‑in user.
// ────────────────────────────────────────────────────────────

export const getMyAssignments = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const { status } = req.query;

  const conditions: string[] = ['a.user_id = $1'];
  const params: (string | number)[] = [currentUser.id];

  if (status) {
    const validStatuses = ['pending', 'in_progress', 'submitted'];
    if (!validStatuses.includes(status as string)) {
      throw new AppError(`Invalid status. Must be one of: ${validStatuses.join(', ')}`, 400);
    }
    conditions.push(`a.status = $${params.length + 1}`);
    params.push(status as string);
  }

  const query = `
    SELECT a.id,
           a.component_id,
           a.status,
           a.assigned_at,
           a.submitted_at,
           c.name AS component_name,
           c.section AS component_section,
           assigned.full_name AS assigned_by_name
    FROM spotcheck_assignments a
    JOIN components c ON a.component_id = c.id
    JOIN users assigned ON a.assigned_by = assigned.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY
      CASE a.status
        WHEN 'in_progress' THEN 1
        WHEN 'pending'     THEN 2
        WHEN 'submitted'   THEN 3
      END,
      a.assigned_at DESC
  `;

  const result = await pool.query(query, params);
  res.json({ success: true, assignments: result.rows });
});

export const getMyAssignmentById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const currentUser = req.user as TokenPayload;
  const assignmentId = parseIdParam(id);

  const query = `
    SELECT a.*,
           c.name AS component_name,
           c.section AS component_section,
           c.form_json,
           assigned.full_name AS assigned_by_name,
           assigned.email AS assigned_by_email
    FROM spotcheck_assignments a
    JOIN components c ON a.component_id = c.id
    JOIN users assigned ON a.assigned_by = assigned.id
    WHERE a.id = $1 AND a.user_id = $2
  `;
  const result = await pool.query(query, [assignmentId, currentUser.id]);
  if (result.rows.length === 0) {
    throw new AppError('Assignment not found', 404);
  }

  const assignment = result.rows[0];

  if (assignment.status === 'pending') {
    await pool.query(
      `UPDATE spotcheck_assignments SET status = 'in_progress' WHERE id = $1`,
      [assignmentId]
    );
    assignment.status = 'in_progress';
  }

  res.json({ success: true, assignment });
});

export const saveMyAssignmentAnswers = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { answers } = req.body;
  const currentUser = req.user as TokenPayload;
  const assignmentId = parseIdParam(id);

  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    throw new AppError('answers must be a non-null JSON object', 400);
  }

  const check = await pool.query(
    `SELECT status FROM spotcheck_assignments WHERE id = $1 AND user_id = $2`,
    [assignmentId, currentUser.id]
  );
  if (check.rows.length === 0) throw new AppError('Assignment not found', 404);
  if (check.rows[0].status === 'submitted') {
    throw new AppError('Cannot edit a submitted assignment', 409);
  }

  const result = await pool.query(
    `UPDATE spotcheck_assignments
     SET answers = $1, status = 'in_progress'
     WHERE id = $2
     RETURNING id, status, answers, assigned_at`,
    [answers, assignmentId]
  );

  res.json({ success: true, assignment: result.rows[0] });
});

export const submitMyAssignment = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { answers } = req.body;
  const currentUser = req.user as TokenPayload;
  const assignmentId = parseIdParam(id);

  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    throw new AppError('answers must be a non-null JSON object', 400);
  }

  const check = await pool.query(
    `SELECT status FROM spotcheck_assignments WHERE id = $1 AND user_id = $2`,
    [assignmentId, currentUser.id]
  );
  if (check.rows.length === 0) throw new AppError('Assignment not found', 404);
  if (check.rows[0].status === 'submitted') {
    throw new AppError('Assignment has already been submitted', 409);
  }

  const result = await pool.query(
    `UPDATE spotcheck_assignments
     SET answers = $1,
         status = 'submitted',
         submitted_at = NOW()
     WHERE id = $2
     RETURNING *`,
    [answers, assignmentId]
  );

  res.json({ success: true, assignment: result.rows[0] });
});


