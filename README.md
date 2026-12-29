# Cidadela dos Heróis

**Cidadela dos Heróis** é um simulador isométrico em pixel art de um **parque temático medieval de RPG**, inspirado em clássicos como *RollerCoaster Tycoon 2* e RPGs de mesa (d20). Você projeta, expande e administra uma cidadela viva onde aventureiros, aprendizes, bandos e lendas vivas exploram masmorras, caçam, pescam, treinam atributos, duelam, enfrentam ameaças e retornam dos mortos nos templos.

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

### 4. Ressurreição com Dívida
- O custo de ressurreição **não sai do caixa do jogador**, e sim do **ouro do aventureiro caído** e, se necessário, dos membros do seu **bando**.
- Caso falte ouro, o herói pode ser revivido **com dívida (`debtGold`)**, quitada automaticamente ao parque conforme ele volta a ganhar ouro em missões, masmorras, contratos ou madeira.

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

### 9. Áudio e Trilha Sonora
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
