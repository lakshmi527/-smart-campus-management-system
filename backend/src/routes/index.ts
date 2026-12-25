import { Router } from 'express';
import adminRouter from './adminRoutes.js';
import authRouter from './authRoutes.js';
import clubRouter from './clubRoutes.js';
import dashboardRouter from './dashboardRoutes.js';
import electiveRouter from './electiveRoutes.js';
import eventRouter from './eventRoutes.js';
import facultyRouter from './facultyRoutes.js';
import healthRouter from './healthRoutes.js';
import notificationRouter from './notificationRoutes.js';
import profileRouter from './profileRoutes.js';
import rbacRouter from './rbacRoutes.js';
import reportRouter from './reportRoutes.js';
import timetableRouter from './timetableRoutes.js';

const apiRouter = Router();

apiRouter.use(healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/dashboards', dashboardRouter);
apiRouter.use('/admin', adminRouter);
apiRouter.use('/faculty', facultyRouter);
apiRouter.use('/timetables', timetableRouter);
apiRouter.use('/electives', electiveRouter);
apiRouter.use('/events', eventRouter);
apiRouter.use('/clubs', clubRouter);
apiRouter.use('/notifications', notificationRouter);
apiRouter.use('/profile', profileRouter);
apiRouter.use('/reports', reportRouter);
apiRouter.use(rbacRouter);

export default apiRouter;
