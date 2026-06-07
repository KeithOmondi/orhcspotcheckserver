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
export const getTeams = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;

  console.log('=== getTeams Debug ===');
  console.log('Current user role:', currentUser.role);
  console.log('Current user station_id:', currentUser.station_id);

  let query = `
    SELECT
      t.id,
      t.name,
      t.station_id,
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
  const params: (number | null)[] = [];

  if (currentUser.role === 'admin') {
    console.log('Entered admin block');
    const stationId = toNumber(currentUser.station_id);
    console.log('Parsed stationId:', stationId);
    
    if (stationId === null) {
      console.log('❌ stationId is NULL - returning empty array!');
      return res.json({ success: true, teams: [] });
    }
    console.log('✅ Adding station_id filter:', stationId);
    query += ' WHERE t.station_id = $1';
    params.push(stationId);
  } else if (currentUser.role !== 'super_admin') {
    console.log('❌ Unauthorized - role is not admin or super_admin:', currentUser.role);
    throw new AppError('Unauthorized to view teams', 403);
  } else {
    console.log('✅ User is super_admin - no station filter');
  }

  query += ' GROUP BY t.id ORDER BY t.created_at DESC';

  console.log('Final query:', query);
  console.log('Query params:', params);

  const { rows } = await pool.query(query, params);
  console.log(`✅ Query returned ${rows.length} teams`);

  res.json({ success: true, teams: rows });
});

// ────────────────────────────────────────────────────────────
// POST /teams
// ────────────────────────────────────────────────────────────
export const createTeam = catchAsync(async (req: Request, res: Response) => {
  const { name, station_id } = req.body;
  const currentUser = req.user as TokenPayload;

  console.log('═══════════════════════════════════════════════════');
  console.log('🚀 CREATE TEAM REQUEST RECEIVED');
  console.log('═══════════════════════════════════════════════════');
  console.log('📋 Request body:', JSON.stringify({ name, station_id }, null, 2));
  console.log('👤 Current user (from token):', {
    id: currentUser.id,
    email: currentUser.email,
    role: currentUser.role,
    station_id: currentUser.station_id,
    hasStationId: typeof currentUser.station_id !== 'undefined',
    stationIdType: typeof currentUser.station_id,
    stationIdValue: currentUser.station_id
  });
  console.log('🔑 Full token payload:', JSON.stringify(currentUser, null, 2));

  const teamName = name?.trim() || 'Unnamed Team';
  console.log('📝 Team name:', teamName);

  let targetStationId: number | null = toNumber(station_id);
  const currentUserStationId = toNumber(currentUser.station_id);
  
  console.log('🔄 Converted values:', {
    targetStationId_from_request: targetStationId,
    currentUserStationId_from_token: currentUserStationId,
    requestStationIdProvided: station_id !== undefined
  });

  if (currentUser.role === 'admin') {
    console.log('👑 User role: ADMIN');
    console.log('🔍 Checking admin station_id configuration...');
    
    if (currentUserStationId === null) {
      console.error('❌ ADMIN STATION_ID IS NULL OR UNDEFINED');
      console.error('📊 Debug info:', {
        originalStationId: currentUser.station_id,
        convertedStationId: currentUserStationId,
        stationIdExists: typeof currentUser.station_id !== 'undefined',
        stationIdValue: currentUser.station_id
      });
      throw new AppError('Admin station_id is not configured. Please contact super administrator.', 403);
    }
    
    console.log('✅ Admin station_id is configured:', currentUserStationId);
    
    if (targetStationId !== null && targetStationId !== currentUserStationId) {
      console.warn('⚠️ Station ID mismatch:', {
        requested: targetStationId,
        adminStation: currentUserStationId
      });
      throw new AppError('Admin can only create teams within their own station', 403);
    }
    
    targetStationId = currentUserStationId;
    console.log('🎯 Setting targetStationId to admin\'s station:', targetStationId);
  } else if (currentUser.role !== 'super_admin') {
    console.error('❌ Unauthorized role:', currentUser.role);
    throw new AppError('Only super_admin or admin can create teams', 403);
  } else {
    console.log('👑 User role: SUPER_ADMIN');
    console.log('🎯 Creating team with station_id:', targetStationId);
  }

  console.log('💾 Preparing to insert team into database:', {
    name: teamName,
    station_id: targetStationId
  });

  const { rows } = await pool.query(
    `INSERT INTO teams (name, station_id)
     VALUES ($1, $2)
     RETURNING id, name, station_id, created_at, updated_at`,
    [teamName, targetStationId],
  );

  console.log('✅ Team successfully created in database:', rows[0]);
  console.log('═══════════════════════════════════════════════════');
  
  res.status(201).json({ success: true, team: rows[0] });
});

// ────────────────────────────────────────────────────────────
// POST /teams/members
// ────────────────────────────────────────────────────────────
export const addTeamMember = catchAsync(async (req: Request, res: Response) => {
  const { team_id, user_id, is_team_lead } = req.body;
  const currentUser = req.user as TokenPayload;

  console.log('=== addTeamMember Debug ===');
  console.log('Current user role:', currentUser.role);
  console.log('Current user station_id:', currentUser.station_id);
  console.log('Request:', { team_id, user_id, is_team_lead });

  const teamIdNum = toNumber(team_id);
  const userIdNum = toNumber(user_id);

  if (teamIdNum === null || userIdNum === null) {
    throw new AppError('team_id and user_id are required', 400);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Verify team exists
    const teamResult = await client.query(
      'SELECT station_id FROM teams WHERE id = $1',
      [teamIdNum],
    );
    if (!teamResult.rows.length) throw new AppError('Team not found', 404);
    const teamStationId = teamResult.rows[0].station_id;
    console.log('Team station_id:', teamStationId);

    // Verify user exists
    const userResult = await client.query(
      'SELECT station_id FROM users WHERE id = $1',
      [userIdNum],
    );
    if (!userResult.rows.length) throw new AppError('User not found', 404);
    const userStationId = userResult.rows[0].station_id;
    console.log('User station_id:', userStationId);

    // Station boundary check for admin
    if (currentUser.role === 'admin') {
      const currentUserStationId = toNumber(currentUser.station_id);
      console.log('Admin station_id:', currentUserStationId);
      
      if (currentUserStationId === null) {
        throw new AppError('Admin station_id is not configured', 403);
      }
      if (
        teamStationId !== currentUserStationId ||
        userStationId !== currentUserStationId
      ) {
        throw new AppError(
          'Admin can only add members to teams within their own station',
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
// DELETE /teams/:team_id/members/:user_id
// ────────────────────────────────────────────────────────────
export const removeTeamMember = catchAsync(async (req: Request, res: Response) => {
  const currentUser = req.user as TokenPayload;

  console.log('=== removeTeamMember Debug ===');
  console.log('Current user role:', currentUser.role);
  console.log('Current user station_id:', currentUser.station_id);
  console.log('Request params:', req.params);

  const rawTeamId = Array.isArray(req.params.team_id) ? req.params.team_id[0] : req.params.team_id;
  const rawUserId = Array.isArray(req.params.user_id) ? req.params.user_id[0] : req.params.user_id;

  const teamIdNum = parseInt(rawTeamId, 10);
  const userIdNum = parseInt(rawUserId, 10);

  if (isNaN(teamIdNum) || isNaN(userIdNum)) {
    throw new AppError('Invalid team_id or user_id', 400);
  }

  const teamResult = await pool.query(
    'SELECT station_id FROM teams WHERE id = $1',
    [teamIdNum],
  );
  if (!teamResult.rows.length) throw new AppError('Team not found', 404);
  const teamStationId = teamResult.rows[0].station_id;
  console.log('Team station_id:', teamStationId);

  const userResult = await pool.query(
    'SELECT station_id FROM users WHERE id = $1',
    [userIdNum],
  );
  if (!userResult.rows.length) throw new AppError('User not found', 404);
  const userStationId = userResult.rows[0].station_id;
  console.log('User station_id:', userStationId);

  if (currentUser.role === 'admin') {
    const currentUserStationId = toNumber(currentUser.station_id);
    console.log('Admin station_id:', currentUserStationId);
    
    if (currentUserStationId === null) {
      throw new AppError('Admin station_id is not configured', 403);
    }
    if (
      teamStationId !== currentUserStationId ||
      userStationId !== currentUserStationId
    ) {
      throw new AppError(
        'Admin can only remove members from teams within their own station',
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