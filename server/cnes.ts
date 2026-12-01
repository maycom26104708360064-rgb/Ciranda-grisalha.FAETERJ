import fs from 'node:fs';
import path from 'node:path';
import db, { getCache, setCache } from './db.ts';
import { getEstados, getMunicipiosByUf } from './ibge.ts';

const UNIDADES_JSON_PATH = path.resolve(process.cwd(), 'data', 'unidades.json');

export interface UnidadeSaude {
  codigo_cnes: number;
  codigo_ibge?: string | null;
  codigo_municipio_6: string;
  codigo_uf: number;
  nome_fantasia: string;
  codigo_tipo_unidade: number;
  tipo_descricao: string;
  atende_sus: string;
  esfera: string;
  endereco: string;
  bairro: string;
  cep: string;
  telefone: string;
  turno: string;
  latitude: number | null;
  longitude: number | null;
  data_atualizacao: string;
  fonte?: string;
}

interface UnidadesJsonFile {
  meta: {
    fonte: string;
    uf_base: number;
    uf_sigla: string;
    coletado_em: string;
    total_registros: number;
  };
  unidades: UnidadeSaude[];
}

const TIPO_LABELS: Record<number, string> = {
  1: 'Posto de Saúde',
  2: 'Centro de Saúde / Unidade Básica',
  70: 'Centro de Atenção Psicossocial (CAPS)',
  77: 'Atenção Domiciliar (Home Care)',
};

let jsonSeedLoaded = false;

function readUnidadesJson(): UnidadesJsonFile | null {
  if (!fs.existsSync(UNIDADES_JSON_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(UNIDADES_JSON_PATH, 'utf-8')) as UnidadesJsonFile;
  } catch {
    return null;
  }
}

