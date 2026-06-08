import { prisma } from '../config/database';

export const userService = {
  async findByEmail(emailValue: string) {
    const email = emailValue.trim().toLowerCase();
    if (!email) throw new Error('E-mail é obrigatório');

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true },
    });

    if (!user) throw new Error('Usuário não encontrado');

    return { user };
  },
};
