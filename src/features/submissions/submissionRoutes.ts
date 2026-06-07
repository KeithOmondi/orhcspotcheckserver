// src/features/admin/routes/submissionRoutes.ts
import { Router } from 'express';
import { getAllSubmissions, getSubmissionById } from './submissionController';
import { authorize, protect } from '../../middlewares/authMiddleware';

const router = Router();

router.use(protect);
router.use(authorize('super_admin', 'admin'));

router.get('/get',    getAllSubmissions);
router.get('/get/:id', getSubmissionById);

export default router;