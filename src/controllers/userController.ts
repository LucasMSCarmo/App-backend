import { Request, Response } from 'express';
import { userService } from '../services/userService';

export const userController = {
  async findByEmail(req: Request, res: Response) {
    try {
      const result = await userService.findByEmail(String(req.query.email ?? ''));
      return res.json(result);
    } catch (error) {
      return userController.handleError(res, error);
    }
  },

  handleError(res: Response, error: unknown) {
    if (error instanceof Error) {
      if (error.message.includes('obrigatório')) {
        return res.status(400).json({ message: error.message });
      }
      if (error.message.includes('não encontrado')) {
        return res.status(404).json({ message: error.message });
      }

      return res.status(500).json({ message: error.message });
    }

    return res.status(500).json({ message: 'Erro ao buscar usuário' });
  },
};
