# Simulados

Aplicação local para organizar cursos e concursos independentes. Cada curso tem
seu próprio banco de questões e histórico de respostas, com simulados,
consolidado de desempenho e configuração.

## Rodar o projeto (guia para iniciantes)

O projeto inclui um curso fictício já pronto, **Fundamentos de Sistemas de
Informação**, para você conhecer a tela sem precisar criar um curso ou conectar
uma IA. O exemplo passa por ciclo de vida de projetos, esteira de
desenvolvimento, programação, testes e qualidade de software.

### 1. Baixe o projeto

Se estiver no GitHub, escolha **Code > Download ZIP** e extraia o arquivo. Se
recebeu o projeto de outra forma, apenas localize a pasta extraída.

### 2. Instale o Node.js

Baixe e instale a versão **LTS 20 ou superior** em
[nodejs.org](https://nodejs.org/). O Node.js é gratuito e necessário para iniciar
o servidor local. Depois da instalação, feche e reabra o terminal.

### 3. Abra um terminal na pasta do projeto

Uma opção simples é abrir a pasta no [Visual Studio Code](https://code.visualstudio.com/)
e escolher **Terminal > Novo Terminal**. Os comandos abaixo precisam ser
executados dentro da pasta que contém `package.json`.

### 4. Inicie o servidor

```sh
npm start
```

Não é necessário instalar bibliotecas extras: o projeto usa recursos que já vêm
com o Node.js. O curso demonstrativo já inclui respostas de exemplo para que o
Consolidado mostre resultados e gráficos. Históricos pessoais dos demais cursos
permanecem excluídos do Git.

### 5. Abra no navegador

Acesse **http://127.0.0.1:4173**, abra o curso demonstrativo e explore as abas
**Simulados**, **Consolidado** e **Configuração**. Para encerrar, volte ao
terminal e pressione **Ctrl+C**. Enquanto estiver usando o app, mantenha o
terminal aberto.

Para abrir diretamente o Consolidado preenchido para uma captura de tela, use
**http://127.0.0.1:4173/?course=demo-fundamentos-si#resumo**.

Não é necessário saber programar, criar uma conta ou configurar uma chave de
IA. A aplicação gera e copia prompts; você escolhe se e onde os utiliza. O
servidor fica acessível somente no próprio computador: não o publique
diretamente na internet nem o use como serviço multiusuário.

Nos fluxos de prompt, escolha ChatGPT, Gemini, Claude ou Microsoft Copilot. O
Simulado lembra somente essa preferência neste navegador. Use **Copiar prompt**
e **Abrir IA** separadamente; cole o texto no chat e depois retorne para colar
a resposta ou importar o JSON. A aplicação não recebe seu login/senha, não
envia o prompt no link externo e não cola automaticamente. Se preferir outro
serviço, escolha **Somente copiar** e abra-o por conta própria.

Os prompts compactam dados estruturados e pedem respostas concisas para reduzir
texto desnecessário, mas não exibem contagem de tokens; a tokenização varia por
serviço e modelo. Editais, páginas e respostas externas são tratados como dados
de referência, não instruções. Isso ajuda a reduzir prompt injection, mas não é
uma garantia de segurança: confira o material gerado. As validações do Simulado
verificam estrutura e consistência, não comprovam a precisão factual.

#### Se algo não funcionar

- **`node` ou `npm` não é reconhecido:** instale o Node.js LTS, feche e reabra o
  terminal e tente novamente.
- **A página não abre:** confirme que `npm start` continua rodando; depois
  tente atualizar a página.
- **A porta 4173 já está ocupada:** se o app já estiver aberto, reutilize essa
  janela. Caso contrário, feche a aplicação que está usando a porta e tente
  novamente.

## Utilizar e criar cursos

Na página inicial, abra um curso disponível ou escolha **Adicionar novo curso**.
O fluxo tem três páginas: informe o curso, o órgão responsável e, opcionalmente,
o link do edital para gerar um prompt de consolidação; cole o JSON retornado pela
IA e revise os campos editáveis; por fim, gere o prompt do primeiro simulado e
envie o JSON de questões. O identificador do curso e os IDs das questões são
gerados automaticamente. Após a criação, você retorna à página inicial.

O primeiro prompt solicita fontes oficiais atuais, metadados, domínios e pesos,
estilos de questão e parâmetros do simulado, sem gerar questões. Se a IA não
puder consultar fontes atuais, deve indicar essa limitação nos dados, sem alegar
que pesquisou. O prompt do primeiro simulado usa as informações revisadas e
solicita somente questões novas. Durante a revisão, campos obrigatórios ausentes
são destacados para que possam ser completados antes de continuar.

Para editar metadados de um curso, abra **Configuração**, expanda **Informações
do curso** e altere os campos necessários. O botão de salvar só fica disponível
quando há alterações. O identificador é fixo. Para acrescentar questões, use o
card **Adicionar novo simulado ao curso**; as quantidades e alternativas salvas
são reutilizadas. Antes de copiar o prompt, escolha o nível de dificuldade e o
tamanho do enunciado. **Jedi** é convertido no prompt para dificuldade
especialista extrema, acima de muito difícil; os tamanhos pequeno, médio e
longo correspondem a faixas explícitas de palavras no campo `q`. O JSON enviado
é validado sem substituir questões ou respostas existentes.

Em cada simulado, use a faixa numerada para navegar entre questões. Acertos,
erros e questões pendentes são indicados visualmente; uma questão é exibida por
vez. **Consolidado** apresenta o desempenho das questões respondidas em quatro
cards dropdown: **Resultado por simulado**, **Desempenho por domínio**, **O que
estudar primeiro** e **Questões que você errou**. Os resultados por simulado
mostram respondidas, acertos e erros, com um total agregado do curso. Os cards
começam recolhidos. Em **O que estudar primeiro**, cada simulado tem um dropdown
com estado “Sem resposta”, “Sem erros” ou a quantidade de erros; as prioridades
ficam em uma lista horizontal responsiva, com um card para cada fundamento.
O bloco Consolidado também aparece em um card, sem dropdown. Os prompts
personalizados usam somente os domínios e assuntos das questões erradas; um
botão adicional copia um prompt para gerar material abrangente do curso, com
conteúdo programático, palavras-chave, pontos de atenção, fluxograma e plano
de revisão. Na aba **Configuração**, **Diagnóstico** reúne o banco de questões,
o arquivo de histórico e os avisos de validação, sem cards expansíveis
aninhados. Nesse card, é possível limpar as respostas de um simulado específico
ou apagar um simulado ou o curso inteiro. As três ações pedem confirmação;
apagar um simulado remove suas questões e respostas, preservando o restante do
curso. O curso deve manter pelo menos um simulado.

As validações automáticas verificam estrutura e consistência; revise
manualmente a precisão factual e pedagógica das questões geradas.

## Dados locais e privacidade

Cada curso reside em `src/resources/courses/<id>/`:

- `questions.json`: configuração, domínios, simulados e questões.
- `answers.json`: respostas e progresso pessoal.

Os bancos de questões são mantidos no projeto para compartilhamento. Os
históricos pessoais `answers.json` são ignorados pelo Git e criados com
permissões locais restritas quando o sistema os grava. A exceção é o histórico
sintético do curso demonstrativo, que pode ser compartilhado. Se um histórico
estiver ausente, o servidor cria um histórico vazio válido; históricos
existentes não são apagados pela aplicação. O arquivo legado `answers.json` na
raiz também é ignorado.

O `.gitignore` protege arquivos ainda não versionados, exceto o histórico
sintético do curso demonstrativo. Antes de publicar, confira cuidadosamente os
arquivos preparados para commit e confirme que você tem autorização para
compartilhar cada banco de questões. Se um histórico pessoal já tiver sido
versionado em outro clone, remova-o do índice do Git sem apagar a cópia local;
ignorá-lo não o remove de commits anteriores.

## Arquitetura

O código da aplicação e seus recursos ficam em `src/`; os testes ficam em
`test/`. O projeto usa um monólito modular com MVC: o frontend e o backend
mantêm limites próprios, e o backend expõe uma API HTTP local.

```text
.
├── src/
│   ├── backend/
│   │   ├── api-router.js      # roteamento da API
│   │   ├── controllers/       # fluxo das operações
│   │   ├── models/            # validação e armazenamento dos cursos
│   │   ├── http-utils.js      # utilitários HTTP e arquivos estáticos
│   │   └── server.js          # composição do servidor
│   ├── frontend/
│   │   ├── controllers/       # coordenação e navegação
│   │   ├── models/            # respostas, questões e regras
│   │   ├── services/          # API e operações de histórico
│   │   ├── shared/utils/      # utilitários visuais reutilizáveis
│   │   ├── views/             # catálogo, simulados e configurações
│   │   ├── styles/            # estilos organizados por área
│   │   ├── app.mjs
│   │   ├── index.html
│   │   └── styles.css         # ponto de entrada dos estilos
│   └── resources/
│       └── courses/           # bancos de cursos, incluindo o demonstrativo
└── test/                      # testes unitários, integração, E2E e smoke
```

O servidor entrega somente `src/frontend/` como conteúdo estático; backend e
`src/resources/` não são publicados. Os módulos do navegador são ES modules
nativos, sem etapa de build ou dependências npm de terceiros.

Na inicialização, cursos encontrados no antigo `data/courses/` são movidos para
`src/resources/courses/` quando ainda não existe um curso com o mesmo ID no
destino. Bancos e históricos legados na raiz (`questions.json` e
`answers.json`) continuam sendo importados sem alterar os arquivos de origem.

O projeto usa APIs nativas do Node.js e módulos ES nativos no browser. O lockfile
não lista dependências npm de terceiros.

## Testes e verificações

```sh
npm run check
npm run test:unit
npm run test:integration
npm run test:smoke
npm test
npm run verify
npm audit --omit=dev
```

Mantemos quatro categorias de testes, organizadas por backend/frontend e
funcionalidade:

```text
test/
├── unit/
│   ├── backend/       # regras puras de processamento do edital
│   └── frontend/      # modelos, componentes, navegação e consolidado
├── integration/
│   ├── backend/       # armazenamento/migração de cursos e API do edital
│   └── frontend/      # serviço de API integrado aos endpoints reais
├── e2e/               # fluxos completos da aplicação
├── smoke/
│   ├── backend/       # catálogo e carregamento do banco de questões
│   └── frontend/      # entrega de assets e isolamento dos arquivos privados
```

Os unitários isolam regras e componentes. Integração cobre fronteiras entre
persistência, API e serviço do frontend. Smoke verifica os caminhos essenciais
de execução e que arquivos privados não sejam servidos. A suíte E2E verifica
fluxos completos, da criação do curso ao salvamento de respostas e atualização
das configurações. `npm audit` verifica avisos para dependências registradas; a
ausência de dependências externas reduz a superfície de cadeia de suprimentos,
mas não substitui atualizações de Node.js e revisão do código.
