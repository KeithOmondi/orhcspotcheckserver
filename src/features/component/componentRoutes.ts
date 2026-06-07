// src/routes/componentRoutes.ts
import { Router } from 'express';
import {
  getComponents,
  getComponentById,
  getComponentSections,
  createComponent,
  updateComponent,
  deleteComponent,
} from './componentController';
import {
  getAllSubmissions,
  getSubmissionById,
} from './componentController';
import { authorize, protect } from '../../middlewares/authMiddleware';

const router = Router();

router.use(protect);
router.use(authorize('super_admin', 'admin'));

// ── Component routes ──────────────────────────────────────
router.get('/get',          getComponents);
router.get('/get/:id',      getComponentById);
router.get('/sections',     getComponentSections);
router.post('/create',      createComponent);
router.patch('/update/:id', updateComponent);
router.delete('/delete/:id', deleteComponent);

// ── Submission routes ─────────────────────────────────────
router.get('/submissions',      getAllSubmissions);
router.get('/submissions/:id',  getSubmissionById);

export default router;