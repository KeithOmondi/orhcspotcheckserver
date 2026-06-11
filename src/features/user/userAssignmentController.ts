// src/features/user/controllers/userAssignmentController.ts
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

// Helper to parse JSON fields
const parseJsonField = (value: any) => {
  if (!value) return null;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return null;
    }
  }
  return value;
};

// ─────────────────────────────────────────────────────────────────────────────
// MATRIX DATA HELPERS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Initialize empty matrix data structure for a matrix field
 */
const initializeMatrixData = (field: any): any => {
  if (field.type !== 'matrix') return null;
  
  const matrixData: any = {};
  
  if (field.rows && Array.isArray(field.rows)) {
    field.rows.forEach((row: any, idx: number) => {
      const rowKey = row.isSectionHeader 
        ? `section_${row.name.replace(/\s+/g, '_')}`
        : `row_${idx}`;
      
      matrixData[rowKey] = {
        type: row.isSectionHeader ? 'section' : 'row',
        label: row.name,
        isSectionHeader: row.isSectionHeader || false,
        indent: row.indent || 0,
        parentSection: row.parentSection || null,
        values: row.isSectionHeader ? {} : {
          col0: '', // Register in use
          col1: '', // Continuously updated
          col2: '', // Reviewed/checked
        }
      };
    });
  }
  
  return matrixData;
};

/**
 * Merge saved answers with fresh form structure
 * Preserves existing matrix data while adding new rows if schema changed
 */
const mergeAnswersWithForm = (formJson: any, savedAnswers: any): any => {
  if (!savedAnswers) {
    // Initialize fresh form with empty answers
    const initialized: any = {};
    
    if (formJson.fields) {
      formJson.fields.forEach((field: any) => {
        if (field.type === 'matrix') {
          initialized[field.id] = initializeMatrixData(field);
        } else if (field.type === 'table') {
          initialized[field.id] = [];
        } else if (field.type === 'challenge_table') {
          initialized[field.id] = [];
        } else {
          initialized[field.id] = null;
        }
      });
    }
    
    return initialized;
  }
  
  // Merge saved answers with current form structure
  const merged = { ...savedAnswers };
  
  if (formJson.fields) {
    formJson.fields.forEach((field: any) => {
      if (field.type === 'matrix') {
        // Check if matrix structure changed (rows added/removed)
        const currentMatrix = initializeMatrixData(field);
        const savedMatrix = savedAnswers[field.id];
        
        if (!savedMatrix) {
          merged[field.id] = currentMatrix;
        } else {
          // Preserve saved values for existing rows, add new rows
          const mergedMatrix = { ...savedMatrix };
          
          Object.keys(currentMatrix).forEach(key => {
            if (!mergedMatrix[key]) {
              mergedMatrix[key] = currentMatrix[key];
            }
          });
          
          merged[field.id] = mergedMatrix;
        }
      }
    });
  }
  
  return merged;
};

/**
 * Extract matrix answers into a flat structure for database storage
 */
const extractMatrixAnswers = (answers: any, formJson: any): any => {
  const extracted = { ...answers };
  
  if (formJson.fields) {
    formJson.fields.forEach((field: any) => {
      if (field.type === 'matrix' && answers[field.id]) {
        // Matrix answers are already in the correct format
        // Just ensure they are properly structured
        const matrixData = answers[field.id];
        extracted[field.id] = matrixData;
      }
    });
  }
  
  return extracted;
};

// ─────────────────────────────────────────────────────────────────────────────
// USER ASSIGNMENT MANAGEMENT
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /user/assignments
 * Get all assignments for the authenticated user
 */
