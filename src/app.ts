// src/app.ts
import express, { Application } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env';
import { globalErrorHandler } from './middlewares/errorMiddleware';
import { notFound } from './middlewares/notFound';
import authRoutes from './features/auth/authRoutes'
import stationRoutes from './features/superadmin/stationRoutes';
import superAdminComponentRoutes from './features/superadmin/componentRoutes';
import userRoutes from './features/users/userRoutes'
import teamsRouter from './features/teams/teamsRoutes';
import componentRoutes from './features/component/componentRoutes';
import assignmentRoutes from './features/assignment/assignmentRoutes';
import superAdminAssignmentRoutes from './features/superadmin/assignmentRoutes';
import userAssignmentRoutes from './features/user/userAssignmentRoutes';
import submissionRoutes from './features/submissions/submissionRoutes';


const app: Application = express();

// Middlewares
app.use(cors({
  origin: env.CLIENT_URL,
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Base Routes Placeholder
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'up' });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/user', userRoutes);
app.use('/api/v1/user', userAssignmentRoutes);
app.use('/api/v1/super-admin', stationRoutes);
app.use('/api/v1/super-admin', superAdminComponentRoutes);
app.use('/api/v1/spotcheck-admin/teams', teamsRouter);
app.use('/api/v1/spotcheck-admin/components', componentRoutes);
app.use('/api/v1/spotcheck-admin/assignments', assignmentRoutes);
app.use('/api/v1/super-admin', superAdminAssignmentRoutes);
app.use('/api/v1/submissions', submissionRoutes);

// Catch-all route handler for undefined endpoints
app.use(notFound);

// Centralized operational and system error handling pipeline
app.use(globalErrorHandler);

export default app;