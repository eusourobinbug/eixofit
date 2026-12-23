# Privacidade — EixoFit

Este documento explica quais dados o EixoFit trata e o que quem hospeda uma cópia precisa saber. Ele **não substitui** uma política de privacidade própria do serviço que você colocar no ar, nem orientação jurídica sobre a LGPD (Lei nº 13.709/2018).

## Quem é responsável pelos dados

O EixoFit é um aplicativo de código aberto. **Quem hospeda uma cópia** (o personal trainer, a academia ou o Robin Bug, num eventual ambiente público) é o controlador dos dados guardados naquela cópia e responde por eles perante alunos e a LGPD: base legal, finalidade, prazo de guarda, direitos do titular (acesso, correção, exclusão) e segurança.

Neste repositório **não há dados reais** de professores, alunos ou clientes. Os únicos exemplos são fictícios (conta de demonstração local, marcada como "fictício").

## Dados tratados pelo aplicativo

- **Professor**: nome, e-mail, senha (guardada só como hash `scrypt`), telefone, registro profissional opcional, foto e logo opcionais.
- **Aluno**: nome, foto opcional, telefone/WhatsApp, e-mail opcional, objetivo, nível, situação (ativo/inativo), observações privadas e restrições de saúde informadas pelo professor.
- **Fichas de treino**: exercícios, séries, cargas, orientações e datas.
- **Sessões e recuperação de senha**: apenas o hash dos tokens fica no banco; o link de recuperação vale 1 hora e é de uso único.
- **Logs do servidor**: só tipo e mensagem de erro, sem corpo de requisição; URLs com token aparecem mascaradas (`/f/[token]`).

Observações privadas e restrições do aluno aparecem **somente para o professor**: nunca entram no PDF, na página compartilhada nem na mensagem de WhatsApp.

## Link da ficha (página do aluno)

A ficha pode ser compartilhada por um link com token aleatório de 256 bits, **sem login**. Quem tiver o link consegue ver a ficha e baixar o PDF até o professor revogar ou substituir o link (arquivar a ficha ou o aluno também desativa). Trate esse link como uma chave: envie só para o aluno, pelo canal que ele usa, e revogue se vazar.

## Serviços externos

- **E-mail (SMTP)**: usado só para recuperação de senha, pelo provedor que o hospedeiro configurar. Sem SMTP em produção, a recuperação mostra erro em vez de fingir que enviou.
- **WhatsApp**: o EixoFit apenas monta a mensagem e abre o `wa.me` no aparelho do professor. Nenhum dado é enviado a servidores do Robin Bug; o envio acontece no WhatsApp do professor, sujeito aos termos do WhatsApp/Meta.
- **Links de vídeo**: opcionais, cadastrados pelo professor; devem ser dele ou ter autorização de uso.
- Não há anúncios, rastreadores nem coleta para o Robin Bug no código.

## Cuidados de quem hospeda

1. Use **HTTPS** sempre (`APP_URL` com domínio seguro, `NODE_ENV=production`).
2. Faça **backup** de `data/eixofit.db` e `data/uploads/` e proteja esses arquivos — eles contêm dados pessoais.
3. **Nunca** deixe a conta de demonstração ativa em ambiente público e nunca use dados reais em testes/demonstrações públicas.
4. Informe professores e alunos, em linguagem simples, quais dados são guardados, para quê e por quanto tempo; atenda pedidos de acesso, correção e exclusão.
5. Colete só o necessário: observação/restrição de saúde é dado sensível — registre apenas o que for indispensável ao treino, com ciência do aluno.
6. Mantenha o servidor atualizado e restrinja quem tem acesso ao banco e aos backups.

## Contato

Dúvidas sobre este documento: abra uma conversa na aba **Issues** do repositório — **sem dados pessoais reais** na mensagem.
