# Ciranda Grisalha

Painel web sobre envelhecimento populacional e pressão na Atenção Básica (SUS), com pirâmide etária interativa (2000–2060), mapa municipal e guia de direitos da pessoa idosa.

## Fontes de dados

| Fonte | Nível | Onde é usada |
| :--- | :---: | :--- |
| **IBGE Localidades v1** | A | Lista de UFs e municípios (`servicodados.ibge.gov.br/api/v1/localidades`) |
| **IBGE SIDRA 9514 (Censo 2022)** | A | População por sexo e faixa etária de Município, UF e Brasil |
| **IBGE SIDRA 200 (Censos 2000 e 2010)** | A | Série histórica municipal para animação da pirâmide |
| **IBGE SIDRA 7358 (Projeções)** | A | Projeções 2030–2060 para UF e Brasil |
| **IBGE Malhas v3** | A | GeoJSON dos municípios para o mapa Leaflet |
| **CNES / OpenDataSUS** | C / A | UBS e Postos (tipos `1` e `2`), CAPS (`70`) e Atenção Domiciliar (`77`). `data/unidades.json` já traz 2.702 unidades do RJ |
| **Guia de Direitos (`content/direitos.json`)** | — | Estatuto da Pessoa Idosa (Lei nº 10.741/2003 e Lei nº 14.423/2022), Disque 100, SAMU 192, CRAS/CREAS, BPC/LOAS e Carteira da Pessoa Idosa |

> **Plano B (offline):** se alguma API cair, o servidor usa `data/unidades.json` e `data/amostra_ibge.json` e mostra o aviso `"Dados de <data> (modo offline)"`.

## Esquema do banco (`data/ciranda.db` — SQLite `node:sqlite`)

- **`ufs`**: `codigo_uf` (PK), `sigla`, `nome`, `regiao`, `atualizado_em`
- **`municipios`**: `codigo_ibge` (PK), `codigo_6`, `codigo_uf` (FK → `ufs`), `nome`, `pop_total_2022`, `pop_0_14_2022`, `pop_60_mais_2022`, `pop_80_mais_2022`, `indice_envelhecimento`, `ubs_ativas`, `idosos_por_ubs`, `atualizado_em`
- **`piramides_demograficas`**: `id` (PK), `nivel`, `codigo_localidade`, `codigo_ibge` (FK → `municipios`), `fonte`, `ano`, `faixa_ordem`, `faixa_etaria`, `homens`, `mulheres`, `coletado_em`
- **`unidades_saude`**: `codigo_cnes` (PK), `codigo_ibge` (FK → `municipios`), `codigo_municipio_6`, `codigo_uf` (FK → `ufs`), `nome_fantasia`, `codigo_tipo_unidade`, `tipo_descricao`, `atende_sus`, `esfera`, `endereco`, `bairro`, `cep`, `telefone`, `turno`, `latitude`, `longitude`, `data_atualizacao`, `fonte`
- **`cache_consultas`**: `chave` (PK), `payload`, `fonte`, `coletado_em`

## Como rodar

Requer **Node.js 22.5+** (por causa do `node:sqlite`).

```bash
npm install
npm run dev
```

Acesse `http://localhost:3000`.

Comandos úteis:
- `npm run lint` — checa os tipos TypeScript
- `npm run build && NODE_ENV=production npm start` — build e execução em produção
- `node scripts/prepare_data.mjs` — atualiza `data/unidades.json` e `data/amostra_ibge.json`

## Limitações

- **Projeções por idade:** o IBGE (tabela 7358) publica projeções apenas para Brasil e UFs, não para municípios.
- **Cobertura offline:** `data/unidades.json` e `data/amostra_ibge.json` cobrem apenas o RJ (UF 33). Outros estados precisam de internet e, no ranking, do botão *"Carregar UBS de todo o estado (CNES)"*.
- **Unidades sem GPS:** estabelecimentos do CNES sem latitude/longitude não vão para o mapa, mas continuam na lista.
- **Indicador "Idosos por UBS":** mede pressão quantitativa (`pop_60_mais / UBS tipos 1 e 2`), não qualidade do atendimento.
- **Privacidade (LGPD):** nenhum dado pessoal é coletado; sem login, cookies ou analytics.
- **Hospedagem stateless:** em ambientes como Cloud Run, o SQLite reinicia com o container se não houver disco persistente.

