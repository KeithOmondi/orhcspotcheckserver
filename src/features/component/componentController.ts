// src/features/admin/controllers/componentController.ts
import { Request, Response } from 'express';
import { AppError } from '../../utils/AppError';
import { catchAsync } from '../../utils/catchAsync';
import { TokenPayload } from '../../utils/sendToken';
import { pool } from '../../config/db';

const parseComponent = (row: any) => ({
  id: row.id,
  name: row.name,
  section: row.section,
  created_at: row.created_at,
  updated_at: row.updated_at,
  form_json: typeof row.form_json === 'string' ? JSON.parse(row.form_json) : row.form_json,
});

const parseIdParam = (id: string | string[] | undefined): number => {
  if (!id) throw new AppError('ID parameter is required', 400);
  const idStr = Array.isArray(id) ? id[0] : id;
  const num = parseInt(idStr, 10);
  if (isNaN(num)) throw new AppError('Invalid ID format', 400);
  return num;
};

const parseJsonField = (value: any) => {
  if (!value) return null;
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return null; }
  }
  return value;
};

// ────────────────────────────────────────────────────────────
// COMPONENT (INSPECTION FORM) MANAGEMENT
// ────────────────────────────────────────────────────────────

export const getComponents = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const { section, station_id } = req.query;

  if (currentUser.role !== 'super_admin' && currentUser.role !== 'admin') {
    throw new AppError('Unauthorized to view inspection components', 403);
  }

  const conditions: string[] = [];
  const params: (string | number)[] = [];

  if (section) {
    conditions.push(`section = $${params.length + 1}`);
    params.push(section as string);
  }

  if (station_id && currentUser.role === 'super_admin') {
    conditions.push(`station_id = $${params.length + 1}`);
    params.push(parseInt(station_id as string, 10));
  }

  let query = 'SELECT id, name, section, form_json, created_at, updated_at FROM components';
  if (conditions.length) query += ' WHERE ' + conditions.join(' AND ');
  query += ' ORDER BY id';

  const result = await pool.query(query, params);
  const components = result.rows.map(parseComponent);

  console.log(`📦 Retrieved ${components.length} components`);
  res.json({ success: true, components });
});

export const getComponentById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const currentUser = req.user as TokenPayload;
  const componentId = parseIdParam(id);

  if (currentUser.role !== 'super_admin' && currentUser.role !== 'admin') {
    throw new AppError('Unauthorized', 403);
  }

  const result = await pool.query(
    'SELECT id, name, section, form_json, created_at, updated_at FROM components WHERE id = $1',
    [componentId]
  );
  if (result.rows.length === 0) throw new AppError('Component not found', 404);

  const component = parseComponent(result.rows[0]);
  res.json({ success: true, component });
});

export const getComponentSections = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  if (currentUser.role !== 'super_admin' && currentUser.role !== 'admin') {
    throw new AppError('Unauthorized', 403);
  }

  const result = await pool.query('SELECT DISTINCT section FROM components ORDER BY section');
  const sections = result.rows.map(row => row.section);
  res.json({ success: true, sections });
});

export const createComponent = catchAsync(async (req: Request, res: Response) => {
  const { name, section, form_json } = req.body;
  const currentUser = req.user as TokenPayload;

  if (currentUser.role !== 'super_admin') {
    throw new AppError('Only super_admin can create components', 403);
  }

  if (!name || !section || !form_json) {
    throw new AppError('name, section, and form_json are required', 400);
  }

  const formJsonString = JSON.stringify(form_json);
  const result = await pool.query(
    `INSERT INTO components (name, section, form_json)
     VALUES ($1, $2, $3)
     RETURNING id, name, section, form_json, created_at, updated_at`,
    [name, section, formJsonString]
  );

  const component = parseComponent(result.rows[0]);
  res.status(201).json({ success: true, component });
});

export const updateComponent = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, section, form_json } = req.body;
  const currentUser = req.user as TokenPayload;
  const componentId = parseIdParam(id);

  if (currentUser.role !== 'super_admin') {
    throw new AppError('Only super_admin can update components', 403);
  }

  const updates: string[] = [];
  const params: (string | number | object)[] = [];
  let paramCounter = 1;

  if (name) {
    updates.push(`name = $${paramCounter++}`);
    params.push(name);
  }
  if (section) {
    updates.push(`section = $${paramCounter++}`);
    params.push(section);
  }
  if (form_json) {
    updates.push(`form_json = $${paramCounter++}`);
    params.push(JSON.stringify(form_json));
  }

  if (updates.length === 0) throw new AppError('No fields to update', 400);

  params.push(componentId);
  const result = await pool.query(
    `UPDATE components SET ${updates.join(', ')} WHERE id = $${paramCounter}
     RETURNING id, name, section, form_json, created_at, updated_at`,
    params
  );

  if (result.rows.length === 0) throw new AppError('Component not found', 404);
  const component = parseComponent(result.rows[0]);
  res.json({ success: true, component });
});

