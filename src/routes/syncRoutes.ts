import { Router } from 'express';
import { syncController } from '../controllers/syncController';
import { authMiddleware } from '../middlewares/authMiddleware';

const router = Router();

router.use(authMiddleware);

router.post('/action', syncController.action);
router.get('/pull', syncController.pull);
router.post('/push', syncController.push);

export default router;