export async function ensureLocalUnitsSeeded(): Promise<{ coletado_em: string }> {
  const file = readUnidadesJson();
  const coletado = file?.meta?.coletado_em || '2026-11-29';
  if (jsonSeedLoaded || !file) return { coletado_em: coletado };

  const existingCount = (
    db.prepare('SELECT COUNT(*) as total FROM unidades_saude WHERE codigo_uf = ?').get(file.meta.uf_base) as {
      total: number;
    }
  ).total;

  if (existingCount === 0 && file.unidades.length > 0) {
    await getEstados();
    const { municipios } = await getMunicipiosByUf(file.meta.uf_base);
    const cod6To7 = new Map(municipios.map((m) => [m.codigo_6, m.codigo_ibge]));

    const stmt = db.prepare(
      `INSERT INTO unidades_saude (
         codigo_cnes, codigo_ibge, codigo_municipio_6, codigo_uf, nome_fantasia,
         codigo_tipo_unidade, tipo_descricao, atende_sus, esfera, endereco,
         bairro, cep, telefone, turno, latitude, longitude, data_atualizacao, fonte
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(codigo_cnes) DO UPDATE SET
         nome_fantasia = excluded.nome_fantasia,
         latitude = excluded.latitude,
         longitude = excluded.longitude`
    );

    db.exec('BEGIN');
    try {
      for (const u of file.unidades) {
        const codigoIbge = cod6To7.get(u.codigo_municipio_6) ?? null;
        stmt.run(
          u.codigo_cnes,
          codigoIbge,
          u.codigo_municipio_6,
          u.codigo_uf,
          u.nome_fantasia,
          u.codigo_tipo_unidade,
          u.tipo_descricao,
          u.atende_sus,
          u.esfera,
          u.endereco,
          u.bairro,
          u.cep,
          u.telefone,
          u.turno,
          u.latitude,
          u.longitude,
          u.data_atualizacao || coletado,
          file.meta.fonte
        );
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }

  jsonSeedLoaded = true;
  return { coletado_em: coletado };
}

async function fetchCnesMunicipioLive(codigoIbge: string): Promise<UnidadeSaude[]> {
  const codigo6 = codigoIbge.slice(0, 6);
  const codigoUf = Number(codigoIbge.slice(0, 2));
  const typesToFetch = [1, 2, 70, 77];

  const fetchTypeForMuni = async (tipo: number): Promise<UnidadeSaude[]> => {
    const out: UnidadeSaude[] = [];
    let offset = 0;
    while (offset <= 400) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch(
          `https://apidadosabertos.saude.gov.br/cnes/estabelecimentos?codigo_municipio=${codigo6}&codigo_tipo_unidade=${tipo}&status=1&limit=20&offset=${offset}`,
          { signal: controller.signal }
        );
        if (!res.ok) throw new Error(`CNES HTTP ${res.status}`);
        const data = (await res.json()) as { estabelecimentos?: any[] };
        const arr = data.estabelecimentos || [];
        for (const u of arr) {
          out.push({
            codigo_cnes: Number(u.codigo_cnes),
            codigo_ibge: codigoIbge,
            codigo_municipio_6: String(u.codigo_municipio || codigo6),
            codigo_uf: Number(u.codigo_uf || codigoUf),
            nome_fantasia: u.nome_fantasia || u.nome_razao_social || 'Unidade de Saúde',
            codigo_tipo_unidade: Number(u.codigo_tipo_unidade || tipo),
            tipo_descricao: TIPO_LABELS[tipo] || 'Unidade de Saúde',
            atende_sus: u.estabelecimento_faz_atendimento_ambulatorial_sus || 'NAO INFORMADO',
            esfera: u.descricao_esfera_administrativa || 'MUNICIPAL',
            endereco: [u.endereco_estabelecimento, u.numero_estabelecimento].filter(Boolean).join(', '),
            bairro: u.bairro_estabelecimento || '',
            cep: u.codigo_cep_estabelecimento || '',
            telefone: u.numero_telefone_estabelecimento || '',
            turno: u.descricao_turno_atendimento || '',
            latitude: typeof u.latitude_estabelecimento_decimo_grau === 'number' ? u.latitude_estabelecimento_decimo_grau : null,
            longitude:
              typeof u.longitude_estabelecimento_decimo_grau === 'number' ? u.longitude_estabelecimento_decimo_grau : null,
            data_atualizacao: u.data_atualizacao || '',
            fonte: 'CNES / OpenDataSUS (consulta em tempo real)',
          });
        }
        if (arr.length < 20) break;
        offset += 20;
      } finally {
        clearTimeout(timer);
      }
    }
    return out;
  };

  const batches = await Promise.all(typesToFetch.map((t) => fetchTypeForMuni(t)));
  return batches.flat();
}

