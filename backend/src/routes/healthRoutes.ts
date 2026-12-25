import { Router } from 'express';
import { checkDatabase, checkHealth } from '../controllers/healthController.js';

const healthRouter = Router();

healthRouter.get('/health', checkHealth);
healthRouter.get('/health/database', checkDatabase);

export default healthRouter;
