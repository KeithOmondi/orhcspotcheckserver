// src/features/admin/controllers/submissionController.ts
import { Request, Response } from 'express';
import { AppError } from '../../utils/AppError';
import { catchAsync } from '../../utils/catchAsync';
import { TokenPayload } from '../../utils/sendToken';
import { pool } from '../../config/db';

const parseIdParam = (id: string | string[] | undefined): number => {
  if (!id) throw new AppError('ID parameter is required', 400);
  const idStr = Array.isArray(id) ? id[0] : id;
  const num = parseInt(idStr, 10);
  if (isNaN(num)) throw new AppError('Invalid ID format', 400);
  return num;
};

const parseJsonField = (value: unknown): unknown => {
  if (!value) return null;
  if (typeof value === 'string') {
    try { return JSON.parse(value); } catch { return null; }
  }
  return value;
};

const isAdminOrSuperAdmin = (role: string) =>
  role === 'super_admin' || role === 'admin';

// ─── GET /admin/submissions ───────────────────────────────────────────────────
// Optional filters: ?component_id=&user_id=&section=

export const getAllSubmissions = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;

  if (!isAdminOrSuperAdmin(currentUser.role)) {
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
      c.name             AS component_name,
      c.section          AS component_section,
      u.full_name        AS inspector_name,
      u.email            AS inspector_email,
      assigner.full_name AS assigned_by_name,
      assigner.email     AS assigned_by_email
    FROM spotcheck_assignments a
    JOIN components c   ON a.component_id = c.id
    JOIN users u        ON a.user_id      = u.id
    JOIN users assigner ON a.assigned_by  = assigner.id
    WHERE a.status = 'submitted'
  `;

  const params: (string | number)[] = [];
  let p = 1;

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

// ─── GET /admin/submissions/:id ───────────────────────────────────────────────
// Returns full form_json + answers for read-only review

export const getSubmissionById = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;

  if (!isAdminOrSuperAdmin(currentUser.role)) {
    throw new AppError('Unauthorized', 403);
  }

  const assignmentId = parseIdParam(req.params.id);

  const result = await pool.query(
    `SELECT
       a.id,
       a.component_id,
       a.user_id,
       a.status,
       a.answers,
       a.assigned_at,
       a.submitted_at,
       a.updated_at,
       c.name             AS component_name,
       c.section          AS component_section,
       c.form_json,
       u.full_name        AS inspector_name,
       u.email            AS inspector_email,
       assigner.full_name AS assigned_by_name,
       assigner.email     AS assigned_by_email
     FROM spotcheck_assignments a
     JOIN components c   ON a.component_id = c.id
     JOIN users u        ON a.user_id      = u.id
     JOIN users assigner ON a.assigned_by  = assigner.id
     WHERE a.id = $1 AND a.status = 'submitted'`,
    [assignmentId]
  );

  if (result.rows.length === 0) {
    throw new AppError('Submission not found', 404);
  }

  const submission = result.rows[0];
  submission.form_json = parseJsonField(submission.form_json);
  submission.answers   = parseJsonField(submission.answers);

  console.log(`📋 Admin ${currentUser.email}: Viewed submission ${assignmentId}`);
  res.json({ success: true, submission });
});