export const getMyAssignments = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const { status } = req.query;

  let query = `
    SELECT 
      a.id,
      a.component_id,
      a.status,
      a.assigned_at,
      a.submitted_at,
      c.name AS component_name,
      c.section AS component_section,
      assigned.full_name AS assigned_by_name,
      assigned.email AS assigned_by_email
    FROM spotcheck_assignments a
    JOIN components c ON a.component_id = c.id
    JOIN users assigned ON a.assigned_by = assigned.id
    WHERE a.user_id = $1
  `;
  
  const params: (string | number)[] = [parseInt(currentUser.id)];
  let paramCounter = 2;

  if (status) {
    const validStatuses = ['pending', 'in_progress', 'submitted'];
    if (!validStatuses.includes(status as string)) {
      throw new AppError(`Invalid status. Must be one of: ${validStatuses.join(', ')}`, 400);
    }
    query += ` AND a.status = $${paramCounter++}`;
    params.push(status as string);
  }

  query += ` ORDER BY 
    CASE a.status
      WHEN 'in_progress' THEN 1
      WHEN 'pending' THEN 2
      WHEN 'submitted' THEN 3
    END,
    a.assigned_at ASC`;

  const result = await pool.query(query, params);
  
  console.log(`📱 User ${currentUser.email}: Retrieved ${result.rows.length} assignments`);
  res.json({ success: true, assignments: result.rows });
});

/**
 * GET /user/assignments/:id
 * Get a specific assignment with form_json for filling
 */
export const getMyAssignmentById = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const assignmentId = parseIdParam(req.params.id);

  const query = `
    SELECT 
      a.*,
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
    throw new AppError('Assignment not found or access denied', 404);
  }

  let assignment = result.rows[0];
  
  // Parse JSON fields
  assignment.form_json = parseJsonField(assignment.form_json);
  assignment.answers = parseJsonField(assignment.answers);

  // Merge answers with current form structure
  if (assignment.form_json) {
    const mergedAnswers = mergeAnswersWithForm(assignment.form_json, assignment.answers);
    assignment.answers = mergedAnswers;
  }

  // Auto-advance from pending to in_progress on first view
  if (assignment.status === 'pending') {
    const updateResult = await pool.query(
      `UPDATE spotcheck_assignments 
       SET status = 'in_progress', updated_at = NOW()
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [assignmentId, currentUser.id]
    );
    assignment = { ...assignment, ...updateResult.rows[0] };
    assignment.form_json = parseJsonField(assignment.form_json);
    
    if (assignment.form_json) {
      const mergedAnswers = mergeAnswersWithForm(assignment.form_json, assignment.answers);
      assignment.answers = mergedAnswers;
    }
  }

  console.log(`📱 User ${currentUser.email}: Opened assignment ${assignmentId}`);
  res.json({ success: true, assignment });
});

/**
 * PATCH /user/assignments/:id/save
 * Save draft answers (does not submit)
 */
export const saveAssignmentDraft = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const assignmentId = parseIdParam(req.params.id);
  const { answers } = req.body;

  if (!answers || typeof answers !== 'object') {
    throw new AppError('Answers must be a valid JSON object', 400);
  }

  // Check assignment exists and belongs to user
  const checkResult = await pool.query(
    `SELECT status, form_json FROM spotcheck_assignments a
     JOIN components c ON a.component_id = c.id
     WHERE a.id = $1 AND a.user_id = $2`,
    [assignmentId, currentUser.id]
  );
  
  if (checkResult.rows.length === 0) {
    throw new AppError('Assignment not found', 404);
  }
  
  if (checkResult.rows[0].status === 'submitted') {
    throw new AppError('Cannot edit a submitted assignment', 400);
  }

  const formJson = parseJsonField(checkResult.rows[0].form_json);
  
  // Extract and validate matrix answers
  let processedAnswers = answers;
  if (formJson) {
    processedAnswers = extractMatrixAnswers(answers, formJson);
  }

  // Save draft
  const result = await pool.query(
    `UPDATE spotcheck_assignments 
     SET answers = $1, 
         status = 'in_progress',
         updated_at = NOW()
     WHERE id = $2 AND user_id = $3
     RETURNING id, status, answers, updated_at`,
    [JSON.stringify(processedAnswers), assignmentId, currentUser.id]
  );

  const savedAssignment = result.rows[0];
  savedAssignment.answers = parseJsonField(savedAssignment.answers);

  console.log(`💾 User ${currentUser.email}: Saved draft for assignment ${assignmentId}`);
  res.json({ 
    success: true, 
    message: 'Draft saved successfully',
    assignment: savedAssignment
  });
});

