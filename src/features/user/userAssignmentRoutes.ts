// src/routes/userAssignmentRoutes.ts
import { Router } from 'express';
import {
  getMyAssignments,
  getMyAssignmentById,
  saveAssignmentDraft,
  submitAssignment,
  getAssignmentStatus,
  getAssignmentSummary,
  getMyStation,
} from './userAssignmentController';
import { protect } from '../../middlewares/authMiddleware';

const router = Router();

// All routes require authentication
router.use(protect);

// User assignment routes
router.get('/assignments', getMyAssignments);
router.get('/assignments/summary', getAssignmentSummary);
router.get('/assignments/:id', getMyAssignmentById);
router.get('/assignments/:id/status', getAssignmentStatus);
router.patch('/assignments/:id/save', saveAssignmentDraft);
router.post('/assignments/:id/submit', submitAssignment);
router.get('/station', getMyStation);

export default router;