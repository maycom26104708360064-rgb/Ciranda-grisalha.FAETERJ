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

export interface MunicipioConsolidadoResponse {
  codigo_ibge: string;
  censo2022: {
    municipio: ResumoDemografico;
    uf: ResumoDemografico;
    brasil: ResumoDemografico;
  };
  serieHistorica: {
    anosDisponiveis: number[];
    municipioPorAno: Record<string, ResumoDemografico | null>;
    ufPorAno: Record<string, ResumoDemografico>;
    brasilPorAno: Record<string, ResumoDemografico>;
  };
  redeCuidado: {
    ubsAtivas: number;
    unidadesComplementares: number;
    idososPorUbs: number | null;
    unidades: UnidadeSaude[];
    fonte: string;
    coletado_em: string;
  };
  offline: boolean;
  coletado_em: string;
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
  ubs_ativas: number | null;
  idosos_por_ubs: number | null;
  nivel_pressao: 'sem_dado' | 'sem_ubs' | 'moderada' | 'elevada' | 'alta';
}

export interface RankingResponse {
  uf: number;
  disponivelCnesEstadual: boolean;
  fonteIbge: string;
  fonteCnes: string;
  offline: boolean;
  coletado_em: string;
  municipios: MunicipioRankingItem[];
}

export interface DireitosResponse {
  revisao: {
    data_revisao: string;
    nota_linguagem: string;
  };
  canais_protecao: {
    id: string;
    nome: string;
    telefone: string;
    disponibilidade: string;
    atendimento: string;
    outros_canais: string;
    fonte: string;
    url: string;
  }[];
  direitos: {
    categoria: string;
    titulo: string;
    resumo: string;
    como_acessar: string;
    base_legal: string;
    fonte: string;
    url: string;
  }[];
}
