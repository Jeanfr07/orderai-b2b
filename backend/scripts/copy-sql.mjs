// Copia schema.sql y seed.sql a dist/ para que db:reset y el arranque en producción los encuentren.
import { cpSync, mkdirSync } from 'node:fs';

mkdirSync('dist/db', { recursive: true });
for (const file of ['schema.sql', 'seed.sql']) {
  cpSync(`src/db/${file}`, `dist/db/${file}`);
}
console.log('SQL copiado a dist/db');
