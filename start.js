import app from './server.js';
import { configureDatabase } from './db.js';

try {
  configureDatabase();
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '127.0.0.1', () => console.log('PhoneHub: http://localhost:' + port));
} catch (error) {
  console.error(error instanceof TypeError ? 'Kiểm tra định dạng DATABASE_URL.' : error.message);
  process.exitCode = 1;
}
