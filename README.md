# RPG Tycoon 2

**RPG Tycoon 2** (idealizado por **CaFélix**) é um simulador isométrico em pixel art de um **parque temático medieval de RPG**, inspirado em clássicos como *RollerCoaster Tycoon 2* e RPGs de mesa (d20). Você projeta, expande e administra uma cidadela viva onde aventureiros, aprendizes, bandos e lendas vivas trabalham, exploram masmorras, caçam, pescam, treinam atributos, duelam, enfrentam ameaças e retornam dos mortos nos templos.

---

## Principais Funcionalidades

### 1. Gestão Financeira e Aba **Gerenciar**
- **Balanço por instalação**: receita bruta, gastos de manutenção diária, salários pagos (bosques/florestas) e lucro líquido de cada estabelecimento.
- **Destaques executivos**: identifica automaticamente o local de **Maior Arrecadação**, o de **Maior Gasto**, o **Lucro Líquido** e o total de **Dívidas a Receber**.
- **Métricas de Fauna, Caça e Pesca**: acompanha tentativas, abates, peixes pescados e falhas por falta de presa (com aviso automático sugerindo construir **Criadouro de Caça** ou **Viveiro de Peixes**).
- **Regras do Parque (Duelos)**: configure se aventureiros podem se desafiar em duelos, se há apostas de ouro/itens e o **imposto por combate** cobrado pelo parque.

### 2. Aventureiros RPG (Atributos **3d6**, Testes **d20** e Necessidades)
- **Atributos rolados em 3d6 na criação**: `FOR` (Força), `CON` (Constituição), `DES` (Destreza), `INT` (Inteligência), `CAR` (Carisma) e `SAB` (Sabedoria), com modificadores clássicos `⌊(valor - 10) / 2⌋`.
- **Rolagens d20 em todas as ações**: combate contra monstros, chefes de masmorra, desarme de armadilhas, caça, pesca, treinos de atributos, emboscadas, negociações na taberna e duelos.
- **Visibilidade exclusiva**: o histórico de rolagens `d20` de um aventureiro aparece **apenas quando ele está selecionado** no inspetor lateral.
- **Necessidades estilo RCT2**: barras de **Vida**, **Energia**, **Fome** e **Humor**, além do rótulo de **Vontade atual** (ex.: comer, descansar, assar carne na fogueira, pagar dívida, explorar masmorra).
- **Treinamento e Equipamentos de Atributo**: 6 novas instalações de treino dedicadas (uma para cada atributo) e a **Loja de Relíquias**, que vende **Varas de Pesca** e itens que aumentam atributos.

### 3. Fome, Caça, Pesca, Fogueiras e Fauna Viva
- **Refeições**: disponíveis na **Cozinha de Campanha**, **Estalagem** e **Taberna do Barril Dourado**.
- **Caça com testes d20**: heróis famintos caçam **coelhos** e **alces** pelo mapa. **Caçadas em grupo** recebem bônus e são muito mais fáceis!
- **Animais ágeis e lendários**: as presas fogem e se escondem quando ameaçadas; quanto mais tempo vivem, mais **renome**, **vida** e melhores **troféus** concedem ao serem abatidas.
- **Pesca**: requer **Vara de Pesca** no inventário (vendida no **Cais de Barcos** e na **Loja de Relíquias**).
- **Fogueiras**: permitem assar carne crua/peixes capturados, transformando-os em **refeições assadas** carregadas na mochila.
- **Casas de Criação**: construa **Casa de Criação de Caça** (coelhos e alces) e **Viveiro de Peixes** para repovoar a fauna automaticamente.

### 4. Ressurreição Gratuita, Economia de Trabalho e Saque na Morte
- **Perda total de ouro ao morrer**: quando um aventureiro cai para um **monstro** ou **masmorra**, ele perde **100% do seu ouro**. Até **50%** é usado pelo monstro/masmorra para **evoluir** (nível, armas, armaduras, bando ou armadilhas) e o restante fica como **tesouro acumulado** para quem derrotá-lo.
- **Ressurreição gratuita**: os templos revivem aventureiros caídos **de graça** (mantendo eventuais penalidades de nível/prestígio/maldição de cada divindade). Como voltam **sem ouro**, precisam recomeçar de baixo!
- **Trabalho em recursos**: aventureiros trabalham em **Bosques**, **Florestas**, **Minas de Ouro**, **Minas de Pedras Preciosas** e **Canalizadores Arcanos** para ganhar salário e financiar comida, equipamentos, treinamentos e aventuras.
- **Salários equilibrados**: cada instalação de trabalho possui um **salário justo** ajustável no inspetor. Pagar abaixo do justo gera **insatisfação** nos trabalhadores e penaliza a **reputação** do parque de forma equilibrada.

### 5. Água, Barcos e Porto Obrigatório
- Personagens **não entram nem permanecem na água sem barco** (mesmo com montaria alada); travessias secas exigem **Pontes**.
- Para navegar, o aventureiro aluga um barco no **Cais de Barcos** (`cais_barcos`).
- Ao encerrar o passeio, ele **deve navegar de volta até um porto (`cais_barcos`)** e devolver a embarcação antes de desembarcar em terra.
- Saves antigos com personagens presos na água são corrigidos automaticamente ao carregar.

