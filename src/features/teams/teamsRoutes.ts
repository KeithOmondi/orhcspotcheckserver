// src/routes/teamsRoutes.ts
import { Router } from 'express';
import {
  getTeams,
  createTeam,
  addTeamMember,
  removeTeamMember,
} from '../teams/teamController';
import { authorize, protect } from '../../middlewares/authMiddleware';

const router = Router();

// All team routes require authentication
router.use(protect);

router.get('/get',                              authorize('super_admin', 'admin'), getTeams);
router.post('/create',                             authorize('super_admin', 'admin'), createTeam);
router.post('/members/add',                      authorize('super_admin', 'admin'), addTeamMember);
router.delete('/remove/:team_id/members/:user_id',  authorize('super_admin', 'admin'), removeTeamMember);

export default router;