# EixoFit 🏋️

🎭 O Robin Bug cria. 🤖 O Bugzinho explica. 💻 Você usa de graça.

## 🎭 O Bug apresenta

Cúmplice, criei o **EixoFit**: uma plataforma web para professores de educação física e personal trainers cadastrarem alunos, montarem fichas de treino e entregarem a ficha em **PDF** ou pelo **WhatsApp** — sem cobrar pelo aplicativo.

Meu plano maligno? Você não pagar nada. 😂

É a **etapa 1** do projeto: o fluxo completo *cadastrar aluno → montar treino → salvar → gerar PDF → compartilhar*. Não inclui cobrança, gestão de academias, catracas nem geração de treinos por IA.

## Status atual: código-fonte publicado, serviço online em preparação 🚧

O código-fonte do EixoFit **0.1.0** está aqui, aberto e gratuito. **Ainda não existe um site público do EixoFit no ar para você só entrar e usar** — e a gente não vai fingir que existe.

Para usar hoje, é preciso rodar o código num computador ou servidor seu (o Bugzinho explica abaixo). Um ambiente público, com domínio, HTTPS, e-mail de recuperação funcionando e teste real com personal trainer, ainda está em preparação. Quando existir e estiver testado, o endereço aparece aqui e na página de links: https://eusourobinbug.github.io/links/

## 🤖 O Bugzinho explica, passo a passo

> Aprendi uma coisa! Vem que eu te mostro. — Bugzinho

1. **O professor cria a conta** (nome, e-mail e senha) e completa o perfil, com foto e logo se quiser.
2. **Cadastra o aluno**: nome, telefone/WhatsApp, objetivo e nível. Observações privadas e restrições ficam só para o professor — nunca entram no PDF nem na página do aluno.
3. **Monta a ficha** no editor (pensado para celular): divisões Treino A, B, C…, exercícios da biblioteca de 65 exercícios iniciais ou próprios, séries, repetições, carga e descanso.
4. **Entrega a ficha**: gera o **PDF** em A4, compartilha o arquivo, ou envia pelo **WhatsApp** uma mensagem pronta com o link da ficha. O link pode ser substituído ou revogado a qualquer momento.
5. **Acompanha no painel**: alunos ativos, fichas ativas e fichas com revisão próxima ou vencida.

Sem vergonha de perguntar: ninguém nasce sabendo. 💙

## O que já funciona no código

- Cadastro, login, logout e recuperação de senha por e-mail (link de uso único, válido por 1 hora).
- Alunos com pesquisa sem diferenciar acentos, edição, arquivamento e restauração.
- Biblioteca de 65 exercícios iniciais com instruções em texto próprio, sem imagens ou vídeos de terceiros; cada professor recebe sua cópia editável.
- Editor de fichas com reordenação, duplicação independente, modelos e aviso de alterações não salvas.
- PDF A4 com acentos, várias páginas sem cortar linha de exercício, links de vídeo clicáveis e "Página X de Y".
- Link compartilhável da ficha com token aleatório, página do aluno no celular sem login e botão de baixar o PDF.
- Envio pelo WhatsApp com mensagem editável — o envio só acontece quando o professor confirma no WhatsApp.
- Isolamento entre professores: ninguém acessa aluno, ficha, foto ou PDF de outro professor (coberto por testes automatizados).

Limitações conhecidas: quem tiver o link da ficha consegue vê-la até o link ser revogado; emojis digitados na ficha não aparecem no PDF (a fonte padrão não tem emojis); a biblioteca não traz imagens nem vídeos.

## Como rodar no seu computador (para testar e desenvolver)

Requisito: **Node.js 22.13 ou superior** (testado no Node 26). Confira com `node -v`.

```bash
npm install
cp .env.example .env        # no Windows (PowerShell): Copy-Item .env.example .env
npm run migrate             # cria o banco em data/eixofit.db
npm run seed:demo           # (opcional) conta de demonstração com dados fictícios
npm start                   # http://localhost:3000
```

- Desenvolvimento com recarga automática: `npm run dev`
- Testes automatizados dos fluxos críticos: `npm test`

A conta de demonstração (`npm run seed:demo`) usa **somente dados fictícios**, marcados com o selo "fictício" na interface. Ela é para teste local: **nunca deixe a conta demo ativa num ambiente público**. Para apagar: `npm run seed:demo -- --remove`.

## Custos e serviços externos — com honestidade 💸

O aplicativo é gratuito e o código é aberto. Mas **colocar um serviço no ar tem custos de operação**, e é justo você saber:

- **Hospedagem/servidor**: para o aluno abrir o link no celular, o EixoFit precisa estar publicado com domínio e **HTTPS**. Isso normalmente custa uma mensalidade de hospedagem (ou um computador seu ligado, com túnel). O banco é SQLite num arquivo, então é preciso disco persistente e backup de `data/eixofit.db` e `data/uploads/`.
- **E-mail (SMTP)**: a recuperação de senha em produção exige um provedor de e-mail (Brevo, Amazon SES, Mailgun, Resend via SMTP, Gmail com senha de app etc.). Planos gratuitos existem, mas têm limites; volume maior pode custar.
- **WhatsApp**: não há custo de API — o EixoFit monta a mensagem e abre o `wa.me`; quem envia é o professor, pelo próprio WhatsApp.
- **Domínio**: opcional, mas recomendado para um endereço profissional; tem custo anual no registrador.

Ou seja: **o app é grátis; a operação de um serviço público não é automaticamente grátis**. Quem hospedar a própria cópia assume esses custos. Se um dia o Robin Bug mantiver um ambiente público, os custos e limites serão explicados aqui, sem letra miúda.

Configuração completa das variáveis: [`.env.example`](.env.example). Em produção: `NODE_ENV=production`, `APP_URL` com o domínio HTTPS, `TRUST_PROXY=true` atrás de proxy reverso e SMTP preenchido.

## Privacidade e LGPD 🔒

O EixoFit guarda dados de professores e alunos (nome, contato, objetivo, observações e restrições). Quem hospeda uma cópia é o responsável por esses dados perante a LGPD. Leia [`PRIVACY.md`](PRIVACY.md) antes de colocar no ar — inclusive sobre o link da ficha sem login e sobre nunca usar dados reais em demonstrações.

**Neste repositório não há nenhum dado real de aluno ou cliente.** Os únicos exemplos são os dados fictícios da conta de demonstração.

## Tecnologia

Node.js + Express 5, telas em EJS com JavaScript puro (sem etapa de build), banco SQLite pelo módulo nativo `node:sqlite`, PDF com PDFKit e e-mail com Nodemailer. São 5 dependências de produção; não há chaves secretas no código do navegador.

Estrutura: `src/` (servidor, rotas, telas, PDF), `public/` (CSS/JS/ícone), `scripts/` (migração e demo), `test/` (testes ponta a ponta).

## Licença

O código do EixoFit é **MIT** — veja [`LICENSE`](LICENSE). O nome EixoFit/Robin Bug, o personagem Bug/Bugzinho e as artes não estão incluídos nessa licença. Componentes de terceiros mantêm as próprias licenças, listadas em [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Problemas e sugestões

Achou um erro ou tem uma ideia? Abra uma conversa na aba **Issues** deste repositório. **Nunca cole dados reais de alunos** (nome, telefone, foto, ficha) numa issue pública — use dados fictícios para mostrar o problema.

🌎 Vamos fazer do mundo um BUG melhor!