## Prompts ideais para criar o site

### 1. Prompt inicial
```text
Crie um app com pirâmide etária interativa de um município usando dados do Censo e projeções do IBGE, comparando com o estado e o país, e um indicador de idosos por unidade básica de saúde usando data/unidades.json. Inclua um guia de direitos do idoso e o Disque 100.
```

### 2. Prompt do MVP
```text
SISTEMA: Ciranda Grisalha. Envelhecimento populacional e rede de cuidado por município.
PÚBLICO: gestores, cuidadores, conselhos do idoso, estudantes.
STACK: React + servidor Node do ambiente; Leaflet; gráfico de pirâmide etária.
DADOS (testar antes; registrar tabelas e variáveis no README):
- População por faixa etária e sexo por município: API Agregados/SIDRA do IBGE (Censo 2022). Comparação com UF e Brasil.
- Projeções da população: API de projeções do IBGE, quando disponível por UF.
- Unidades básicas de saúde: data/unidades.json preparado pela dupla a partir do cadastro de estabelecimentos (CNES) em dados abertos.
TELAS DO MVP:
1) Ficha do município: % de pessoas com 60+ e 80+, índice de envelhecimento (60+ / 0 a 14 anos x 100).
2) Pirâmide etária interativa, comparando município, UF e Brasil, com tabela alternativa.
3) Pressão na rede: idosos por unidade básica de saúde e ranking dos municípios do estado; mapa.
4) Guia de direitos e serviços da pessoa idosa: texto curto com benefícios, transporte e canais de denúncia de violência (Disque 100), de fonte oficial e com data de revisão.
REGRAS: linguagem não etária (idosos como sujeitos de direitos); explicar que idosos por unidade é um indicador de pressão e não de qualidade.
CRITÉRIOS DE ACEITE: pirâmide confere com a tabela do IBGE em um município de teste; teclado completo.
FORA DO ESCOPO: dados individuais, cadastro de idosos.
```

### 3. Prompt técnico completo (estrutura, SQLite e APIs reais)
```text
Crie um app web em português (pt-BR), mobile first e acessível, chamado Ciranda Grisalha, usando React + TypeScript + Vite + Tailwind + Leaflet no front-end e Express + SQLite (node:sqlite) no back-end (porta 3000).

Fontes reais (não inventar endpoints):
- IBGE Localidades v1 (estados e municípios com 7 dígitos).
- IBGE SIDRA 9514 (Censo 2022, variável 93) para município (N6), UF (N3) e Brasil (N1).
- IBGE Malhas v3 (GeoJSON municipal da UF).
- CNES OpenDataSUS (apidadosabertos.saude.gov.br/cnes/estabelecimentos) para tipos 1, 2, 70 e 77, com seed inicial em data/unidades.json.

Banco SQLite (data/ciranda.db) com PK e FK:
- ufs, municipios, piramides_demograficas, unidades_saude e cache_consultas.

Telas:
1) Ficha do município: % 60+, % 80+, índice de envelhecimento (60+/0–14 x 100), idosos por UBS (tipos 1 e 2) e comparativo com UF e Brasil.
2) Pirâmide etária interativa com navegação por teclado e tabela alternativa.
3) Rede e Mapa (Leaflet): mapa coroplético estadual + unidades do município (mostrar as sem coordenadas na lista) + ranking estadual + aviso de que "Idosos por UBS" mede pressão, não qualidade.
4) Guia de direitos (lido de content/direitos.json) em linguagem não etarista ("pessoa idosa"), destacando Disque 100 e SAMU 192.
5) Sobre os dados: contagem das tabelas do SQLite, fontes e limitações.

Regras:
- Plano B offline usando data/unidades.json e data/amostra_ibge.json com aviso visível na tela.
- Sem login, cookies ou coleta de dados pessoais (LGPD).
- Rodapé fixo: "Informativo. Não substitui atendimento de saúde. Emergência: SAMU 192 · Violação de direitos: Disque 100."
```

