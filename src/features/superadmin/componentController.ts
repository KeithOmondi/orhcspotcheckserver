// src/features/super-admin/controllers/componentController.ts
import { Request, Response } from 'express';
import { catchAsync } from '../../utils/catchAsync';
import { pool } from '../../config/db';
import { AppError } from '../../utils/AppError';

// Helper to parse form_json from string to object
const parseComponent = (row: any) => {
  return {
    id: row.id,
    name: row.name,
    section: row.section,
    created_at: row.created_at,
    updated_at: row.updated_at,
    form_json: typeof row.form_json === 'string' 
      ? JSON.parse(row.form_json) 
      : row.form_json
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// Component Management
// ─────────────────────────────────────────────────────────────────────────────

export const getComponents = catchAsync(async (req: Request, res: Response) => {
  const { section } = req.query;

  let query = `
    SELECT id, name, section, form_json, created_at, updated_at
    FROM components
  `;
  const params: string[] = [];

  if (section) {
    query += ` WHERE section = $1`;
    params.push(section as string);
  }

  query += ` ORDER BY id`;

  const result = await pool.query(query, params);
  const components = result.rows.map(parseComponent);
  
  console.log(`📦 Retrieved ${components.length} components`);
  res.status(200).json({ success: true, data: components });
});

export const getComponentById = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await pool.query(
    'SELECT id, name, section, form_json, created_at, updated_at FROM components WHERE id = $1',
    [id]
  );
  
  if (result.rows.length === 0) {
    throw new AppError('Component not found', 404);
  }
  
  const component = parseComponent(result.rows[0]);
  res.status(200).json({ success: true, data: component });
});

export const createComponent = catchAsync(async (req: Request, res: Response) => {
  const { name, section, form_json } = req.body;
  
  if (!name || !section || !form_json) {
    throw new AppError('name, section, and form_json are required', 400);
  }

  const existing = await pool.query(
    'SELECT id FROM components WHERE name = $1',
    [name]
  );
  
  if (existing.rows.length) {
    throw new AppError('Component with that name already exists', 400);
  }

  // Stringify form_json before storing
  const formJsonString = JSON.stringify(form_json);

  const result = await pool.query(
    `INSERT INTO components (name, section, form_json)
     VALUES ($1, $2, $3) 
     RETURNING id, name, section, form_json, created_at, updated_at`,
    [name, section, formJsonString]
  );
  
  const component = parseComponent(result.rows[0]);
  console.log(`✅ Component created: ${name}`);
  res.status(201).json({ success: true, data: component });
});

export const updateComponent = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, section, form_json } = req.body;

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
  updates.push(`updated_at = NOW()`);

  if (updates.length === 1) {
    throw new AppError('No fields to update', 400);
  }

  params.push(id);
  const result = await pool.query(
    `UPDATE components 
     SET ${updates.join(', ')}
     WHERE id = $${paramCounter}
     RETURNING id, name, section, form_json, created_at, updated_at`,
    params
  );
  
  if (result.rows.length === 0) {
    throw new AppError('Component not found', 404);
  }
  
  const component = parseComponent(result.rows[0]);
  console.log(`✅ Component updated: ${component.name}`);
  res.status(200).json({ success: true, data: component });
});

export const deleteComponent = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  
  // Check if component is used in any assignments
  const assignmentCheck = await pool.query(
    'SELECT id FROM spotcheck_assignments WHERE component_id = $1 LIMIT 1',
    [id]
  );
  
  if (assignmentCheck.rows.length > 0) {
    throw new AppError(
      'Cannot delete component: it is currently assigned to one or more users. Remove assignments first.',
      400
    );
  }

  const result = await pool.query(
    'DELETE FROM components WHERE id = $1 RETURNING id',
    [id]
  );
  
  if (result.rows.length === 0) {
    throw new AppError('Component not found', 404);
  }
  
  console.log(`🗑️ Component deleted: ID ${id}`);
  res.status(204).send();
});

export const getComponentSections = catchAsync(async (req: Request, res: Response) => {
  const result = await pool.query(
    'SELECT DISTINCT section FROM components ORDER BY section'
  );
  const sections = result.rows.map(row => row.section);
  res.status(200).json({ success: true, data: sections });
});