import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });

const AGE_BRACKETS_9514 = [
  { id: 93070, label: '0 a 4 anos', order: 0 },
  { id: 93084, label: '5 a 9 anos', order: 1 },
  { id: 93085, label: '10 a 14 anos', order: 2 },
  { id: 93086, label: '15 a 19 anos', order: 3 },
  { id: 93087, label: '20 a 24 anos', order: 4 },
  { id: 93088, label: '25 a 29 anos', order: 5 },
  { id: 93089, label: '30 a 34 anos', order: 6 },
  { id: 93090, label: '35 a 39 anos', order: 7 },
  { id: 93091, label: '40 a 44 anos', order: 8 },
  { id: 93092, label: '45 a 49 anos', order: 9 },
  { id: 93093, label: '50 a 54 anos', order: 10 },
  { id: 93094, label: '55 a 59 anos', order: 11 },
  { id: 93095, label: '60 a 64 anos', order: 12 },
  { id: 93096, label: '65 a 69 anos', order: 13 },
  { id: 93097, label: '70 a 74 anos', order: 14 },
  { id: 93098, label: '75 a 79 anos', order: 15 },
  { id: 49108, label: '80 a 84 anos', order: 16 },
  { id: 49109, label: '85 a 89 anos', order: 17 },
  { id: 60040, label: '90 a 94 anos', order: 18 },
  { id: 60041, label: '95 a 99 anos', order: 19 },
  { id: 6653, label: '100 anos ou mais', order: 20 },
];

