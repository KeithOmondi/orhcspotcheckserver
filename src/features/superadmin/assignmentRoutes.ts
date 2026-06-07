// src/routes/superAdmin/assignmentRoutes.ts
import { Router } from 'express';
import {
  getAllAssignments,
  getAssignmentById,
  getAssignmentStats,
  exportAssignments,
} from './assignmentController';
import { authorize, protect } from '../../middlewares/authMiddleware';

const router = Router();

// All super admin routes require authentication and super_admin role
router.use(protect);
router.use(authorize('super_admin'));

// READ-ONLY assignment routes for super admin
router.get('/assignments', getAllAssignments);           // Get all assignments with filters
router.get('/assignments/:id', getAssignmentById);      // Get single assignment
router.get('/assignments/stats/overview', getAssignmentStats); // Get statistics
router.get('/assignments/export', exportAssignments);    // Export data

// NO write operations (create, update, delete) - those are for station admins only

export default router;