import fs from 'node:fs';
import path from 'node:path';
import db, { getCache, setCache } from './db.ts';

const AMOSTRA_PATH = path.resolve(process.cwd(), 'data', 'amostra_ibge.json');

export interface UfRecord {
  codigo_uf: number;
  sigla: string;
  nome: string;
  regiao: string;
}

export interface MunicipioBase {
  codigo_ibge: string;
  codigo_6: string;
  codigo_uf: number;
  nome: string;
}

export interface PiramideFaixa {
  ordem: number;
  faixa: string;
  homens: number;
  mulheres: number;
  total: number;
  pctHomens: number;
  pctMulheres: number;
}

export interface ResumoDemografico {
  codigo: string;
  nome: string;
  nivel: 'N6' | 'N3' | 'N1';
  ano: number;
  fonte: string;
  popTotal: number;
  pop0a14: number;
  pop60Mais: number;
  pop80Mais: number;
  pct0a14: number;
  pct60Mais: number;
  pct80Mais: number;
  indiceEnvelhecimento: number;
  faixas: PiramideFaixa[];
  detalhe80Mais?: {
    faixa: string;
    homens: number;
    mulheres: number;
    total: number;
  }[];
}

export interface MunicipioRankingItem {
  codigo_ibge: string;
  codigo_6: string;
  nome: string;
  pop_total: number;
  pop_0_14: number;
  pop_60_mais: number;
  pop_80_mais: number;
  pct_60_mais: number;
  pct_80_mais: number;
  indice_envelhecimento: number;
}

const UNIFIED_BRACKETS = [
  '0 a 4 anos',
  '5 a 9 anos',
  '10 a 14 anos',
  '15 a 19 anos',
  '20 a 24 anos',
  '25 a 29 anos',
  '30 a 34 anos',
  '35 a 39 anos',
  '40 a 44 anos',
  '45 a 49 anos',
  '50 a 54 anos',
  '55 a 59 anos',
  '60 a 64 anos',
  '65 a 69 anos',
  '70 a 74 anos',
  '75 a 79 anos',
  '80 anos ou mais',
] as const;

const BRACKETS_9514_IDS = [
  { id: '93070', unifiedIndex: 0, label: '0 a 4 anos' },
  { id: '93084', unifiedIndex: 1, label: '5 a 9 anos' },
  { id: '93085', unifiedIndex: 2, label: '10 a 14 anos' },
  { id: '93086', unifiedIndex: 3, label: '15 a 19 anos' },
  { id: '93087', unifiedIndex: 4, label: '20 a 24 anos' },
  { id: '93088', unifiedIndex: 5, label: '25 a 29 anos' },
  { id: '93089', unifiedIndex: 6, label: '30 a 34 anos' },
  { id: '93090', unifiedIndex: 7, label: '35 a 39 anos' },
  { id: '93091', unifiedIndex: 8, label: '40 a 44 anos' },
  { id: '93092', unifiedIndex: 9, label: '45 a 49 anos' },
  { id: '93093', unifiedIndex: 10, label: '50 a 54 anos' },
  { id: '93094', unifiedIndex: 11, label: '55 a 59 anos' },
  { id: '93095', unifiedIndex: 12, label: '60 a 64 anos' },
  { id: '93096', unifiedIndex: 13, label: '65 a 69 anos' },
  { id: '93097', unifiedIndex: 14, label: '70 a 74 anos' },
  { id: '93098', unifiedIndex: 15, label: '75 a 79 anos' },
  { id: '49108', unifiedIndex: 16, label: '80 a 84 anos' },
  { id: '49109', unifiedIndex: 16, label: '85 a 89 anos' },
  { id: '60040', unifiedIndex: 16, label: '90 a 94 anos' },
  { id: '60041', unifiedIndex: 16, label: '95 a 99 anos' },
  { id: '6653', unifiedIndex: 16, label: '100 anos ou mais' },
];

const BRACKETS_200_IDS = [
  { id: '1140', unifiedIndex: 0 },
  { id: '1141', unifiedIndex: 1 },
  { id: '1142', unifiedIndex: 2 },
  { id: '1143', unifiedIndex: 3 },
  { id: '1144', unifiedIndex: 4 },
  { id: '1145', unifiedIndex: 5 },
  { id: '1146', unifiedIndex: 6 },
  { id: '1147', unifiedIndex: 7 },
  { id: '1148', unifiedIndex: 8 },
  { id: '1149', unifiedIndex: 9 },
  { id: '1150', unifiedIndex: 10 },
  { id: '1151', unifiedIndex: 11 },
  { id: '1152', unifiedIndex: 12 },
  { id: '1153', unifiedIndex: 13 },
  { id: '1154', unifiedIndex: 14 },
  { id: '1155', unifiedIndex: 15 },
  { id: '2503', unifiedIndex: 16 },
];