export async function getUnidadesMunicipio(codigoIbge: string): Promise<{
  unidades: UnidadeSaude[];
  ubsCount: number;
  complementaresCount: number;
  fonte: string;
  offline: boolean;
  coletado_em: string;
}> {
  const { coletado_em: jsonDate } = await ensureLocalUnitsSeeded();
  const codigo6 = codigoIbge.slice(0, 6);
  const codigoUf = Number(codigoIbge.slice(0, 2));

  // Para RJ (UF 33) ou municípios já cacheados em SQLite, retorna direto do banco local
  const cachedUnits = db
    .prepare('SELECT * FROM unidades_saude WHERE codigo_municipio_6 = ? ORDER BY codigo_tipo_unidade, nome_fantasia')
    .all(codigo6) as unknown as UnidadeSaude[];

  const cacheMarker = getCache<{ count: number }>(`cnes_muni_${codigoIbge}`, 1000 * 60 * 60 * 24 * 14);

  if (codigoUf === 33 || cachedUnits.length > 0 || cacheMarker) {
    const ubsCount = cachedUnits.filter((u) => u.codigo_tipo_unidade === 1 || u.codigo_tipo_unidade === 2).length;
    return {
      unidades: cachedUnits,
      ubsCount,
      complementaresCount: cachedUnits.length - ubsCount,
      fonte:
        codigoUf === 33
          ? 'data/unidades.json (CNES / OpenDataSUS — RJ)'
          : 'CNES / OpenDataSUS (cache SQLite)',
      offline: false,
      coletado_em: cachedUnits[0]?.data_atualizacao || jsonDate,
    };
  }

  // Para outros estados ainda não cacheados, consulta CNES ao vivo e salva no SQLite
  try {
    await getEstados();
    await getMunicipiosByUf(codigoUf);
    const live = await fetchCnesMunicipioLive(codigoIbge);
    const now = new Date().toISOString();

    const stmt = db.prepare(
      `INSERT INTO unidades_saude (
         codigo_cnes, codigo_ibge, codigo_municipio_6, codigo_uf, nome_fantasia,
         codigo_tipo_unidade, tipo_descricao, atende_sus, esfera, endereco,
         bairro, cep, telefone, turno, latitude, longitude, data_atualizacao, fonte
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(codigo_cnes) DO UPDATE SET
         nome_fantasia = excluded.nome_fantasia,
         latitude = excluded.latitude,
         longitude = excluded.longitude`
    );

    db.exec('BEGIN');
    try {
      for (const u of live) {
        stmt.run(
          u.codigo_cnes,
          codigoIbge,
          u.codigo_municipio_6,
          u.codigo_uf,
          u.nome_fantasia,
          u.codigo_tipo_unidade,
          u.tipo_descricao,
          u.atende_sus,
          u.esfera,
          u.endereco,
          u.bairro,
          u.cep,
          u.telefone,
          u.turno,
          u.latitude,
          u.longitude,
          u.data_atualizacao || now.slice(0, 10),
          u.fonte || 'CNES / OpenDataSUS'
        );
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }

    setCache(`cnes_muni_${codigoIbge}`, { count: live.length }, 'CNES OpenDataSUS');
    const ubsCount = live.filter((u) => u.codigo_tipo_unidade === 1 || u.codigo_tipo_unidade === 2).length;
    return {
      unidades: live,
      ubsCount,
      complementaresCount: live.length - ubsCount,
      fonte: 'CNES / OpenDataSUS (consulta em tempo real)',
      offline: false,
      coletado_em: now.slice(0, 10),
    };
  } catch {
    return {
      unidades: [],
      ubsCount: 0,
      complementaresCount: 0,
      fonte: 'data/unidades.json (offline — cobertura preparada para UF 33 / RJ)',
      offline: true,
      coletado_em: jsonDate,
    };
  }
}

export async function getUbsCountsByUf(codigoUf: number): Promise<{
  countsByCod6: Record<string, number>;
  disponivelParaUf: boolean;
  fonte: string;
  offline: boolean;
  coletado_em: string;
}> {
  const { coletado_em } = await ensureLocalUnitsSeeded();

  // Contagem no banco SQLite (para UF 33 vem completo de data/unidades.json)
  const rows = db
    .prepare(
      `SELECT codigo_municipio_6, COUNT(*) as total
       FROM unidades_saude
       WHERE codigo_uf = ? AND codigo_tipo_unidade IN (1, 2)
       GROUP BY codigo_municipio_6`
    )
    .all(codigoUf) as unknown as { codigo_municipio_6: string; total: number }[];

  if (codigoUf === 33) {
    const countsByCod6: Record<string, number> = {};
    for (const r of rows) countsByCod6[r.codigo_municipio_6] = r.total;
    return {
      countsByCod6,
      disponivelParaUf: true,
      fonte: 'data/unidades.json (CNES / OpenDataSUS)',
      offline: false,
      coletado_em,
    };
  }

  // Verificar se já fizemos carga estadual no cache para outra UF
  const ufLoaded = getCache<{ loaded: boolean }>(`cnes_uf_loaded_${codigoUf}`, 1000 * 60 * 60 * 24 * 14);
  if (ufLoaded) {
    const countsByCod6: Record<string, number> = {};
    for (const r of rows) countsByCod6[r.codigo_municipio_6] = r.total;
    return {
      countsByCod6,
      disponivelParaUf: true,
      fonte: 'CNES / OpenDataSUS (cache estadual SQLite)',
      offline: false,
      coletado_em: ufLoaded.coletado_em.slice(0, 10),
    };
  }

  // Retorna o que já foi consultado individualmente, sinalizando que o ranking estadual de UBS pode ser carregado sob demanda
  const countsByCod6: Record<string, number> = {};
  for (const r of rows) countsByCod6[r.codigo_municipio_6] = r.total;
  return {
    countsByCod6,
    disponivelParaUf: false,
    fonte: 'CNES / OpenDataSUS (carga estadual sob demanda)',
    offline: false,
    coletado_em,
  };
}

export async function loadCnesFullState(codigoUf: number): Promise<{
  totalUnidades: number;
  coletado_em: string;
}> {
  await getEstados();
  const { municipios } = await getMunicipiosByUf(codigoUf);
  const cod6To7 = new Map(municipios.map((m) => [m.codigo_6, m.codigo_ibge]));

  const fetchTypeUf = async (tipo: number): Promise<any[]> => {
    const all: any[] = [];
    let offset = 0;
    const concurrency = 10;
    while (true) {
      const batch = [];
      for (let i = 0; i < concurrency; i++) {
        const off = offset + i * 20;
        batch.push(
          fetch(
            `https://apidadosabertos.saude.gov.br/cnes/estabelecimentos?codigo_uf=${codigoUf}&codigo_tipo_unidade=${tipo}&status=1&limit=20&offset=${off}`
          )
            .then((r) => (r.ok ? r.json() : { estabelecimentos: [] }))
            .then((d) => d.estabelecimentos || [])
            .catch(() => [])
        );
      }
      const results = await Promise.all(batch);
      let done = false;
      for (const arr of results) {
        all.push(...arr);
        if (arr.length < 20) done = true;
      }
      if (done) break;
      offset += concurrency * 20;
      if (offset > 12000) break;
    }
    return all;
  };

  const [postos, ubs] = await Promise.all([fetchTypeUf(1), fetchTypeUf(2)]);
  const combined = [...ubs, ...postos];
  const now = new Date().toISOString().slice(0, 10);

  const stmt = db.prepare(
    `INSERT INTO unidades_saude (
       codigo_cnes, codigo_ibge, codigo_municipio_6, codigo_uf, nome_fantasia,
       codigo_tipo_unidade, tipo_descricao, atende_sus, esfera, endereco,
       bairro, cep, telefone, turno, latitude, longitude, data_atualizacao, fonte
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(codigo_cnes) DO UPDATE SET
       nome_fantasia = excluded.nome_fantasia,
       latitude = excluded.latitude,
       longitude = excluded.longitude`
  );

  db.exec('BEGIN');
  try {
    for (const u of combined) {
      const cod6 = String(u.codigo_municipio || '');
      const tipo = Number(u.codigo_tipo_unidade || 2);
      stmt.run(
        Number(u.codigo_cnes),
        cod6To7.get(cod6) ?? null,
        cod6,
        Number(u.codigo_uf || codigoUf),
        u.nome_fantasia || u.nome_razao_social || 'Unidade Básica',
        tipo,
        TIPO_LABELS[tipo] || 'Unidade Básica de Saúde',
        u.estabelecimento_faz_atendimento_ambulatorial_sus || 'NAO INFORMADO',
        u.descricao_esfera_administrativa || 'MUNICIPAL',
        [u.endereco_estabelecimento, u.numero_estabelecimento].filter(Boolean).join(', '),
        u.bairro_estabelecimento || '',
        u.codigo_cep_estabelecimento || '',
        u.numero_telefone_estabelecimento || '',
        u.descricao_turno_atendimento || '',
        typeof u.latitude_estabelecimento_decimo_grau === 'number' ? u.latitude_estabelecimento_decimo_grau : null,
        typeof u.longitude_estabelecimento_decimo_grau === 'number' ? u.longitude_estabelecimento_decimo_grau : null,
        u.data_atualizacao || now,
        'CNES / OpenDataSUS (carga estadual)'
      );
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  setCache(`cnes_uf_loaded_${codigoUf}`, { loaded: true, total: combined.length }, 'CNES OpenDataSUS');
  return { totalUnidades: combined.length, coletado_em: now };
}
