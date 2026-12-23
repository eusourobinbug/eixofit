import { config, smtpConfigured } from './config.js';
import { migrate, openDb } from './db/index.js';
import { createApp } from './app.js';

openDb();
migrate();

const app = createApp();
app.listen(config.port, () => {
  console.log(`EixoFit rodando em ${config.appUrl} (porta ${config.port})`);
  if (!smtpConfigured) {
    console.log('Aviso: SMTP não configurado. E-mails de recuperação de senha serão salvos em data/dev-mail/ (apenas desenvolvimento).');
  }
});
