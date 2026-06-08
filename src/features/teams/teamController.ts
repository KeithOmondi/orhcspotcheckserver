// src/features/admin/controllers/teamController.ts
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

// ────────────────────────────────────────────────────────────
// GET /teams
// ────────────────────────────────────────────────────────────
// ────────────────────────────────────────────────────────────
// GET /teams
// ────────────────────────────────────────────────────────────
export const getTeams = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;

  console.log('=== getTeams Debug ===');
  console.log('Current user role:', currentUser.role);
  console.log('Current user station_ids:', currentUser.station_ids);

  let query = `
    SELECT
      t.id,
      t.name,
      t.created_at,
      t.updated_at,
      COALESCE(
        json_agg(
          json_build_object(
            'user_id',     u.id,
            'email',       u.email,
            'full_name',   u.full_name,
            'is_team_lead', tm.is_team_lead
          )
        ) FILTER (WHERE u.id IS NOT NULL),
        '[]'
      ) AS members
    FROM teams t
    LEFT JOIN team_members tm ON t.id = tm.team_id
    LEFT JOIN users u         ON tm.user_id = u.id
  `;

  const params: any[] = [];

  // For admin: no filter – return all teams
  // For super_admin: also no filter – return all teams
  if (currentUser.role !== 'admin' && currentUser.role !== 'super_admin') {
    throw new AppError('Unauthorized to view teams', 403);
  }

  // Optional: if you want to restrict teams to those created by the admin or with members from their stations,
  // you could add a condition, but for a mobile team that moves between courts, showing all teams is simpler.
  // The station check will still happen when adding members.

  query += ' GROUP BY t.id ORDER BY t.created_at DESC';

  console.log('Final query:', query);
  console.log('Query params:', params);

  const { rows } = await pool.query(query, params);
  console.log(`✅ Query returned ${rows.length} teams`);

  res.json({ success: true, teams: rows });
});

// ────────────────────────────────────────────────────────────
// POST /teams – No station required
// ────────────────────────────────────────────────────────────
export const createTeam = catchAsync(async (req: Request, res: Response) => {
  const { name } = req.body;
  const currentUser = req.user as TokenPayload;

  console.log('═══════════════════════════════════════════════════');
  console.log('🚀 CREATE TEAM REQUEST RECEIVED');
  console.log('═══════════════════════════════════════════════════');
  console.log('📋 Request body:', JSON.stringify({ name }, null, 2));
  console.log('👤 Current user (from token):', {
    id: currentUser.id,
    email: currentUser.email,
    role: currentUser.role,
    station_ids: currentUser.station_ids,
  });

  const teamName = name?.trim() || 'Unnamed Team';
  console.log('📝 Team name:', teamName);

  if (currentUser.role !== 'admin' && currentUser.role !== 'super_admin') {
    console.error('❌ Unauthorized role:', currentUser.role);
    throw new AppError('Only super_admin or admin can create teams', 403);
  }

  // Admin must have at least one station assigned (to be able to add members later)
  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    if (adminStationIds.length === 0) {
      throw new AppError('Admin has no stations configured. Please contact super administrator.', 403);
    }
    console.log('✅ Admin has stations, team can be created station‑agnostic.');
  }

  console.log('💾 Preparing to insert team into database (station_id = NULL)');

  const { rows } = await pool.query(
    `INSERT INTO teams (name, station_id)
     VALUES ($1, NULL)
     RETURNING id, name, station_id, created_at, updated_at`,
    [teamName],
  );

  console.log('✅ Team successfully created in database:', rows[0]);
  console.log('═══════════════════════════════════════════════════');
  
  res.status(201).json({ success: true, team: rows[0] });
});

