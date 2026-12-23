# Pendências de publicação — EixoFit

Estado em 23/12/2026: código-fonte 0.1.0 preparado em cópia limpa. **Nenhum serviço público no ar, nenhuma release/download** — o EixoFit é um aplicativo web que roda num servidor; "baixar" aqui significa clonar o código ou, no futuro, usar um ambiente hospedado.

## Antes de anunciar um serviço online (bloqueios)

1. **Ambiente público testado**: hospedagem com disco persistente para SQLite/uploads, domínio, HTTPS, `APP_URL`/`NODE_ENV=production`/`TRUST_PROXY` corretos e backup automático de `data/eixofit.db` + `data/uploads/`.
2. **E-mail de produção**: SMTP real configurado e recuperação de senha testada de ponta a ponta (entrega, spam, link de uso único).
3. **Teste real**: fluxo completo com personal trainer e aluno de verdade (celular, PDF, WhatsApp, link revogado), só com dados autorizados; compartilhamento nativo de arquivo em celular real com HTTPS.
4. **Privacidade/LGPD do serviço**: política própria do ambiente público, base legal, prazo de guarda, canal para direitos do titular e decisão sobre cadastro aberto ou fechado. Conta de demonstração **removida** do ambiente público.
5. **Custos definidos e explicados**: hospedagem, e-mail e domínio — quem paga, limites do plano gratuito e o que acontece se o custo crescer. Não prometer "grátis para sempre" sem essa conta fechada.
6. **Operação**: monitoramento, atualização de dependências, limite de abuso/cadastro e plano de resposta a incidente com dados de alunos.

## Antes de uma release (ZIP do código)

1. Rodar `npm ci` + `npm test` a partir da cópia limpa publicada e registrar o resultado.
2. Conferir licenças das dependências transitivas no `package-lock.json` (há pacotes sem campo de licença no lock — confirmar no pacote instalado).
3. Gerar ZIP sem `node_modules/`, `data/`, `.env` e saídas de teste, com `SHA256SUMS.txt`.

## Fora do pacote limpo (de propósito)

`node_modules/`, banco `data/eixofit.db` (+ `-shm`/`-wal`), uploads, e-mails de desenvolvimento, `test-output/` (PDF de teste) e qualquer `.env` real. Os únicos dados de exemplo são fictícios (`scripts/seed-demo.js`, selo "fictício"); a senha da conta demo é pública de propósito para teste local e **não** pode existir em produção.
