import { Request, Response } from 'express';
import { syncService } from '../services/syncService';

function getUserId(req: Request) {
  const userId = req.user?.id;
  if (!userId) throw new Error('Usuário não autenticado');
  return userId;
}

export const syncController = {
  async action(req: Request, res: Response) {
    try {
      const result = await syncService.applyAction(getUserId(req), req.body ?? {});
      return res.json(result);
    } catch (error: any) {
      if (error?.code === 'P2002') {
        return res.json({ message: 'Ação já aplicada', idempotent: true });
      }
      if (error?.message === 'Ação de sincronização inválida') {
        return res.status(400).json({ message: error.message });
      }
      return syncController.handleError(res, error);
    }
  },

  async pull(req: Request, res: Response) {
    try {
      const result = await syncService.pull(getUserId(req), req.query.since as string | undefined);
      return res.json(result);
    } catch (error) {
      return syncController.handleError(res, error);
    }
  },

  async push(req: Request, res: Response) {
    try {
      const result = await syncService.push(getUserId(req), req.body ?? {});
      return res.json(result);
    } catch (error) {
      return syncController.handleError(res, error);
    }
  },

  handleError(res: Response, error: unknown) {
    if (error instanceof Error) {
      if (error.message.includes('autenticado')) {
        return res.status(401).json({ message: error.message });
      }

      return res.status(500).json({ message: error.message });
    }

    return res.status(500).json({ message: 'Erro ao sincronizar dados' });
  },
};