async function fetchCnesByUfAndType(uf, tipo) {
  const all = [];
  let offset = 0;
  const concurrency = 10;
  while (true) {
    const batch = [];
    for (let i = 0; i < concurrency; i++) {
      const off = offset + i * 20;
      batch.push(
        fetch(`https://apidadosabertos.saude.gov.br/cnes/estabelecimentos?codigo_uf=${uf}&codigo_tipo_unidade=${tipo}&status=1&limit=20&offset=${off}`)
          .then((r) => {
            if (!r.ok) throw new Error(`HTTP ${r.status}`);
            return r.json();
          })
          .then((d) => d.estabelecimentos || [])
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
    if (offset > 6000) break;
  }
  return all;
}

function normalizeUnit(u, tipoDescricao) {
  return {
    codigo_cnes: u.codigo_cnes,
    codigo_municipio_6: String(u.codigo_municipio || ''),
    codigo_uf: Number(u.codigo_uf || 33),
    nome_fantasia: u.nome_fantasia || u.nome_razao_social || 'Unidade de Saúde',
    codigo_tipo_unidade: Number(u.codigo_tipo_unidade),
    tipo_descricao: tipoDescricao,
    atende_sus: u.estabelecimento_faz_atendimento_ambulatorial_sus || 'NAO INFORMADO',
    esfera: u.descricao_esfera_administrativa || 'MUNICIPAL',
    endereco: [u.endereco_estabelecimento, u.numero_estabelecimento].filter(Boolean).join(', '),
    bairro: u.bairro_estabelecimento || '',
    cep: u.codigo_cep_estabelecimento || '',
    telefone: u.numero_telefone_estabelecimento || '',
    turno: u.descricao_turno_atendimento || '',
    latitude: typeof u.latitude_estabelecimento_decimo_grau === 'number' ? u.latitude_estabelecimento_decimo_grau : null,
    longitude: typeof u.longitude_estabelecimento_decimo_grau === 'number' ? u.longitude_estabelecimento_decimo_grau : null,
    data_atualizacao: u.data_atualizacao || '',
  };
}

async function main() {
  console.log('1. Fetching CNES units for UF 33 (RJ)...');
  const [postos, ubs, homecare, caps] = await Promise.all([
    fetchCnesByUfAndType(33, 1),
    fetchCnesByUfAndType(33, 2),
    fetchCnesByUfAndType(33, 77),
    fetchCnesByUfAndType(33, 70),
  ]);

  const seen = new Set();
  const unidades = [];
  const pushAll = (arr, label) => {
    for (const item of arr) {
      if (seen.has(item.codigo_cnes)) continue;
      seen.add(item.codigo_cnes);
      unidades.push(normalizeUnit(item, label));
    }
  };
  pushAll(ubs, 'Centro de Saúde / Unidade Básica');
  pushAll(postos, 'Posto de Saúde');
  pushAll(homecare, 'Atenção Domiciliar (Home Care)');
  pushAll(caps, 'Centro de Atenção Psicossocial (CAPS)');

  const unidadesPayload = {
    meta: {
      fonte: 'CNES / OpenDataSUS (apidadosabertos.saude.gov.br)',
      nivel: 'C / A (dados abertos CNES)',
      uf_base: 33,
      uf_sigla: 'RJ',
      coletado_em: new Date().toISOString().slice(0, 10),
      total_registros: unidades.length,
      criterio_atencao_basica: 'Estabelecimentos ativos (status=1) dos tipos 1 (Posto de Saúde) e 2 (Centro de Saúde/Unidade Básica), com atendimento ambulatorial SUS ou gestão pública; tipos 70 (CAPS) e 77 (Atenção Domiciliar) incluídos como rede complementar de cuidado.',
    },
    unidades,
  };
  fs.writeFileSync(path.join(DATA_DIR, 'unidades.json'), JSON.stringify(unidadesPayload, null, 2));
  console.log(`Saved data/unidades.json with ${unidades.length} real CNES establishments.`);

  console.log('2. Fetching IBGE fallback snapshot (UFs, RJ Munis, SIDRA 9514/7358/1552, Malha RJ)...');
  const [ufs, munisRJ, sidraMunisRJ, sidraBrasilUF, sidraProjecoes, malhaRJ] = await Promise.all([
    fetch('https://servicodados.ibge.gov.br/api/v1/localidades/estados?orderBy=nome').then((r) => r.json()),
    fetch('https://servicodados.ibge.gov.br/api/v1/localidades/estados/33/municipios?orderBy=nome').then((r) => r.json()),
    fetch('https://servicodados.ibge.gov.br/api/v3/agregados/9514/periodos/2022/variaveis/93?localidades=N6[N3[33]]&classificacao=2[6794]|287[100362,93070,93084,93085,93095,93096,93097,93098,49108,49109,60040,60041,6653]|286[113635]').then((r) => r.json()),
    fetch(`https://servicodados.ibge.gov.br/api/v3/agregados/9514/periodos/2022/variaveis/93?localidades=N6[3303302,3304557,3301702]|N3[33]|N1[1]&classificacao=2[4,5]|287[${AGE_BRACKETS_9514.map((a) => a.id).join(',')}]|286[113635]`).then((r) => r.json()),
    fetch('https://servicodados.ibge.gov.br/api/v3/agregados/7358/periodos/2018/variaveis/606?localidades=N3[33]|N1[1]&classificacao=2[4,5]|287[93070,93084,93085,93086,93087,93088,93089,93090,93091,93092,93093,93094,93095,93096,93097,93098,113623]|1933[116338,4336,49038,49046,49056,49066,49076]').then((r) => r.json()),
    fetch('https://servicodados.ibge.gov.br/api/v3/malhas/estados/33?formato=application/vnd.geo+json&qualidade=minima&intrarregiao=municipio').then((r) => r.json()),
  ]);

  const amostraIbge = {
    meta: {
      fonte: 'IBGE Localidades, SIDRA (9514, 7358) e Malhas v3',
      coletado_em: new Date().toISOString().slice(0, 10),
    },
    ufs,
    munisRJ,
    sidraMunisRJ,
    sidraBrasilUF,
    sidraProjecoes,
    malhaRJ,
  };
  fs.writeFileSync(path.join(DATA_DIR, 'amostra_ibge.json'), JSON.stringify(amostraIbge));
  console.log('Saved data/amostra_ibge.json successfully.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