### 4. Prompt do script offline (`scripts/prepare_data.mjs`)
```text
Crie `scripts/prepare_data.mjs` para baixar dados reais das APIs do CNES (UF 33, tipos 1, 2, 70 e 77, status=1) para `data/unidades.json` e snapshots do IBGE (Localidades, SIDRA 9514, SIDRA 7358 e Malha GeoJSON do RJ) para `data/amostra_ibge.json`, sem dados fictícios.
```

### 5. Prompt de evolução (animação 2000–2060 e carga CNES por UF)
```text
Evolua o Ciranda Grisalha para:
1) Buscar também os Censos 2000 e 2010 (SIDRA 200) e projeções 2030–2060 (SIDRA 7358) no back-end e animar a pirâmide etária de 2000 a 2060, avisando que projeções futuras são apenas para UF e Brasil.
2) Criar a rota POST /api/ranking/:uf/carregar-cnes e um botão na aba Rede e Mapa para carregar as UBS de qualquer UF sob demanda no SQLite.
```

### 6. Refinamento visual e usabilidade
```text
Melhore o visual com paleta moderna, boa tipografia, espaçamento consistente e responsividade para celular e desktop. Organize os campos secundários em seções recolhíveis ou abas para não poluir a tela.
```

### 7. Regras de negócio e interatividade avançada
```text
Adicione filtros combinados, ordenação, validação de campos obrigatórios, atalhos práticos e pré-visualização em tempo real conforme o usuário altera as opções.
```

### 8. Polimento e casos de borda
```text
Revise toda a aplicação para tratar erros de forma amigável, evitar perda de dados em recarregamentos, melhorar a acessibilidade de botões/inputs e manter o código modular e fácil de editar.
```

### 9. Conserto de erros basicos
```text
Revise os logs e o fluxo completo entre front-end e back-end para corrigir falhas comuns:
1) No Leaflet (`NetworkMapSection.tsx`), trate municípios sem geometria na malha ou sem unidades georreferenciadas sem quebrar o `fitBounds`.
2) No parser do IBGE (`server/ibge.ts`), trate valores especiais do SIDRA (`"-"`, `"..."`, `"X"`) como 0 ou dado ausente, evitando `NaN` nos percentuais e no índice de envelhecimento.
3) No CNES (`server/cnes.ts`), evite duplicidade de `codigo_cnes` com `ON CONFLICT` e trate respostas vazias ou HTTP 502/504 ativando o Plano B automaticamente.
```

### 10. Alterações no banco de dados
```text
Atualize o esquema do SQLite em `server/db.ts` (`data/ciranda.db`) mantendo integridade referencial e compatibilidade com dados existentes:
1) Adicione uma tabela `metas_atencao_basica` (relacionada à `ufs` via `codigo_uf`) ou novas colunas de série histórica em `municipios` sem apagar o cache atual.
2) Crie índices para consultas de filtro/ordenação e atualize a rota `/api/sobre-dados` para refletir as novas tabelas e contagens.
3) Se precisar publicar com disco efêmero (como Cloud Run), extraia a camada de acesso de `server/db.ts` para suportar PostgreSQL mantendo as mesmas consultas do servidor.
```

### 11. Conexões e ajustes de APIs
```text
Ajuste as integrações externas em `server/ibge.ts` e `server/cnes.ts`:
1) Centralize todas as chamadas externas no servidor Express (nunca direto do navegador) com timeout configurável, retry com backoff em falhas transitórias e controle de concorrência na paginação do CNES.
2) Respeite os códigos de 6 e 7 dígitos do IBGE ao cruzar municípios com o CNES e valide os parâmetros de UF e município antes de consultar as APIs.
3) Registre sempre `fonte` e `coletado_em` na tabela `cache_consultas` e devolva `offline: true` sempre que o fallback de `data/` for acionado.
```