/**
 * POST /user/assignments/:id/submit
 * Submit final answers
 */
export const submitAssignment = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const assignmentId = parseIdParam(req.params.id);
  const { answers } = req.body;

  if (!answers || typeof answers !== 'object') {
    throw new AppError('Answers must be a valid JSON object', 400);
  }

  // Check assignment exists and belongs to user
  const checkResult = await pool.query(
    `SELECT status, form_json FROM spotcheck_assignments a
     JOIN components c ON a.component_id = c.id
     WHERE a.id = $1 AND a.user_id = $2`,
    [assignmentId, currentUser.id]
  );
  
  if (checkResult.rows.length === 0) {
    throw new AppError('Assignment not found', 404);
  }
  
  if (checkResult.rows[0].status === 'submitted') {
    throw new AppError('Assignment has already been submitted', 400);
  }

  const formJson = parseJsonField(checkResult.rows[0].form_json);
  
  // Extract and validate matrix answers
  let processedAnswers = answers;
  if (formJson) {
    processedAnswers = extractMatrixAnswers(answers, formJson);
  }

  // Submit assignment
  const result = await pool.query(
    `UPDATE spotcheck_assignments 
     SET answers = $1, 
         status = 'submitted',
         submitted_at = NOW(),
         updated_at = NOW()
     WHERE id = $2 AND user_id = $3
     RETURNING *`,
    [JSON.stringify(processedAnswers), assignmentId, currentUser.id]
  );

  const submitted = result.rows[0];
  submitted.answers = parseJsonField(submitted.answers);

  console.log(`✅ User ${currentUser.email}: Submitted assignment ${assignmentId}`);
  res.json({ 
    success: true, 
    message: 'Assignment submitted successfully',
    assignment: submitted
  });
});

/**
 * GET /user/assignments/:id/status
 * Get just the status of an assignment (lightweight)
 */
export const getAssignmentStatus = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;
  const assignmentId = parseIdParam(req.params.id);

  const result = await pool.query(
    `SELECT id, status, assigned_at, submitted_at
     FROM spotcheck_assignments 
     WHERE id = $1 AND user_id = $2`,
    [assignmentId, currentUser.id]
  );
  
  if (result.rows.length === 0) {
    throw new AppError('Assignment not found', 404);
  }

  res.json({ success: true, status: result.rows[0] });
});

/**
 * GET /user/assignments/summary
 * Get summary counts of assignments by status
 */
export const getAssignmentSummary = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;

  const result = await pool.query(
    `SELECT 
       COUNT(*) as total,
       COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
       COUNT(CASE WHEN status = 'in_progress' THEN 1 END) as in_progress,
       COUNT(CASE WHEN status = 'submitted' THEN 1 END) as submitted
     FROM spotcheck_assignments 
     WHERE user_id = $1`,
    [currentUser.id]
  );

  res.json({ success: true, summary: result.rows[0] });
});


export const getMyStation = catchAsync(async (req: Request, res: Response) => {
  const user = req.user as TokenPayload;
  console.log('getMyStation → req.user:', JSON.stringify(user, null, 2));

  const stationId = user?.station_id;
  console.log('getMyStation → stationId:', stationId, typeof stationId);

  if (!stationId) {
    return res.status(200).json({ station: null });
  }

  const result = await pool.query(
  'SELECT id, name, code, region, created_at FROM stations WHERE id = $1',
  [Number(stationId)]
);

  console.log('getMyStation → query result rows:', result.rows.length);
  res.status(200).json({ station: result.rows[0] ?? null });
});