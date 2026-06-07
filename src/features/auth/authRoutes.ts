// src/routes/authRoutes.ts
import { Router } from 'express';
import { requestLogin, verifyLogin, createUser } from './authController';
import { logout, refreshToken } from '../../utils/sendToken';
import { authorize, protect } from '../../middlewares/authMiddleware';

const router = Router();

router.post('/login/request', requestLogin);
router.post('/login/verify',  verifyLogin);
router.post('/refresh-token', refreshToken);
router.post('/logout',        protect, logout);

router.post('/users', protect, authorize('admin', 'super_admin'), createUser);

export default router;