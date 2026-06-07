// src/routes/userRoutes.ts
import { Router } from 'express';
import {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
} from './userController';
import { authorize, protect } from '../../middlewares/authMiddleware';

const router = Router();

router.use(protect);

router.get('/get',    authorize('super_admin', 'admin'), getUsers);
router.post('/create',   authorize('super_admin', 'admin'), createUser);
router.get('/get/:id', authorize('super_admin', 'admin'), getUserById);
router.patch('/update/:id',  authorize('super_admin', 'admin'), updateUser);
router.delete('/delete/:id', authorize('super_admin', 'admin'), deleteUser);

export default router;