import { Router } from 'express';
import { taskController } from '../controllers/taskController';

const router = Router();

router.get('/', taskController.getTasks);
router.post('/', taskController.createTask);
router.put('/:id', taskController.updateTask);
router.delete('/:id', taskController.deleteTask);

// Rotas de membros
router.post('/:taskId/members', taskController.addMember);
router.delete('/:taskId/members/:memberId', taskController.removeMember);

export default router;