// ────────────────────────────────────────────────────────────
// POST /teams/members – Station check only on user, not on team
// ────────────────────────────────────────────────────────────
export const addTeamMember = catchAsync(async (req: Request, res: Response) => {
  const { team_id, user_id, is_team_lead } = req.body;
  const currentUser = req.user as TokenPayload;

  console.log('=== addTeamMember Debug ===');
  console.log('Current user role:', currentUser.role);
  console.log('Current user station_ids:', currentUser.station_ids);
  console.log('Request:', { team_id, user_id, is_team_lead });

  const teamIdNum = toNumber(team_id);
  const userIdNum = toNumber(user_id);

  if (teamIdNum === null || userIdNum === null) {
    throw new AppError('team_id and user_id are required', 400);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Verify team exists (no station check)
    const teamResult = await client.query(
      'SELECT id FROM teams WHERE id = $1',
      [teamIdNum],
    );
    if (!teamResult.rows.length) throw new AppError('Team not found', 404);

    // Verify user exists and get its station_id
    const userResult = await client.query(
      'SELECT station_id FROM users WHERE id = $1',
      [userIdNum],
    );
    if (!userResult.rows.length) throw new AppError('User not found', 404);
    const userStationId = userResult.rows[0].station_id;
    console.log('User station_id:', userStationId);

    // Station boundary check for admin
    if (currentUser.role === 'admin') {
      const adminStationIds = currentUser.station_ids ?? [];
      console.log('Admin station_ids:', adminStationIds);
      
      if (adminStationIds.length === 0) {
        throw new AppError('Admin has no stations configured', 403);
      }
      
      if (!adminStationIds.includes(userStationId)) {
        throw new AppError(
          'Admin can only add members whose station is within their assigned courts',
          403,
        );
      }
      console.log('✅ Station boundary check passed');
    } else if (currentUser.role !== 'super_admin') {
      throw new AppError('Insufficient permissions', 403);
    }

    // Only one team lead allowed per team
    if (is_team_lead) {
      const leadCheck = await client.query(
        'SELECT 1 FROM team_members WHERE team_id = $1 AND is_team_lead = true',
        [teamIdNum],
      );
      if (leadCheck.rows.length) {
        throw new AppError(
          'This team already has a team lead. Remove the existing lead first.',
          400,
        );
      }
      console.log('✅ No existing team lead found');
    }

    await client.query(
      `INSERT INTO team_members (team_id, user_id, is_team_lead)
       VALUES ($1, $2, $3)
       ON CONFLICT (team_id, user_id)
       DO UPDATE SET is_team_lead = EXCLUDED.is_team_lead`,
      [teamIdNum, userIdNum, !!is_team_lead],
    );

    await client.query('COMMIT');
    console.log('✅ Team member added/updated successfully');
    res.status(200).json({ success: true, message: 'Member added to team' });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Error adding team member:', error);
    throw error;
  } finally {
    client.release();
  }
});

// ────────────────────────────────────────────────────────────
// DELETE /teams/:team_id/members/:user_id – No team station check
// ────────────────────────────────────────────────────────────
export const removeTeamMember = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;

  console.log('=== removeTeamMember Debug ===');
  console.log('Current user role:', currentUser.role);
  console.log('Current user station_ids:', currentUser.station_ids);
  console.log('Request params:', req.params);

  const rawTeamId = Array.isArray(req.params.team_id) ? req.params.team_id[0] : req.params.team_id;
  const rawUserId = Array.isArray(req.params.user_id) ? req.params.user_id[0] : req.params.user_id;

  const teamIdNum = parseInt(rawTeamId, 10);
  const userIdNum = parseInt(rawUserId, 10);

  if (isNaN(teamIdNum) || isNaN(userIdNum)) {
    throw new AppError('Invalid team_id or user_id', 400);
  }

  // Verify team exists
  const teamResult = await pool.query(
    'SELECT id FROM teams WHERE id = $1',
    [teamIdNum],
  );
  if (!teamResult.rows.length) throw new AppError('Team not found', 404);

  // Verify user exists and get its station_id
  const userResult = await pool.query(
    'SELECT station_id FROM users WHERE id = $1',
    [userIdNum],
  );
  if (!userResult.rows.length) throw new AppError('User not found', 404);
  const userStationId = userResult.rows[0].station_id;
  console.log('User station_id:', userStationId);

  if (currentUser.role === 'admin') {
    const adminStationIds = currentUser.station_ids ?? [];
    console.log('Admin station_ids:', adminStationIds);
    
    if (adminStationIds.length === 0) {
      throw new AppError('Admin has no stations configured', 403);
    }
    
    if (!adminStationIds.includes(userStationId)) {
      throw new AppError(
        'Admin can only remove members whose station is within their assigned courts',
        403,
      );
    }
    console.log('✅ Station boundary check passed');
  } else if (currentUser.role !== 'super_admin') {
    throw new AppError('Insufficient permissions', 403);
  }

  await pool.query(
    'DELETE FROM team_members WHERE team_id = $1 AND user_id = $2',
    [teamIdNum, userIdNum],
  );

  console.log('✅ Team member removed successfully');
  res.json({ success: true, message: 'Member removed from team' });
});