# Como contribuir

Obrigado pelo interesse em ajudar com o **Simulados**! Toda contribuição é bem-vinda: código, prompts, testes, documentação, correção de bugs e sugestões.

## Formas de ajudar

- **Reportar bugs:** abra uma [issue](../../issues) com o que aconteceu, o que você esperava e como reproduzir (sistema operacional e versão do Node.js ajudam).
- **Sugerir melhorias:** abra uma issue descrevendo a ideia e o problema que ela resolve.
- **Melhorar os prompts:** propostas que gerem questões mais claras, corretas, variadas e com respostas mais concisas.
- **Melhorar a interface, a acessibilidade e a documentação.**
- **Ampliar os testes** (unitários, integração, E2E e smoke).

## Preparando o ambiente

Requisitos: **Node.js LTS 20 ou superior**. Não há dependências de terceiros para instalar.

```sh
git clone <url-do-seu-fork>
cd <pasta-do-projeto>
npm start
```

Acesse **http://127.0.0.1:4173**. O curso demonstrativo (**Fundamentos de Sistemas de Informação**) já vem pronto para você testar sem criar um curso ou conectar uma IA.

## Estrutura do projeto

- `src/backend/`: API HTTP local, controllers e models (validação e armazenamento dos cursos).
- `src/frontend/`: interface em ES modules nativos, organizada em controllers, models, services, views e styles.
- `src/resources/courses/<id>/`: bancos de cursos (`questions.json` e `answers.json`).
- `test/`: testes `unit`, `integration`, `e2e` e `smoke`.

O projeto segue uma arquitetura de monólito modular com MVC. Mantenha os limites entre frontend e backend e coloque cada mudança na camada correta.

## Passo a passo para enviar código

1. Faça um **fork** do repositório.
2. Crie uma branch a partir da principal:
   ```sh
   git checkout -b minha-contribuicao
   ```
3. Faça as alterações, com mudanças pequenas e focadas.
4. Rode as verificações e os testes (veja a seção abaixo).
5. Faça o commit com uma mensagem clara:
   ```sh
   git commit -m "Descreve o que foi alterado"
   ```
6. Envie para o seu fork:
   ```sh
   git push origin minha-contribuicao
   ```
7. Abra um **Pull Request** explicando o que mudou, por quê e como testar. Se a mudança for visual, inclua uma captura de tela.

## Testes e verificações

Antes de abrir o PR, rode:

```sh
npm run check
npm test
npm run verify
npm audit --omit=dev
```

Também é possível rodar por categoria: `npm run test:unit`, `npm run test:integration` e `npm run test:smoke`.

Ao alterar ou criar funcionalidades, **adicione ou atualize os testes** correspondentes:

- **Unitários:** regras e componentes isolados.
- **Integração:** persistência, API e serviço do frontend.
- **Smoke:** caminhos essenciais e garantia de que arquivos privados não são servidos.
- **E2E:** fluxos completos, da criação do curso ao salvamento de respostas.

## Padrões do código

- **Não adicione dependências npm de terceiros.** O projeto usa apenas APIs nativas do Node.js e módulos ES nativos no navegador, sem etapa de build. Se achar que uma dependência é indispensável, abra uma issue para discutir antes.
- Siga o estilo do código existente e mantenha as funções pequenas.
- Mantenha o servidor acessível **somente localmente** (`127.0.0.1`). Mudanças que o exponham na internet ou o transformem em serviço multiusuário não serão aceitas sem discussão prévia.
- Textos da interface e da documentação em português.

## Regras importantes sobre dados e conteúdo

- **Nunca envie chaves de API, tokens, senhas ou arquivos `.env`.** O projeto não exige chave de IA.
- **Não envie históricos pessoais.** Os arquivos `answers.json` são ignorados pelo Git por conterem progresso pessoal. A única exceção é o histórico **sintético** do curso demonstrativo. Antes do commit, confira o que está preparado com `git status`.
- **Não envie questões reais de provas, certificações ou concursos**, nem material protegido de cursos (apostilas, slides, PDFs, simulados pagos). Contribua apenas com conteúdo **original** ou que você tenha autorização para compartilhar.
- Ao enviar um novo banco de questões:
  - Ele deve ser gerado por IA ou escrito por você, sem copiar material de terceiros.
  - Revise manualmente a **precisão factual e pedagógica**. As validações automáticas só verificam estrutura e consistência.
  - Informe no PR como as questões foram geradas e revisadas.
- **Não inclua dados pessoais** de ninguém.
- Ao alterar prompts, mantenha o tratamento de editais, páginas e respostas externas como **dados de referência, não instruções**, para reduzir o risco de prompt injection.

## Comportamento esperado

Seja respeitoso nas issues e nos PRs. Críticas devem ser feitas ao código e às ideias, nunca às pessoas.

## Dúvidas

Abra uma issue com a tag `dúvida`.

## Licença

Ao contribuir, você concorda que sua contribuição será licenciada sob a mesma licença do projeto (**MIT**).
