import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import db, { getDbStats } from './server/db.ts';
import {
  getEstados,
  getMalhaUf,
  getMunicipiosByUf,
  getPiramideCenso2022,
  getResumoMunicipiosUf,
  getSerieHistoricaEProjecoes,
} from './server/ibge.ts';
import {
  ensureLocalUnitsSeeded,
  getUbsCountsByUf,
  getUnidadesMunicipio,
  loadCnesFullState,
} from './server/cnes.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function createApp() {
  const app = express();
  app.use(express.json());

  // Garante carga inicial de data/unidades.json para o SQLite na inicialização
  await ensureLocalUnitsSeeded().catch((err) => {
    console.warn('Aviso ao pré-carregar data/unidades.json:', err?.message || err);
  });

  app.get('/api/estados', async (_req, res) => {
    try {
      const data = await getEstados();
      res.json(data);
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Erro ao buscar estados do IBGE.' });
    }
  });

  app.get('/api/municipios', async (req, res) => {
    const uf = Number(req.query.uf || 33);
    if (!Number.isInteger(uf) || uf < 11 || uf > 53) {
      res.status(400).json({ error: 'Código de UF inválido.' });
      return;
    }
    try {
      const data = await getMunicipiosByUf(uf);
      res.json(data);
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Erro ao buscar municípios do IBGE.' });
    }
  });

  app.get('/api/municipio/:codigoIbge', async (req, res) => {
    const { codigoIbge } = req.params;
    if (!/^\d{7}$/.test(codigoIbge)) {
      res.status(400).json({ error: 'Código IBGE municipal deve ter 7 dígitos.' });
      return;
    }
    try {
      const [piramide, serie, rede] = await Promise.all([
        getPiramideCenso2022(codigoIbge),
        getSerieHistoricaEProjecoes(codigoIbge),
        getUnidadesMunicipio(codigoIbge),
      ]);

      const idososPorUbs =
        rede.ubsCount > 0 ? Number((piramide.municipio.pop60Mais / rede.ubsCount).toFixed(1)) : null;

      // Atualiza o indicador calculado no banco SQLite
      db.prepare('UPDATE municipios SET ubs_ativas = ?, idosos_por_ubs = ? WHERE codigo_ibge = ?').run(
        rede.ubsCount,
        idososPorUbs,
        codigoIbge
      );

      res.json({
        codigo_ibge: codigoIbge,
        censo2022: {
          municipio: piramide.municipio,
          uf: piramide.uf,
          brasil: piramide.brasil,
        },
        serieHistorica: {
          anosDisponiveis: serie.anosDisponiveis,
          municipioPorAno: serie.municipioPorAno,
          ufPorAno: serie.ufPorAno,
          brasilPorAno: serie.brasilPorAno,
        },
        redeCuidado: {
          ubsAtivas: rede.ubsCount,
          unidadesComplementares: rede.complementaresCount,
          idososPorUbs,
          unidades: rede.unidades,
          fonte: rede.fonte,
          coletado_em: rede.coletado_em,
        },
        offline: piramide.offline || serie.offline || rede.offline,
        coletado_em: piramide.coletado_em,
      });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Erro ao consolidar dados do município.' });
    }
  });

  app.get('/api/ranking/:uf', async (req, res) => {
    const uf = Number(req.params.uf || 33);
    if (!Number.isInteger(uf) || uf < 11 || uf > 53) {
      res.status(400).json({ error: 'Código de UF inválido.' });
      return;
    }
    try {
      const [resumoUf, ubsCounts] = await Promise.all([
        getResumoMunicipiosUf(uf),
        getUbsCountsByUf(uf),
      ]);

      const ranking = resumoUf.municipios.map((m) => {
        const ubs = ubsCounts.countsByCod6[m.codigo_6];
        const hasUbsData = ubsCounts.disponivelParaUf || ubs !== undefined;
        const ubsCount = ubs ?? 0;
        const idososPorUbs =
          hasUbsData && ubsCount > 0 ? Number((m.pop_60_mais / ubsCount).toFixed(1)) : null;

        let nivelPressao: 'sem_dado' | 'sem_ubs' | 'moderada' | 'elevada' | 'alta' = 'sem_dado';
        if (hasUbsData) {
          if (ubsCount === 0) nivelPressao = 'sem_ubs';
          else if ((idososPorUbs ?? 0) >= 3500) nivelPressao = 'alta';
          else if ((idososPorUbs ?? 0) >= 2000) nivelPressao = 'elevada';
          else nivelPressao = 'moderada';
        }

        return {
          ...m,
          ubs_ativas: hasUbsData ? ubsCount : null,
          idosos_por_ubs: idososPorUbs,
          nivel_pressao: nivelPressao,
        };
      });

      // Ordena por maior pressão (sem UBS ou maior razão idosos/UBS primeiro)
      ranking.sort((a, b) => {
        if (a.nivel_pressao === 'sem_ubs' && b.nivel_pressao !== 'sem_ubs') return -1;
        if (b.nivel_pressao === 'sem_ubs' && a.nivel_pressao !== 'sem_ubs') return 1;
        return (b.idosos_por_ubs ?? -1) - (a.idosos_por_ubs ?? -1) || b.pct_60_mais - a.pct_60_mais;
      });

      res.json({
        uf,
        disponivelCnesEstadual: ubsCounts.disponivelParaUf,
        fonteIbge: 'IBGE Censo Demográfico 2022 (SIDRA 9514)',
        fonteCnes: ubsCounts.fonte,
        offline: resumoUf.offline || ubsCounts.offline,
        coletado_em: resumoUf.coletado_em,
        municipios: ranking,
      });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Erro ao montar ranking estadual.' });
    }
  });

  app.post('/api/ranking/:uf/carregar-cnes', async (req, res) => {
    const uf = Number(req.params.uf);
    if (!Number.isInteger(uf) || uf < 11 || uf > 53) {
      res.status(400).json({ error: 'Código de UF inválido.' });
      return;
    }
    try {
      const result = await loadCnesFullState(uf);
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Erro ao carregar estabelecimentos CNES para a UF.' });
    }
  });

  app.get('/api/malha/:uf', async (req, res) => {
    const uf = Number(req.params.uf || 33);
    if (!Number.isInteger(uf) || uf < 11 || uf > 53) {
      res.status(400).json({ error: 'Código de UF inválido.' });
      return;
    }
    try {
      const data = await getMalhaUf(uf);
      res.json(data);
    } catch (err: any) {
      res.status(502).json({ error: err?.message || 'Erro ao buscar malha geográfica do IBGE.' });
    }
  });

  app.get('/api/direitos', (_req, res) => {
    const filePath = path.resolve(process.cwd(), 'content', 'direitos.json');
    try {
      const content = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      res.json(content);
    } catch {
      res.status(500).json({ error: 'Não foi possível carregar o guia de direitos.' });
    }
  });

  app.get('/api/sobre-dados', (_req, res) => {
    const stats = getDbStats();
    res.json({
      sistema: 'Ciranda Grisalha',
      banco: {
        engine: 'SQLite (node:sqlite)',
        tabelas: [
          { nome: 'ufs', registros: stats.ufs, pk: 'codigo_uf', fk: '—' },
          { nome: 'municipios', registros: stats.municipios, pk: 'codigo_ibge', fk: 'codigo_uf -> ufs' },
          { nome: 'piramides_demograficas', registros: stats.piramides, pk: 'id', fk: 'codigo_ibge -> municipios' },
          { nome: 'unidades_saude', registros: stats.unidades, pk: 'codigo_cnes', fk: 'codigo_ibge -> municipios, codigo_uf -> ufs' },
        ],
      },
      fontes: [
        {
          nome: 'IBGE Localidades v1',
          nivel: 'Nível A (API REST aberta sem cadastro)',
          url: 'https://servicodados.ibge.gov.br/api/v1/localidades/estados',
          uso: 'Lista oficial dos 27 estados e 5.570 municípios com código IBGE de 7 dígitos.',
        },
        {
          nome: 'IBGE Agregados / SIDRA — Tabela 9514 (Censo Demográfico 2022)',
          nivel: 'Nível A (API REST aberta sem cadastro)',
          url: 'https://servicodados.ibge.gov.br/api/v3/agregados/9514/periodos/2022/variaveis/93',
          uso: 'População residente por sexo (c2: 4 Homens, 5 Mulheres) e faixas etárias quinquenais (c287) para Município (N6), UF (N3) e Brasil (N1).',
        },
        {
          nome: 'IBGE Agregados / SIDRA — Tabela 200 (Censos 2000 e 2010)',
          nivel: 'Nível A (API REST aberta sem cadastro)',
          url: 'https://servicodados.ibge.gov.br/api/v3/agregados/200/periodos/2000|2010/variaveis/93',
          uso: 'Série histórica censitária municipal, estadual e nacional (2000 e 2010) para animação da pirâmide etária.',
        },
        {
          nome: 'IBGE Agregados / SIDRA — Tabela 7358 (Projeções da População)',
          nivel: 'Nível A (API REST aberta sem cadastro)',
          url: 'https://servicodados.ibge.gov.br/api/v3/agregados/7358/periodos/2018/variaveis/606',
          uso: 'Projeções populacionais por sexo e faixa etária (2030 a 2060) para Brasil (N1) e Unidades da Federação (N3).',
        },
        {
          nome: 'IBGE Malhas Territoriais v3',
          nivel: 'Nível A (API REST aberta sem cadastro)',
          url: 'https://servicodados.ibge.gov.br/api/v3/malhas/estados/{UF}?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=municipio',
          uso: 'Geometria GeoJSON municipal para mapa coroplético no Leaflet.',
        },
        {
          nome: 'CNES / OpenDataSUS + data/unidades.json',
          nivel: 'Nível C / A (dados abertos CNES)',
          url: 'https://apidadosabertos.saude.gov.br/cnes/estabelecimentos',
          uso: 'Estabelecimentos ativos de Atenção Básica (tipos 1 Posto de Saúde e 2 Centro de Saúde/UBS) e rede complementar (70 CAPS e 77 Atenção Domiciliar).',
        },
      ],
    });
  });

  if (IS_PROD) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ciranda Grisalha rodando em http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Erro fatal ao iniciar servidor:', err);
  process.exit(1);
});