const BRACKETS_7358_IDS = [
  { id: '93070', unifiedIndex: 0 },
  { id: '93084', unifiedIndex: 1 },
  { id: '93085', unifiedIndex: 2 },
  { id: '93086', unifiedIndex: 3 },
  { id: '93087', unifiedIndex: 4 },
  { id: '93088', unifiedIndex: 5 },
  { id: '93089', unifiedIndex: 6 },
  { id: '93090', unifiedIndex: 7 },
  { id: '93091', unifiedIndex: 8 },
  { id: '93092', unifiedIndex: 9 },
  { id: '93093', unifiedIndex: 10 },
  { id: '93094', unifiedIndex: 11 },
  { id: '93095', unifiedIndex: 12 },
  { id: '93096', unifiedIndex: 13 },
  { id: '93097', unifiedIndex: 14 },
  { id: '93098', unifiedIndex: 15 },
  { id: '113623', unifiedIndex: 16 },
];

const PROJECTION_YEAR_MAP: Record<number, string> = {
  2000: '116338',
  2010: '4336',
  2022: '49038',
  2030: '49046',
  2040: '49056',
  2050: '49066',
  2060: '49076',
};

let amostraCache: Record<string, any> | null = null;
function loadAmostra(): Record<string, any> | null {
  if (amostraCache) return amostraCache;
  if (!fs.existsSync(AMOSTRA_PATH)) return null;
  try {
    amostraCache = JSON.parse(fs.readFileSync(AMOSTRA_PATH, 'utf-8'));
    return amostraCache;
  } catch {
    return null;
  }
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 12000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ao consultar ${url}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

function parseSidraNumber(val: string | number | null | undefined): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (!val || val === '-' || val === '...' || val === 'X') return 0;
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

function buildResumo(
  codigo: string,
  nome: string,
  nivel: 'N6' | 'N3' | 'N1',
  ano: number,
  fonte: string,
  rawHomens: number[],
  rawMulheres: number[],
  detalhe80?: { faixa: string; homens: number; mulheres: number; total: number }[]
): ResumoDemografico {
  let popTotal = 0;
  let pop0a14 = 0;
  let pop60Mais = 0;
  let pop80Mais = 0;

  for (let i = 0; i < UNIFIED_BRACKETS.length; i++) {
    const t = (rawHomens[i] || 0) + (rawMulheres[i] || 0);
    popTotal += t;
    if (i <= 2) pop0a14 += t;
    if (i >= 12) pop60Mais += t;
    if (i === 16) pop80Mais += t;
  }

  const faixas: PiramideFaixa[] = UNIFIED_BRACKETS.map((faixa, i) => {
    const h = rawHomens[i] || 0;
    const m = rawMulheres[i] || 0;
    return {
      ordem: i,
      faixa,
      homens: h,
      mulheres: m,
      total: h + m,
      pctHomens: popTotal > 0 ? Number(((h / popTotal) * 100).toFixed(2)) : 0,
      pctMulheres: popTotal > 0 ? Number(((m / popTotal) * 100).toFixed(2)) : 0,
    };
  });

  return {
    codigo,
    nome,
    nivel,
    ano,
    fonte,
    popTotal,
    pop0a14,
    pop60Mais,
    pop80Mais,
    pct0a14: popTotal > 0 ? Number(((pop0a14 / popTotal) * 100).toFixed(2)) : 0,
    pct60Mais: popTotal > 0 ? Number(((pop60Mais / popTotal) * 100).toFixed(2)) : 0,
    pct80Mais: popTotal > 0 ? Number(((pop80Mais / popTotal) * 100).toFixed(2)) : 0,
    // Regra oficial: Índice de envelhecimento = (População 60+ / População 0 a 14) x 100
    indiceEnvelhecimento: pop0a14 > 0 ? Number(((pop60Mais / pop0a14) * 100).toFixed(1)) : 0,
    faixas,
    detalhe80Mais: detalhe80,
  };
}

export async function getEstados(): Promise<{
  ufs: UfRecord[];
  offline: boolean;
  coletado_em: string;
}> {
  const existing = db.prepare('SELECT codigo_uf, sigla, nome, regiao, atualizado_em FROM ufs ORDER BY nome').all() as unknown as (UfRecord & {
    atualizado_em: string;
  })[];
  if (existing.length === 27) {
    return {
      ufs: existing.map(({ codigo_uf, sigla, nome, regiao }) => ({ codigo_uf, sigla, nome, regiao })),
      offline: false,
      coletado_em: existing[0].atualizado_em,
    };
  }

  try {
    const raw = await fetchJsonWithTimeout<any[]>('https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome');
    const now = new Date().toISOString();
    const stmt = db.prepare(
      `INSERT INTO ufs (codigo_uf, sigla, nome, regiao, atualizado_em)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(codigo_uf) DO UPDATE SET
         sigla = excluded.sigla,
         nome = excluded.nome,
         regiao = excluded.regiao,
         atualizado_em = excluded.atualizado_em`
    );
    const ufs: UfRecord[] = [];
    for (const item of raw) {
      const rec: UfRecord = {
        codigo_uf: Number(item.id),
        sigla: item.sigla,
        nome: item.nome,
        regiao: item.regiao?.nome || '',
      };
      stmt.run(rec.codigo_uf, rec.sigla, rec.nome, rec.regiao, now);
      ufs.push(rec);
    }
    return { ufs, offline: false, coletado_em: now };
  } catch {
    const amostra = loadAmostra();
    if (amostra?.ufs) {
      const ufs: UfRecord[] = amostra.ufs.map((item: any) => ({
        codigo_uf: Number(item.id),
        sigla: item.sigla,
        nome: item.nome,
        regiao: item.regiao?.nome || '',
      }));
      return { ufs, offline: true, coletado_em: amostra.meta?.coletado_em || '2026-11-29' };
    }
    throw new Error('Não foi possível carregar a lista de estados do IBGE.');
  }
}

export async function getMunicipiosByUf(codigoUf: number): Promise<{
  municipios: MunicipioBase[];
  offline: boolean;
  coletado_em: string;
}> {
  await getEstados();
  const cached = db
    .prepare('SELECT codigo_ibge, codigo_6, codigo_uf, nome, atualizado_em FROM municipios WHERE codigo_uf = ? ORDER BY nome')
    .all(codigoUf) as unknown as (MunicipioBase & { atualizado_em: string })[];
  if (cached.length > 0) {
    return {
      municipios: cached.map(({ codigo_ibge, codigo_6, codigo_uf, nome }) => ({
        codigo_ibge,
        codigo_6,
        codigo_uf,
        nome,
      })),
      offline: false,
      coletado_em: cached[0].atualizado_em,
    };
  }

  try {
    const raw = await fetchJsonWithTimeout<any[]>(
      `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${codigoUf}/municipios?orderBy=nome`
    );
    const now = new Date().toISOString();
    const stmt = db.prepare(
      `INSERT INTO municipios (codigo_ibge, codigo_6, codigo_uf, nome, atualizado_em)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(codigo_ibge) DO UPDATE SET
         nome = excluded.nome,
         codigo_6 = excluded.codigo_6`
    );
    const municipios: MunicipioBase[] = [];
    for (const m of raw) {
      const codigo_ibge = String(m.id);
      const codigo_6 = codigo_ibge.slice(0, 6);
      stmt.run(codigo_ibge, codigo_6, codigoUf, m.nome, now);
      municipios.push({ codigo_ibge, codigo_6, codigo_uf: codigoUf, nome: m.nome });
    }
    return { municipios, offline: false, coletado_em: now };
  } catch {
    const amostra = loadAmostra();
    if (codigoUf === 33 && amostra?.munisRJ) {
      const now = amostra.meta?.coletado_em || '2026-11-29';
      const municipios: MunicipioBase[] = amostra.munisRJ.map((m: any) => ({
        codigo_ibge: String(m.id),
        codigo_6: String(m.id).slice(0, 6),
        codigo_uf: 33,
        nome: m.nome,
      }));
      return { municipios, offline: true, coletado_em: now };
    }
    throw new Error(`Não foi possível carregar os municípios da UF ${codigoUf}.`);
  }
}

function savePiramideToDb(nivel: 'N6' | 'N3' | 'N1', codigoLocalidade: string, fonte: string, ano: number, faixas: PiramideFaixa[], now: string) {
  const codigoIbge = nivel === 'N6' ? codigoLocalidade : null;
  const stmt = db.prepare(
    `INSERT INTO piramides_demograficas (nivel, codigo_localidade, codigo_ibge, fonte, ano, faixa_ordem, faixa_etaria, homens, mulheres, coletado_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(nivel, codigo_localidade, fonte, ano, faixa_ordem) DO UPDATE SET
       homens = excluded.homens,
       mulheres = excluded.mulheres,
       coletado_em = excluded.coletado_em`
  );
  for (const f of faixas) {
    stmt.run(nivel, codigoLocalidade, codigoIbge, fonte, ano, f.ordem, f.faixa, f.homens, f.mulheres, now);
  }
}

function parseSidra9514Response(
  json: any[],
  locId: string,
  nivel: 'N6' | 'N3' | 'N1',
  fallbackName: string
): ResumoDemografico | null {
  const resultados = json?.[0]?.resultados;
  if (!Array.isArray(resultados)) return null;

  const rawHomens = new Array(17).fill(0);
  const rawMulheres = new Array(17).fill(0);
  const detail80Map = new Map<string, { faixa: string; homens: number; mulheres: number }>();
  let locName = fallbackName;

  const bracketMap = new Map(BRACKETS_9514_IDS.map((b) => [b.id, b]));

  for (const res of resultados) {
    const classif = res.classificacoes || [];
    const sexoObj = classif.find((c: any) => c.id === '2')?.categoria;
    const idadeObj = classif.find((c: any) => c.id === '287')?.categoria;
    if (!sexoObj || !idadeObj) continue;

    const sexoKey = Object.keys(sexoObj)[0];
    const idadeKey = Object.keys(idadeObj)[0];
    const bracket = bracketMap.get(idadeKey);
    if (!bracket) continue;

    const serieItem = (res.series || []).find((s: any) => String(s.localidade?.id) === String(locId));
    if (!serieItem) continue;
    if (serieItem.localidade?.nome) locName = serieItem.localidade.nome;

    const val = parseSidraNumber(serieItem.serie?.['2022']);
    if (sexoKey === '4') rawHomens[bracket.unifiedIndex] += val;
    if (sexoKey === '5') rawMulheres[bracket.unifiedIndex] += val;

    if (bracket.unifiedIndex === 16) {
      const existing = detail80Map.get(bracket.id) || { faixa: bracket.label, homens: 0, mulheres: 0 };
      if (sexoKey === '4') existing.homens += val;
      if (sexoKey === '5') existing.mulheres += val;
      detail80Map.set(bracket.id, existing);
    }
  }

  const detalhe80 = ['49108', '49109', '60040', '60041', '6653']
    .map((id) => detail80Map.get(id))
    .filter((x): x is { faixa: string; homens: number; mulheres: number } => Boolean(x))
    .map((d) => ({ ...d, total: d.homens + d.mulheres }));

  return buildResumo(
    locId,
    locName,
    nivel,
    2022,
    'IBGE Censo Demográfico 2022 (SIDRA 9514)',
    rawHomens,
    rawMulheres,
    detalhe80
  );
}

export async function getPiramideCenso2022(codigoIbge: string): Promise<{
  municipio: ResumoDemografico;
  uf: ResumoDemografico;
  brasil: ResumoDemografico;
  offline: boolean;
  coletado_em: string;
}> {
  const codigoUf = codigoIbge.slice(0, 2);
  const cacheKey = `piramide_2022_${codigoIbge}`;
  const cached = getCache<{ municipio: ResumoDemografico; uf: ResumoDemografico; brasil: ResumoDemografico }>(
    cacheKey,
    1000 * 60 * 60 * 24 * 30
  );
  if (cached) {
    return { ...cached.data, offline: false, coletado_em: cached.coletado_em };
  }

  await getMunicipiosByUf(Number(codigoUf));

  const ageIds = BRACKETS_9514_IDS.map((b) => b.id).join(',');
  const url = `https://servicodados.ibge.gov.br/api/v3/agregados/9514/periodos/2022/variaveis/93?localidades=N6[${codigoIbge}]|N3[${codigoUf}]|N1[1]&classificacao=2[4,5]|287[${ageIds}]|286[113635]`;

  try {
    const json = await fetchJsonWithTimeout<any[]>(url, 15000);
    const municipio = parseSidra9514Response(json, codigoIbge, 'N6', codigoIbge);
    const uf = parseSidra9514Response(json, codigoUf, 'N3', `UF ${codigoUf}`);
    const brasil = parseSidra9514Response(json, '1', 'N1', 'Brasil');

    if (!municipio || !uf || !brasil || municipio.popTotal === 0) {
      throw new Error('Resposta SIDRA 9514 incompleta para o município selecionado.');
    }

    const now = new Date().toISOString();
    // Persistir município + pirâmides nas tabelas relacionais SQLite
    db.prepare(
      `UPDATE municipios SET
         pop_total_2022 = ?,
         pop_0_14_2022 = ?,
         pop_60_mais_2022 = ?,
         pop_80_mais_2022 = ?,
         indice_envelhecimento = ?,
         atualizado_em = ?
       WHERE codigo_ibge = ?`
    ).run(
      municipio.popTotal,
      municipio.pop0a14,
      municipio.pop60Mais,
      municipio.pop80Mais,
      municipio.indiceEnvelhecimento,
      now,
      codigoIbge
    );
    savePiramideToDb('N6', codigoIbge, 'censo_2022', 2022, municipio.faixas, now);
    savePiramideToDb('N3', codigoUf, 'censo_2022', 2022, uf.faixas, now);
    savePiramideToDb('N1', '1', 'censo_2022', 2022, brasil.faixas, now);

    const payload = { municipio, uf, brasil };
    setCache(cacheKey, payload, 'IBGE SIDRA 9514');
    return { ...payload, offline: false, coletado_em: now };
  } catch (err) {
    const amostra = loadAmostra();
    if (amostra?.sidraBrasilUF) {
      const m = parseSidra9514Response(amostra.sidraBrasilUF, codigoIbge, 'N6', codigoIbge);
      const u = parseSidra9514Response(amostra.sidraBrasilUF, codigoUf, 'N3', 'Rio de Janeiro');
      const b = parseSidra9514Response(amostra.sidraBrasilUF, '1', 'N1', 'Brasil');
      if (m && u && b && m.popTotal > 0) {
        return {
          municipio: m,
          uf: u,
          brasil: b,
          offline: true,
          coletado_em: amostra.meta?.coletado_em || '2026-11-29',
        };
      }
    }
    throw err;
  }
}

export async function getSerieHistoricaEProjecoes(codigoIbge: string): Promise<{
  anosDisponiveis: number[];
  municipioPorAno: Record<number, ResumoDemografico | null>;
  ufPorAno: Record<number, ResumoDemografico>;
  brasilPorAno: Record<number, ResumoDemografico>;
  offline: boolean;
  coletado_em: string;
}> {
  const codigoUf = codigoIbge.slice(0, 2);
  const cacheKey = `serie_piramide_${codigoIbge}`;
  const cached = getCache<{
    anosDisponiveis: number[];
    municipioPorAno: Record<number, ResumoDemografico | null>;
    ufPorAno: Record<number, ResumoDemografico>;
    brasilPorAno: Record<number, ResumoDemografico>;
  }>(cacheKey, 1000 * 60 * 60 * 24 * 30);

  if (cached) {
    return { ...cached.data, offline: false, coletado_em: cached.coletado_em };
  }

  const anosDisponiveis = [2000, 2010, 2022, 2030, 2040, 2050, 2060];

  try {
    const censo2022 = await getPiramideCenso2022(codigoIbge);

    // 1. Buscar Censos 2000 e 2010 para o município (SIDRA 200)
    const ids200 = BRACKETS_200_IDS.map((b) => b.id).join(',');
    const url200 = `https://servicodados.ibge.gov.br/api/v3/agregados/200/periodos/2000|2010/variaveis/93?localidades=N6[${codigoIbge}]|N3[${codigoUf}]|N1[1]&classificacao=1[0]|2[4,5]|58[${ids200}]`;

    // 2. Buscar Projeções 2000-2060 para UF e Brasil (SIDRA 7358)
    const ids7358 = BRACKETS_7358_IDS.map((b) => b.id).join(',');
    const anosProjIds = Object.values(PROJECTION_YEAR_MAP).join(',');
    const url7358 = `https://servicodados.ibge.gov.br/api/v3/agregados/7358/periodos/2018/variaveis/606?localidades=N3[${codigoUf}]|N1[1]&classificacao=2[4,5]|287[${ids7358}]|1933[${anosProjIds}]`;

    const [json200, json7358] = await Promise.all([
      fetchJsonWithTimeout<any[]>(url200, 15000),
      fetchJsonWithTimeout<any[]>(url7358, 15000),
    ]);

    const municipioPorAno: Record<number, ResumoDemografico | null> = {
      2000: null,
      2010: null,
      2022: censo2022.municipio,
      2030: null,
      2040: null,
      2050: null,
      2060: null,
    };
    const ufPorAno: Record<number, ResumoDemografico> = {
      2022: censo2022.uf,
    };
    const brasilPorAno: Record<number, ResumoDemografico> = {
      2022: censo2022.brasil,
    };

    // Parse SIDRA 200 (2000 e 2010)
    const map200 = new Map(BRACKETS_200_IDS.map((b) => [b.id, b.unifiedIndex]));
    const res200 = json200?.[0]?.resultados || [];
    for (const ano of [2000, 2010]) {
      const mH = new Array(17).fill(0);
      const mM = new Array(17).fill(0);
      const uH = new Array(17).fill(0);
      const uM = new Array(17).fill(0);
      const bH = new Array(17).fill(0);
      const bM = new Array(17).fill(0);

      for (const r of res200) {
        const sexoKey = Object.keys(r.classificacoes?.find((c: any) => c.id === '2')?.categoria || {})[0];
        const idadeKey = Object.keys(r.classificacoes?.find((c: any) => c.id === '58')?.categoria || {})[0];
        const idx = map200.get(idadeKey);
        if (idx === undefined) continue;

        for (const s of r.series || []) {
          const val = parseSidraNumber(s.serie?.[String(ano)]);
          const id = String(s.localidade?.id);
          if (id === codigoIbge) {
            if (sexoKey === '4') mH[idx] += val;
            if (sexoKey === '5') mM[idx] += val;
          } else if (id === codigoUf) {
            if (sexoKey === '4') uH[idx] += val;
            if (sexoKey === '5') uM[idx] += val;
          } else if (id === '1') {
            if (sexoKey === '4') bH[idx] += val;
            if (sexoKey === '5') bM[idx] += val;
          }
        }
      }

      const munTotal = mH.reduce((a, b) => a + b, 0) + mM.reduce((a, b) => a + b, 0);
      if (munTotal > 0) {
        municipioPorAno[ano] = buildResumo(
          codigoIbge,
          censo2022.municipio.nome,
          'N6',
          ano,
          `IBGE Censo ${ano} (SIDRA 200)`,
          mH,
          mM
        );
      }
      ufPorAno[ano] = buildResumo(codigoUf, censo2022.uf.nome, 'N3', ano, `IBGE Censo ${ano} (SIDRA 200)`, uH, uM);
      brasilPorAno[ano] = buildResumo('1', 'Brasil', 'N1', ano, `IBGE Censo ${ano} (SIDRA 200)`, bH, bM);
    }

    // Parse SIDRA 7358 (Projeções 2030-2060 para UF e Brasil)
    const map7358 = new Map(BRACKETS_7358_IDS.map((b) => [b.id, b.unifiedIndex]));
    const res7358 = json7358?.[0]?.resultados || [];
    for (const ano of [2030, 2040, 2050, 2060]) {
      const anoCatId = PROJECTION_YEAR_MAP[ano];
      const uH = new Array(17).fill(0);
      const uM = new Array(17).fill(0);
      const bH = new Array(17).fill(0);
      const bM = new Array(17).fill(0);

      for (const r of res7358) {
        const yearKey = Object.keys(r.classificacoes?.find((c: any) => c.id === '1933')?.categoria || {})[0];
        if (yearKey !== anoCatId) continue;
        const sexoKey = Object.keys(r.classificacoes?.find((c: any) => c.id === '2')?.categoria || {})[0];
        const idadeKey = Object.keys(r.classificacoes?.find((c: any) => c.id === '287')?.categoria || {})[0];
        const idx = map7358.get(idadeKey);
        if (idx === undefined) continue;

        for (const s of r.series || []) {
          const val = parseSidraNumber(s.serie?.['2018']);
          const id = String(s.localidade?.id);
          if (id === codigoUf) {
            if (sexoKey === '4') uH[idx] += val;
            if (sexoKey === '5') uM[idx] += val;
          } else if (id === '1') {
            if (sexoKey === '4') bH[idx] += val;
            if (sexoKey === '5') bM[idx] += val;
          }
        }
      }

      ufPorAno[ano] = buildResumo(
        codigoUf,
        censo2022.uf.nome,
        'N3',
        ano,
        `IBGE Projeção da População ${ano} (SIDRA 7358)`,
        uH,
        uM
      );
      brasilPorAno[ano] = buildResumo(
        '1',
        'Brasil',
        'N1',
        ano,
        `IBGE Projeção da População ${ano} (SIDRA 7358)`,
        bH,
        bM
      );
    }

    const now = new Date().toISOString();
    const payload = { anosDisponiveis, municipioPorAno, ufPorAno, brasilPorAno };
    setCache(cacheKey, payload, 'IBGE SIDRA 200 + 9514 + 7358');
    return { ...payload, offline: false, coletado_em: now };
  } catch {
    const censo2022 = await getPiramideCenso2022(codigoIbge);
    const amostra = loadAmostra();
    const ufPorAno: Record<number, ResumoDemografico> = { 2022: censo2022.uf };
    const brasilPorAno: Record<number, ResumoDemografico> = { 2022: censo2022.brasil };
    const municipioPorAno: Record<number, ResumoDemografico | null> = { 2022: censo2022.municipio };

    if (amostra?.sidraProjecoes) {
      const map7358 = new Map(BRACKETS_7358_IDS.map((b) => [b.id, b.unifiedIndex]));
      const res7358 = amostra.sidraProjecoes?.[0]?.resultados || [];
      for (const ano of [2000, 2010, 2030, 2040, 2050, 2060]) {
        const anoCatId = PROJECTION_YEAR_MAP[ano];
        const uH = new Array(17).fill(0);
        const uM = new Array(17).fill(0);
        const bH = new Array(17).fill(0);
        const bM = new Array(17).fill(0);
        for (const r of res7358) {
          const yearKey = Object.keys(r.classificacoes?.find((c: any) => c.id === '1933')?.categoria || {})[0];
          if (yearKey !== anoCatId) continue;
          const sexoKey = Object.keys(r.classificacoes?.find((c: any) => c.id === '2')?.categoria || {})[0];
          const idadeKey = Object.keys(r.classificacoes?.find((c: any) => c.id === '287')?.categoria || {})[0];
          const idx = map7358.get(idadeKey);
          if (idx === undefined) continue;
          for (const s of r.series || []) {
            const val = parseSidraNumber(s.serie?.['2018']);
            const id = String(s.localidade?.id);
            if (id === codigoUf) {
              if (sexoKey === '4') uH[idx] += val;
              if (sexoKey === '5') uM[idx] += val;
            } else if (id === '1') {
              if (sexoKey === '4') bH[idx] += val;
              if (sexoKey === '5') bM[idx] += val;
            }
          }
        }
        ufPorAno[ano] = buildResumo(codigoUf, censo2022.uf.nome, 'N3', ano, `IBGE Projeção ${ano} (offline)`, uH, uM);
        brasilPorAno[ano] = buildResumo('1', 'Brasil', 'N1', ano, `IBGE Projeção ${ano} (offline)`, bH, bM);
      }
    }

    return {
      anosDisponiveis: Object.keys(brasilPorAno).map(Number).sort((a, b) => a - b),
      municipioPorAno,
      ufPorAno,
      brasilPorAno,
      offline: true,
      coletado_em: amostra?.meta?.coletado_em || censo2022.coletado_em,
    };
  }
}

export async function getResumoMunicipiosUf(codigoUf: number): Promise<{
  municipios: MunicipioRankingItem[];
  offline: boolean;
  coletado_em: string;
}> {
  const cacheKey = `resumo_munis_uf_${codigoUf}`;
  const cached = getCache<MunicipioRankingItem[]>(cacheKey, 1000 * 60 * 60 * 24 * 30);
  if (cached) {
    return { municipios: cached.data, offline: false, coletado_em: cached.coletado_em };
  }

  await getMunicipiosByUf(codigoUf);
  const url = `https://servicodados.ibge.gov.br/api/v3/agregados/9514/periodos/2022/variaveis/93?localidades=N6[N3[${codigoUf}]]&classificacao=2[6794]|287[100362,93070,93084,93085,93095,93096,93097,93098,49108,49109,60040,60041,6653]|286[113635]`;

  const parseBulk = (json: any[]): MunicipioRankingItem[] => {
    const byId = new Map<
      string,
      { nome: string; total: number; zero14: number; sessentaMais: number; oitentaMais: number }
    >();
    const results = json?.[0]?.resultados || [];
    for (const r of results) {
      const idadeKey = Object.keys(r.classificacoes?.find((c: any) => c.id === '287')?.categoria || {})[0];
      for (const s of r.series || []) {
        const id = String(s.localidade?.id);
        const nome = (s.localidade?.nome || '').replace(/\s*\([A-Z]{2}\)$/, '');
        const val = parseSidraNumber(s.serie?.['2022']);
        const acc = byId.get(id) || { nome, total: 0, zero14: 0, sessentaMais: 0, oitentaMais: 0 };
        if (idadeKey === '100362') acc.total = val;
        if (['93070', '93084', '93085'].includes(idadeKey)) acc.zero14 += val;
        if (['93095', '93096', '93097', '93098', '49108', '49109', '60040', '60041', '6653'].includes(idadeKey)) {
          acc.sessentaMais += val;
        }
        if (['49108', '49109', '60040', '60041', '6653'].includes(idadeKey)) {
          acc.oitentaMais += val;
        }
        byId.set(id, acc);
      }
    }

    const list: MunicipioRankingItem[] = [];
    for (const [codigo_ibge, acc] of byId.entries()) {
      list.push({
        codigo_ibge,
        codigo_6: codigo_ibge.slice(0, 6),
        nome: acc.nome,
        pop_total: acc.total,
        pop_0_14: acc.zero14,
        pop_60_mais: acc.sessentaMais,
        pop_80_mais: acc.oitentaMais,
        pct_60_mais: acc.total > 0 ? Number(((acc.sessentaMais / acc.total) * 100).toFixed(2)) : 0,
        pct_80_mais: acc.total > 0 ? Number(((acc.oitentaMais / acc.total) * 100).toFixed(2)) : 0,
        indice_envelhecimento: acc.zero14 > 0 ? Number(((acc.sessentaMais / acc.zero14) * 100).toFixed(1)) : 0,
      });
    }
    return list;
  };

  try {
    const json = await fetchJsonWithTimeout<any[]>(url, 20000);
    const municipios = parseBulk(json);
    const now = new Date().toISOString();

    const stmt = db.prepare(
      `UPDATE municipios SET
         pop_total_2022 = ?,
         pop_0_14_2022 = ?,
         pop_60_mais_2022 = ?,
         pop_80_mais_2022 = ?,
         indice_envelhecimento = ?,
         atualizado_em = ?
       WHERE codigo_ibge = ?`
    );
    for (const m of municipios) {
      stmt.run(m.pop_total, m.pop_0_14, m.pop_60_mais, m.pop_80_mais, m.indice_envelhecimento, now, m.codigo_ibge);
    }

    setCache(cacheKey, municipios, 'IBGE SIDRA 9514 (UF completa)');
    return { municipios, offline: false, coletado_em: now };
  } catch {
    const amostra = loadAmostra();
    if (codigoUf === 33 && amostra?.sidraMunisRJ) {
      return {
        municipios: parseBulk(amostra.sidraMunisRJ),
        offline: true,
        coletado_em: amostra.meta?.coletado_em || '2026-11-29',
      };
    }
    throw new Error(`Não foi possível obter os indicadores municipais da UF ${codigoUf}.`);
  }
}

export async function getMalhaUf(codigoUf: number): Promise<{
  geojson: any;
  offline: boolean;
  coletado_em: string;
}> {
  const cacheKey = `malha_uf_${codigoUf}`;
  const cached = getCache<any>(cacheKey, 1000 * 60 * 60 * 24 * 90);
  if (cached) {
    return { geojson: cached.data, offline: false, coletado_em: cached.coletado_em };
  }

  try {
    const geojson = await fetchJsonWithTimeout<any>(
      `https://servicodados.ibge.gov.br/api/v3/malhas/estados/${codigoUf}?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=municipio`,
      15000
    );
    const now = setCache(cacheKey, geojson, 'IBGE Malhas v3');
    return { geojson, offline: false, coletado_em: now };
  } catch {
    const amostra = loadAmostra();
    if (codigoUf === 33 && amostra?.malhaRJ) {
      return {
        geojson: amostra.malhaRJ,
        offline: true,
        coletado_em: amostra.meta?.coletado_em || '2026-11-29',
      };
    }
    throw new Error(`Não foi possível carregar a malha geográfica da UF ${codigoUf}.`);
  }
}
