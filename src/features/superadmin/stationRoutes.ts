// src/routes/superAdmin/stationRoutes.ts
import { Router } from 'express';
import {
  createStation,
  getStations,
  getStationById,
  updateStation,
  deleteStation,
} from './stationController';
import { authorize, protect } from '../../middlewares/authMiddleware';

const router = Router();

// All super admin routes require authentication and super_admin role
router.use(protect);
router.use(authorize('super_admin', 'admin'));

router.post('/stations/create', createStation);
router.get('/stations/get', getStations);
router.get('/stations/get/:id', getStationById);
router.patch('/stations/update/:id', updateStation);
router.delete('/stations/delete/:id', deleteStation);



export default router;