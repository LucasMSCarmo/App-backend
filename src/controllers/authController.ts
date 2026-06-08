import { Request, Response } from 'express';
import { authService } from '../services/authService';

export const authController = {
  async register(req: Request, res: Response) {
    try {
      const { name, email, password } = req.body;
      const user = await authService.register(name, email, password);
      res.status(201).json(user);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  },

  async login(req: Request, res: Response) {
    try {
      const { email, password } = req.body;
      const result = await authService.login(email, password);
      res.json(result);
    } catch (err: any) {
      res.status(401).json({ error: err.message });
    }
  },

  async me(req: Request, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ message: 'Usuário não autenticado' });

      const result = await authService.me(userId);
      return res.json(result);
    } catch (err: any) {
      if (err.message?.includes('não encontrado')) {
        return res.status(404).json({ message: err.message });
      }

      return res.status(400).json({ error: err.message });
    }
  },

  async updateProfile(req: Request, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ message: 'Usuário não autenticado' });

      const { name, email } = req.body;
      const result = await authService.updateProfile(userId, { name, email });
      return res.json(result);
    } catch (err: any) {
      if (err.message?.includes('não encontrado')) {
        return res.status(404).json({ message: err.message });
      }

      return res.status(400).json({ error: err.message });
    }
  },

  async changePassword(req: Request, res: Response) {
    try {
      const userId = req.user?.id;
      if (!userId) return res.status(401).json({ message: 'Usuário não autenticado' });

      const { currentPassword, newPassword } = req.body;
      const result = await authService.changePassword(userId, currentPassword, newPassword);
      return res.json(result);
    } catch (err: any) {
      if (err.message?.includes('não encontrado')) {
        return res.status(404).json({ message: err.message });
      }

      if (err.message?.includes('incorreta')) {
        return res.status(401).json({ error: err.message });
      }

      return res.status(400).json({ error: err.message });
    }
  },
};