export const deleteComponent = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const currentUser = req.user as TokenPayload;
  const componentId = parseIdParam(id);

  if (currentUser.role !== 'super_admin') {
    throw new AppError('Only super_admin can delete components', 403);
  }

  const result = await pool.query('DELETE FROM components WHERE id = $1 RETURNING id', [componentId]);
  if (result.rows.length === 0) throw new AppError('Component not found', 404);
  res.status(204).send();
});

/**
 * GET /admin/submissions
 * Get all submitted assignments – for admin, only those from their assigned stations.
 */
export const getAllSubmissions = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  if (currentUser.role !== 'super_admin' && currentUser.role !== 'admin') {
    throw new AppError('Unauthorized', 403);
  }

  const { component_id, user_id, section } = req.query;

  let query = `
    SELECT
      a.id,
      a.component_id,
      a.user_id,
      a.status,
      a.assigned_at,
      a.submitted_at,
      a.updated_at,
      c.name        AS component_name,
      c.section     AS component_section,
      u.full_name   AS inspector_name,
      u.email       AS inspector_email,
      assigner.full_name AS assigned_by_name,
      assigner.email     AS assigned_by_email
    FROM spotcheck_assignments a
    JOIN components c  ON a.component_id  = c.id
    JOIN users u       ON a.user_id       = u.id
    JOIN users assigner ON a.assigned_by  = assigner.id
    WHERE a.status = 'submitted'
  `;

  const params: (string | number | number[])[] = [];
  let p = 1;

  // Admin: only see submissions from their stations
  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    if (adminStationIds.length === 0) {
      return res.json({ success: true, count: 0, submissions: [] });
    }
    query += ` AND u.station_id = ANY($${p++}::int[])`;
    params.push(adminStationIds);
  }

  if (component_id) {
    query += ` AND a.component_id = $${p++}`;
    params.push(parseInt(component_id as string, 10));
  }
  if (user_id) {
    query += ` AND a.user_id = $${p++}`;
    params.push(parseInt(user_id as string, 10));
  }
  if (section) {
    query += ` AND c.section = $${p++}`;
    params.push(section as string);
  }

  query += ' ORDER BY a.submitted_at DESC';

  const result = await pool.query(query, params);
  console.log(`📋 Admin ${currentUser.email}: Retrieved ${result.rows.length} submissions`);
  res.json({ success: true, count: result.rows.length, submissions: result.rows });
});

/**
 * GET /admin/submissions/:id
 * Get single submission – admin can only see if it belongs to their stations.
 */
export const getSubmissionById = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  if (currentUser.role !== 'super_admin' && currentUser.role !== 'admin') {
    throw new AppError('Unauthorized', 403);
  }

  const assignmentId = parseIdParam(req.params.id);

  const query = `
    SELECT
      a.*,
      c.name        AS component_name,
      c.section     AS component_section,
      c.form_json,
      u.full_name   AS inspector_name,
      u.email       AS inspector_email,
      assigner.full_name AS assigned_by_name,
      assigner.email     AS assigned_by_email
    FROM spotcheck_assignments a
    JOIN components c   ON a.component_id  = c.id
    JOIN users u        ON a.user_id       = u.id
    JOIN users assigner ON a.assigned_by   = assigner.id
    WHERE a.id = $1 AND a.status = 'submitted'
  `;

  const result = await pool.query(query, [assignmentId]);
  if (result.rows.length === 0) throw new AppError('Submission not found', 404);

  const submission = result.rows[0];

  // Admin permission check
  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    if (!adminStationIds.includes(submission.user_station_id)) {
      throw new AppError('You do not have permission to view this submission', 403);
    }
  }

  submission.form_json = parseJsonField(submission.form_json);
  submission.answers   = parseJsonField(submission.answers);

  console.log(`📋 Admin ${currentUser.email}: Viewed submission ${assignmentId}`);
  res.json({ success: true, submission });
});