import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'ciranda.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS ufs (
    codigo_uf INTEGER PRIMARY KEY,
    sigla TEXT NOT NULL,
    nome TEXT NOT NULL,
    regiao TEXT NOT NULL,
    atualizado_em TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS municipios (
    codigo_ibge TEXT PRIMARY KEY,
    codigo_6 TEXT NOT NULL,
    codigo_uf INTEGER NOT NULL,
    nome TEXT NOT NULL,
    pop_total_2022 INTEGER,
    pop_0_14_2022 INTEGER,
    pop_60_mais_2022 INTEGER,
    pop_80_mais_2022 INTEGER,
    indice_envelhecimento REAL,
    ubs_ativas INTEGER,
    idosos_por_ubs REAL,
    atualizado_em TEXT NOT NULL,
    FOREIGN KEY (codigo_uf) REFERENCES ufs(codigo_uf) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS piramides_demograficas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nivel TEXT NOT NULL,
    codigo_localidade TEXT NOT NULL,
    codigo_ibge TEXT,
    fonte TEXT NOT NULL,
    ano INTEGER NOT NULL,
    faixa_ordem INTEGER NOT NULL,
    faixa_etaria TEXT NOT NULL,
    homens INTEGER NOT NULL,
    mulheres INTEGER NOT NULL,
    coletado_em TEXT NOT NULL,
    FOREIGN KEY (codigo_ibge) REFERENCES municipios(codigo_ibge) ON DELETE SET NULL,
    UNIQUE(nivel, codigo_localidade, fonte, ano, faixa_ordem)
  );

  CREATE TABLE IF NOT EXISTS unidades_saude (
    codigo_cnes INTEGER PRIMARY KEY,
    codigo_ibge TEXT,
    codigo_municipio_6 TEXT NOT NULL,
    codigo_uf INTEGER NOT NULL,
    nome_fantasia TEXT NOT NULL,
    codigo_tipo_unidade INTEGER NOT NULL,
    tipo_descricao TEXT NOT NULL,
    atende_sus TEXT NOT NULL,
    esfera TEXT NOT NULL,
    endereco TEXT NOT NULL,
    bairro TEXT NOT NULL,
    cep TEXT NOT NULL,
    telefone TEXT NOT NULL,
    turno TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    data_atualizacao TEXT NOT NULL,
    fonte TEXT NOT NULL,
    FOREIGN KEY (codigo_ibge) REFERENCES municipios(codigo_ibge) ON DELETE SET NULL,
    FOREIGN KEY (codigo_uf) REFERENCES ufs(codigo_uf) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS cache_consultas (
    chave TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    fonte TEXT NOT NULL,
    coletado_em TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_mun_uf ON municipios(codigo_uf);
  CREATE INDEX IF NOT EXISTS idx_mun_cod6 ON municipios(codigo_6);
  CREATE INDEX IF NOT EXISTS idx_piramide_lookup ON piramides_demograficas(nivel, codigo_localidade, fonte, ano);
  CREATE INDEX IF NOT EXISTS idx_unidades_cod6 ON unidades_saude(codigo_municipio_6);
  CREATE INDEX IF NOT EXISTS idx_unidades_uf ON unidades_saude(codigo_uf);
`);

export interface CacheEntry<T> {
  data: T;
  coletado_em: string;
  fonte: string;
}

export function getCache<T>(chave: string, maxAgeMs = 1000 * 60 * 60 * 24 * 7): CacheEntry<T> | null {
  const row = db
    .prepare('SELECT payload, fonte, coletado_em FROM cache_consultas WHERE chave = ?')
    .get(chave) as { payload: string; fonte: string; coletado_em: string } | undefined;

  if (!row) return null;
  const age = Date.now() - new Date(row.coletado_em).getTime();
  if (Number.isFinite(age) && age > maxAgeMs) return null;

  try {
    return {
      data: JSON.parse(row.payload) as T,
      fonte: row.fonte,
      coletado_em: row.coletado_em,
    };
  } catch {
    return null;
  }
}

export function setCache(chave: string, data: unknown, fonte: string): string {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO cache_consultas (chave, payload, fonte, coletado_em)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(chave) DO UPDATE SET
       payload = excluded.payload,
       fonte = excluded.fonte,
       coletado_em = excluded.coletado_em`
  ).run(chave, JSON.stringify(data), fonte, now);
  return now;
}

export function getDbStats(): {
  ufs: number;
  municipios: number;
  piramides: number;
  unidades: number;
} {
  const count = (table: string): number => {
    const row = db.prepare(`SELECT COUNT(*) as total FROM ${table}`).get() as { total: number };
    return row?.total ?? 0;
  };
  return {
    ufs: count('ufs'),
    municipios: count('municipios'),
    piramides: count('piramides_demograficas'),
    unidades: count('unidades_saude'),
  };
}

export default db;
