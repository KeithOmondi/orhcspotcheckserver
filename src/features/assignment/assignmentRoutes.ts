// src/routes/assignmentRoutes.ts
import { Router } from 'express';
import {
  assignComponent,
  getAssignments,
  getAssignmentById,
  updateAssignment,
  deleteAssignment,
  getMyAssignments,
  getMyAssignmentById,
  saveMyAssignmentAnswers,
  submitMyAssignment,
} from './assignmentController';
import { authorize, protect } from '../../middlewares/authMiddleware';

const router = Router();

// All routes require authentication
router.use(protect);

// Admin/Super Admin routes
router.post('/create', authorize('super_admin', 'admin'), assignComponent);
router.get('/get', authorize('super_admin', 'admin'), getAssignments);
router.get('/get/:id', authorize('super_admin', 'admin'), getAssignmentById);
router.patch('/update/:id', authorize('super_admin', 'admin'), updateAssignment);
router.delete('/delete/:id', authorize('super_admin', 'admin'), deleteAssignment);

// User (inspector) routes
router.get('/my', getMyAssignments);
router.get('/my/:id', getMyAssignmentById);
router.patch('/my/:id/save', saveMyAssignmentAnswers);
router.post('/my/:id/submit', submitMyAssignment);


export default router;