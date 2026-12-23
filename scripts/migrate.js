import { config } from '../src/config.js';
import { migrate, openDb } from '../src/db/index.js';

openDb();
migrate();
console.log(`Banco de dados pronto em ${config.databasePath}`);
