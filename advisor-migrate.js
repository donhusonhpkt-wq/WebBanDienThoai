import { installAdvisorStorage } from './advisor-storage.js';
import { closeDatabase, configureDatabase, tx, withDatabaseMode } from './db.js';
import { requireDatabaseMode } from './public-demo.js';

const targets = [
  { label: 'Production', demo: false, url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL },
  { label: 'Demo', demo: true, url: process.env.PH_DEMO_DATABASE_URL_UNPOOLED || process.env.PH_DEMO_DATABASE_URL }
].filter(target => target.url);

try {
  if (!targets.length) throw new Error('No database configured');
  for (const { label, demo, url } of targets) {
    await withDatabaseMode(demo, async () => {
      configureDatabase(url);
      await requireDatabaseMode();
      await tx(installAdvisorStorage);
    });
    console.log(label + ': advisor storage ready');
  }
} catch (error) {
  console.error('Không thể chuẩn bị cơ sở dữ liệu chatbot.', error.code ?? error.name);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
