import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import authRoutes from './routes/authRoutes';
import syncRoutes from './routes/syncRoutes';
import userRoutes from './routes/userRoutes';

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/auth', authRoutes);
app.use('/sync', syncRoutes);
app.use('/users', userRoutes);

const server = app.listen(port, '0.0.0.0');

server.on('listening', () => {
  console.log(`Servidor rodando na porta ${port}`);
});

server.on('error', (error) => {
  console.error('Não foi possível iniciar o servidor:', error);
  process.exit(1);
});
