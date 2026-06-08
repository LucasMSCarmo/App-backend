import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/database';

type PublicUser = {
  id: string;
  name: string;
  email: string;
};

function generateToken(userId: string) {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET!,
    { expiresIn: '30d' }
  );
}

function toPublicUser(user: PublicUser) {
  return { id: user.id, name: user.name, email: user.email };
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
      return { token, user: toPublicUser(user) };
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

    return { token, user: toPublicUser(user) };
  },

  async me(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true },
    });

    if (!user) throw new Error('Usuário não encontrado');

    return { user };
  },

  async updateProfile(userId: string, data: { name?: string; email?: string }) {
    const updateData: { name?: string; email?: string } = {};

    if (data.name !== undefined) {
      const name = data.name.trim();
      if (!name) throw new Error('Nome é obrigatório');
      updateData.name = name;
    }

    if (data.email !== undefined) {
      const email = data.email.trim().toLowerCase();
      if (!email) throw new Error('Email é obrigatório');
      updateData.email = email;
    }

    if (!updateData.name && !updateData.email) {
      throw new Error('Nenhuma informação para atualizar');
    }

    try {
      const user = await prisma.user.update({
        where: { id: userId },
        data: updateData,
        select: { id: true, name: true, email: true },
      });

      return { user };
    } catch (e: any) {
      if (e.code === 'P2002') {
        throw new Error('Email já registrado');
      }
      if (e.code === 'P2025') {
        throw new Error('Usuário não encontrado');
      }
      throw e;
    }
  },

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    if (!currentPassword || !newPassword) {
      throw new Error('Senha atual e nova senha são obrigatórias');
    }

    if (newPassword.length < 6) {
      throw new Error('A nova senha deve ter pelo menos 6 caracteres');
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new Error('Usuário não encontrado');

    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) throw new Error('Senha atual incorreta');

    const hashed = await bcrypt.hash(newPassword, 10);

    await prisma.user.update({
      where: { id: userId },
      data: { password: hashed },
    });

    return { message: 'Senha atualizada com sucesso' };
  },
};
