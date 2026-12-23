# Avisos de terceiros — EixoFit

O código do EixoFit é MIT (veja `LICENSE`). As bibliotecas abaixo são de terceiros, baixadas pelo `npm install` a partir dos registros oficiais — **não são copiadas neste repositório** (`node_modules/` fica fora) e mantêm as próprias licenças. As versões exatas estão travadas em `package-lock.json`.

## Dependências de produção

| Biblioteca | Uso | Licença |
|---|---|---|
| Express 5 | servidor web | MIT |
| EJS 7 | telas (templates) | Apache-2.0 |
| Multer 2 | upload de foto/logo | MIT |
| Nodemailer 10 | e-mail de recuperação de senha (SMTP) | MIT-0 |
| PDFKit 0.21 | geração do PDF da ficha | MIT |

## Dependência de desenvolvimento/teste

| Biblioteca | Uso | Licença |
|---|---|---|
| unpdf 2 | leitura do PDF nos testes automatizados | MIT |

As dependências indiretas (transitivas) e suas licenças estão listadas em `package-lock.json` — majoritariamente MIT, com alguns pacotes ISC e BSD-3-Clause. Ao redistribuir um pacote montado com `node_modules/`, inclua os arquivos de licença de cada biblioteca, como exigem as respectivas licenças.

## Conteúdo e marcas

- A biblioteca inicial de 65 exercícios tem instruções em **texto próprio** do projeto, sem imagens ou vídeos de terceiros. Links de vídeo cadastrados pelo professor são responsabilidade dele.
- WhatsApp é marca da Meta. O EixoFit apenas abre links `wa.me` no aparelho do professor; não há afiliação com a Meta.
- A arte do Robin Bug/Bugzinho (`public/img/robin-bug.webp`) e o nome EixoFit/Robin Bug **não** estão sob a licença MIT do código.
