import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/database';

function generateToken(userId: string) {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET!,
    { expiresIn: '30d' }
  );
}

export const authService = {
  async register(name: string, email: string, password: string) {
    if (!name || !email || !password) {
      throw new Error('Todos os campos são obrigatórios');
    }
    try {
      const hashed = await bcrypt.hash(password, 10);
      const user = await prisma.user.create({
        data: { name, email, password: hashed },
      });
      const token = generateToken(user.id);
      return { token, user: { id: user.id, name: user.name, email: user.email } };
    } catch (e: any) {
      if (e.code === 'P2002') {
        throw new Error('Email já registrado');
      }
      throw e;
    }
  },

  async login(email: string, password: string) {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) throw new Error('Usuário não encontrado');

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) throw new Error('Senha incorreta');

    const token = generateToken(user.id);

    return { token, user: { id: user.id, name: user.name, email: user.email } };
  },
};