### 6. Monstros, Calamidades e Fila de Ameaças Gerenciável
- **Calibração por nível**: aprendizes e iniciantes não avançam sozinhos contra monstros muito fortes ou **Calamidades** (titãs que ocupam 2 células do mapa).
- **Ameaça crescente**: monstros vivos roubam recursos e podem fechar até **2 instalações não-básicas** próximas (nunca minas, florestas ou canalizadores arcanos). Instalações fechadas por evento **piscam no mapa** como lembrete para reabertura.
- **Evolução ilimitada**: melhore nível, bando, armas e armaduras de qualquer monstro sem limite; o ouro investido é dividido entre os heróis sobreviventes que o derrotarem.
- **Fila de Ameaças**: na aba **Masmorras**, visualize, **pause/retome**, **reordene** (`↑`/`↓`), **remova** ou **adicione** monstros à fila de eventos.

### 7. Masmorras Personalizáveis e Upgrades
- Evolua cada masmorra individualmente no inspetor:
  - **Profundidade (+Andar)**: aumenta o tempo de exploração e o espólio.
  - **Nível do Chefe**: aumenta dificuldade, prestígio e renome.
  - **Tesouros**: amplia o ouro e a Essência Arcana obtidos.
  - **Armadilhas**: eleva a dificuldade (CD) dos testes d20 de Destreza/Sabedoria.

### 8. Inspetor Ampliado e Personalizações
- Ao clicar em **aventureiros**, **construções** ou **monstros**, o retrato em pixel art é exibido em **tamanho grande** com opções de personalização:
  - **Aventureiros**: renomear, definir **título/alcunha**, escolher **cor da capa** e favoritar.
  - **Construções**: renomear e escolher **cor do estandarte** exibido no mapa.
  - **Monstros**: renomear e escolher **aura/marca visual** no mapa.

### 9. Fusão (Merge) de Construções e Upgrades de Fauna
- **Fusão automática e manual (Nv.1 → Nv.4)**: posicionar duas construções idênticas adjacentes (ou clicar em **Fundir** no inspetor) evolui a estrutura com **novo visual em pixel art** (incluindo bosques e florestas densas/douradas, estandartes e selo `NvX`), maior **capacidade**, **rendimento de madeira/recursos**, **produção passiva mais rápida**, bônus em **masmorras** e **manutenção/dia escalonada**.
- **Bosques e Florestas**: pagam salários diretamente aos aventureiros para buscarem madeira para o parque, agora com rendimento muito mais generoso e escalável por fusão.
- **Upgrades de Caça e Pesca**: a **Casa de Criação de Caça** e o **Viveiro de Peixes** podem ser aprimorados no inspetor para acelerar a reprodução, elevar o limite de fauna e aumentar a chance de presas veteranas/anciãs.

### 10. Reputação Dinâmica, Manutenção Clara e Consequências
- **Reputação que sobe e desce**: calculada a partir dos bônus (construções abertas, fusões, heróis, vitórias) subtraindo **penalidades reais** (construções fechadas, **dias em inadimplência**, mortes sem ressurreição, monstros soltos, fome/humor baixos, escassez de caça e **aventureiros que partiram**).
- **Portões de reputação**: construções de nível alto e especiais exigem **reputação mínima (`minReputation`)** para serem erguidas — exibida diretamente na barra de construção.
- **Má gestão tem consequências**: ficar sem ouro para a manutenção diária gera **inadimplência**, derruba a reputação e o humor e faz aventureiros insatisfeitos ou famintos **abandonarem o parque definitivamente**.
- **Clareza de custos**: a aba **Gerenciar** exibe a manutenção diária total e por estabelecimento, filtros de ordenação (`Manut./d`, `Prejuízo`, `Gasto`, `Receita`), nível médio/XP dos heróis e alertas de prejuízo no inspetor.

### 11. Áudio e Trilha Sonora
- Player integrado na barra superior com múltiplas trilhas procedurais via Web Audio API, controle de volume independente (música/efeitos), troca de faixa e mute global.

---

## Controles

| Ação | Controle |
| --- | --- |
| Mover câmera | Arrastar com o mouse ou `WASD` / Setas |
| Zoom | Roda do mouse ou botões `+` / `-` |
| Rotacionar mapa | `Q` / `E` ou botões de rotação |
| Pausar / Retomar | `Espaço` ou botão na barra superior |
| Inspecionar | Clique esquerdo em herói, construção, monstro ou setor |
| Fechar / Cancelar | Botão `X` ou `Esc` |

---

## Tecnologias

- **React 19** + **TypeScript**
- **Vite 8** + **Tailwind CSS 4**
- **HTML5 Canvas 2D** (renderização isométrica em pixel art + partículas + iluminação dia/noite)
- **Web Audio API** (trilhas sonoras e efeitos procedurais)
- **Lucide React** (ícones)
- **LocalStorage** (salvamento automático local com migração compatível de saves anteriores)

---

## Como Executar Localmente

```bash
npm install
npm run dev
```

Para gerar a build de produção:

```bash
npm run build
```

Para validar sintaxe e tipagem:

```bash
npm run lint
```
