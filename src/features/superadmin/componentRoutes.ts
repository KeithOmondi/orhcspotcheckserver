// src/routes/superAdmin/componentRoutes.ts
import { Router } from 'express';
import {
  createComponent,
  getComponents,
  getComponentById,
  updateComponent,
  deleteComponent,
  getComponentSections,
} from './componentController';
import { authorize, protect } from '../../middlewares/authMiddleware';

const router = Router();

// All super admin routes require authentication and super_admin role
router.use(protect);
router.use(authorize('super_admin'));

router.post('/components/create', createComponent);
router.get('/components/get', getComponents);
router.get('/components/get/:id', getComponentById);
router.get('/components/sections', getComponentSections);
router.patch('/components/update/:id', updateComponent);
router.delete('/components/delete/:id', deleteComponent);

export default router;