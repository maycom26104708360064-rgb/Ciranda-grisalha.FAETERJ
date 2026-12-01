import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, ChevronDown, MapPin, PhoneCall, Search } from 'lucide-react';
import { FichaMunicipioSection } from './components/FichaMunicipioSection';
import { PyramidSection } from './components/PyramidSection';
import { NetworkMapSection } from './components/NetworkMapSection';
import { RightsGuideSection } from './components/RightsGuideSection';
import { AboutDataSection } from './components/AboutDataSection';
import type {
  DireitosResponse,
  MunicipioBase,
  MunicipioConsolidadoResponse,
  RankingResponse,
  UfRecord,
} from './types';

type ActiveTab = 'ficha' | 'piramide' | 'rede' | 'direitos' | 'sobre';

const QUICK_PRESETS_RJ = [
  { codigo: '3303302', label: 'Niterói' },
  { codigo: '3304557', label: 'Rio de Janeiro' },
  { codigo: '3301702', label: 'Duque de Caxias' },
  { codigo: '3303906', label: 'Petrópolis' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('ficha');
  const [ufs, setUfs] = useState<UfRecord[]>([]);
  const [selectedUf, setSelectedUf] = useState<number>(33);
  const [municipios, setMunicipios] = useState<MunicipioBase[]>([]);
  const [selectedMunicipio, setSelectedMunicipio] = useState<string>('3303302');
  const [muniSearch, setMuniSearch] = useState<string>('');
  const [showDropdown, setShowDropdown] = useState<boolean>(false);

  const [muniData, setMuniData] = useState<MunicipioConsolidadoResponse | null>(null);
  const [muniLoading, setMuniLoading] = useState<boolean>(true);
  const [muniError, setMuniError] = useState<string | null>(null);

  const [ranking, setRanking] = useState<RankingResponse | null>(null);
  const [rankingLoading, setRankingLoading] = useState<boolean>(false);
  const [malhaGeojson, setMalhaGeojson] = useState<any | null>(null);

  const [direitos, setDireitos] = useState<DireitosResponse | null>(null);
  const [direitosLoading, setDireitosLoading] = useState<boolean>(false);

  // 1. Carregar lista de UFs e Guia de Direitos na montagem inicial
  useEffect(() => {
    fetch('/api/estados')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Falha ao listar estados'))))
      .then((d) => setUfs(d.ufs || []))
      .catch(() => {});

    setDireitosLoading(true);
    fetch('/api/direitos')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Falha ao ler guia de direitos'))))
      .then(setDireitos)
      .catch(() => {})
      .finally(() => setDireitosLoading(false));
  }, []);

  // 2. Carregar municípios, ranking estadual e malha GeoJSON quando a UF muda
  const loadStateContext = useCallback(async (ufCode: number, preserveCurrentMuni = false) => {
    setRankingLoading(true);
    try {
      const munRes = await fetch(`/api/municipios?uf=${ufCode}`);
      if (!munRes.ok) throw new Error('Falha ao carregar municípios');
      const munJson = await munRes.json();
      const list: MunicipioBase[] = munJson.municipios || [];
      setMunicipios(list);

      if (!preserveCurrentMuni && list.length > 0) {
        const defaultForUf = ufCode === 33 ? '3303302' : list[0].codigo_ibge;
        setSelectedMunicipio(defaultForUf);
      }
    } catch {
      // erro tratado abaixo caso município falhe
    }

    // Carrega ranking e malha em paralelo para a aba Rede e Mapa
    Promise.all([
      fetch(`/api/ranking/${ufCode}`).then((r) => (r.ok ? r.json() : null)),
      fetch(`/api/malha/${ufCode}`).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([rankData, malhaData]) => {
        if (rankData) setRanking(rankData);
        if (malhaData?.geojson) setMalhaGeojson(malhaData.geojson);
      })
      .finally(() => setRankingLoading(false));
  }, []);

  useEffect(() => {
    const isInitialRj = selectedUf === 33 && selectedMunicipio === '3303302';
    loadStateContext(selectedUf, isInitialRj);
  }, [selectedUf, loadStateContext]);

  // 3. Carregar ficha consolidada + pirâmides + unidades CNES do município selecionado
  const fetchMunicipioData = useCallback(async (codigoIbge: string) => {
    setMuniLoading(true);
    setMuniError(null);
    try {
      const res = await fetch(`/api/municipio/${codigoIbge}`);
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Não foi possível carregar os dados do município.');
      }
      const json: MunicipioConsolidadoResponse = await res.json();
      setMuniData(json);
    } catch (err: any) {
      setMuniError(err?.message || 'Erro de conexão com o servidor.');
    } finally {
      setMuniLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedMunicipio) {
      fetchMunicipioData(selectedMunicipio);
    }
  }, [selectedMunicipio, fetchMunicipioData]);

  const handleSelectUf = (newUf: number) => {
    setSelectedUf(newUf);
    setMuniSearch('');
    setShowDropdown(false);
  };

  const handleSelectMunicipio = (codigoIbge: string) => {
    setSelectedMunicipio(codigoIbge);
    setMuniSearch('');
    setShowDropdown(false);
  };

  const handleLoadFullStateCnes = async () => {
    const res = await fetch(`/api/ranking/${selectedUf}/carregar-cnes`, { method: 'POST' });
    if (res.ok) {
      const rankRes = await fetch(`/api/ranking/${selectedUf}`);
      if (rankRes.ok) {
        setRanking(await rankRes.json());
      }
    }
  };

  const filteredMunicipios = useMemo(() => {
    const q = muniSearch.trim().toLowerCase();
    if (!q) return municipios.slice(0, 60);
    return municipios.filter((m) => m.nome.toLowerCase().includes(q)).slice(0, 40);
  }, [municipios, muniSearch]);

  const currentMuniObj = useMemo(
    () => municipios.find((m) => m.codigo_ibge === selectedMunicipio),
    [municipios, selectedMunicipio]
  );

  const isOffline = Boolean(muniData?.offline || ranking?.offline);
  const offlineDate = (muniData?.coletado_em || ranking?.coletado_em || '2026-11-29').slice(0, 10);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <a
        href="#conteudo-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-teal-800 focus:text-white focus:rounded-lg focus:text-xs focus:font-semibold"
      >
        Pular para o conteúdo principal
      </a>

      {/* Top Bar Contract: 3 zonas em uma única linha (Marca · Navegação · Ação primária) */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zona 1: Wordmark em uma linha */}
          <a
            href="#ficha"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('ficha');
            }}
            className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
          >
            Ciranda Grisalha
          </a>

          {/* Zona 2: Navegação concisa */}
          <nav aria-label="Navegação principal" className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                { id: 'ficha', label: 'Ficha' },
                { id: 'piramide', label: 'Pirâmide' },
                { id: 'rede', label: 'Rede e Mapa' },
                { id: 'direitos', label: 'Direitos' },
                { id: 'sobre', label: 'Sobre os dados' },
              ] as const
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-teal-700 text-teal-800 font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zona 3: 1 ação primária */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('direitos')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Disque 100</span>
            </button>
          </div>
        </div>

        {/* Navegação secundária compacta para celular (<768px) */}
        <nav aria-label="Navegação móvel" className="md:hidden border-t border-slate-100 px-3 py-1.5 flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'ficha', label: 'Ficha' },
              { id: 'piramide', label: 'Pirâmide' },
              { id: 'rede', label: 'Rede e Mapa' },
              { id: 'direitos', label: 'Direitos' },
              { id: 'sobre', label: 'Sobre os dados' },
            ] as const
          ).map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-teal-50 text-teal-800' : 'text-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Barra de Seleção Territorial (abaixo do cabeçalho) */}
      <section aria-label="Seleção de estado e município" className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
            {/* Seletor de Estado (UF) */}
            <div className="flex items-center gap-2">
              <label htmlFor="select-uf" className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                Estado
              </label>
              <select
                id="select-uf"
                value={selectedUf}
                onChange={(e) => handleSelectUf(Number(e.target.value))}
                className="px-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-900 font-medium"
              >
                {ufs.length === 0 ? (
                  <option value={33}>RJ — Rio de Janeiro</option>
                ) : (
                  ufs.map((u) => (
                    <option key={u.codigo_uf} value={u.codigo_uf}>
                      {u.sigla} — {u.nome}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Seletor com busca de Município */}
            <div className="relative flex-1 max-w-md">
              <label htmlFor="muni-search-input" className="sr-only">
                Buscar ou selecionar município
              </label>
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" aria-hidden="true" />
                <input
                  id="muni-search-input"
                  type="text"
                  role="combobox"
                  aria-expanded={showDropdown}
                  aria-controls="muni-listbox"
                  aria-autocomplete="list"
                  value={showDropdown ? muniSearch : currentMuniObj ? `${currentMuniObj.nome} (${currentMuniObj.codigo_ibge})` : muniSearch}
                  onFocus={() => {
                    setShowDropdown(true);
                    setMuniSearch('');
                  }}
                  onChange={(e) => {
                    setMuniSearch(e.target.value);
                    setShowDropdown(true);
                  }}
                  placeholder="Digite o nome do município..."
                  className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm border border-slate-300 rounded-lg bg-white text-slate-900 font-medium"
                />
                <button
                  type="button"
                  aria-label="Abrir lista de municípios"
                  onClick={() => setShowDropdown((v) => !v)}
                  className="absolute right-2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>

              {showDropdown && (
                <div
                  id="muni-listbox"
                  role="listbox"
                  className="absolute z-40 mt-1 w-full max-h-64 overflow-y-auto bg-white border border-slate-300 rounded-lg shadow-lg divide-y divide-slate-100"
                >
                  {filteredMunicipios.length === 0 ? (
                    <div className="px-3 py-2.5 text-xs text-slate-500">Nenhum município encontrado.</div>
                  ) : (
                    filteredMunicipios.map((m) => (
                      <button
                        key={m.codigo_ibge}
                        type="button"
                        role="option"
                        aria-selected={m.codigo_ibge === selectedMunicipio}
                        onClick={() => handleSelectMunicipio(m.codigo_ibge)}
                        className={`w-full text-left px-3 py-2 text-xs sm:text-sm flex items-center justify-between hover:bg-teal-50 cursor-pointer ${
                          m.codigo_ibge === selectedMunicipio ? 'bg-teal-50 font-semibold text-teal-900' : 'text-slate-800'
                        }`}
                      >
                        <span>{m.nome}</span>
                        <span className="font-mono text-[11px] text-slate-400">{m.codigo_ibge}</span>
                      </button>
                    ))
                  )}
                  <div className="px-3 py-1.5 bg-slate-50 text-right">
                    <button
                      type="button"
                      onClick={() => setShowDropdown(false)}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      Fechar
                    </button>
                  </div>
                </div>
              )}
            </div>

            {selectedUf === 33 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-500 hidden sm:inline">Atalhos RJ:</span>
                {QUICK_PRESETS_RJ.map((p) => (
                  <button
                    key={p.codigo}
                    type="button"
                    onClick={() => handleSelectMunicipio(p.codigo)}
                    className={`px-2 py-1 rounded-md border text-xs transition-colors whitespace-nowrap cursor-pointer ${
                      selectedMunicipio === p.codigo
                        ? 'border-teal-700 bg-teal-50 text-teal-900 font-semibold'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="text-xs text-slate-500 flex items-center gap-1.5 shrink-0">
            <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
            <span>
              Fonte: IBGE SIDRA e CNES · Atualizado em{' '}
              <span className="font-mono tabular-nums">{offlineDate}</span>
            </span>
          </div>
        </div>
      </section>

      {/* Aviso de Modo Offline (Plano B) */}
      {isOffline && (
        <div role="status" className="bg-amber-100 border-b border-amber-300 text-amber-950 px-4 py-2 text-xs sm:text-sm">
          <div className="max-w-7xl mx-auto flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
            <span>Dados de {offlineDate} (modo offline — exibindo amostra real salva em data/).</span>
          </div>
        </div>
      )}

      {/* Conteúdo Principal */}
      <main id="conteudo-principal" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'direitos' ? (
          <RightsGuideSection direitos={direitos} loading={direitosLoading} />
        ) : activeTab === 'sobre' ? (
          <AboutDataSection />
        ) : muniLoading && !muniData ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3" aria-busy="true">
            <div className="w-8 h-8 border-2 border-teal-700 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm font-medium text-slate-700">
              Consultando dados demográficos do IBGE e rede de cuidado CNES...
            </p>
          </div>
        ) : muniError && !muniData ? (
          <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-6 text-sm text-red-900 space-y-3">
            <p className="font-bold">Não foi possível carregar os dados deste município</p>
            <p>{muniError}</p>
            <button
              type="button"
              onClick={() => fetchMunicipioData(selectedMunicipio)}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-800 text-white hover:bg-red-900 cursor-pointer"
            >
              Tentar novamente
            </button>
          </div>
        ) : muniData ? (
          <>
            {muniLoading && (
              <div className="mb-4 px-4 py-2 bg-teal-50 border border-teal-200 rounded-lg text-xs font-medium text-teal-900">
                Atualizando dados para o município selecionado...
              </div>
            )}

            {activeTab === 'ficha' && (
              <FichaMunicipioSection
                data={muniData}
                onNavigateTab={(tab) => setActiveTab(tab)}
              />
            )}

            {activeTab === 'piramide' && (
              <PyramidSection
                censo2022={muniData.censo2022}
                serieHistorica={muniData.serieHistorica}
              />
            )}

            {activeTab === 'rede' && (
              <NetworkMapSection
                data={muniData}
                ranking={ranking}
                rankingLoading={rankingLoading}
                malhaGeojson={malhaGeojson}
                selectedUf={selectedUf}
                onSelectMunicipio={handleSelectMunicipio}
                onLoadFullStateCnes={handleLoadFullStateCnes}
              />
            )}
          </>
        ) : null}
      </main>

      {/* Rodapé obrigatório em todas as telas */}
      <footer className="bg-white border-t border-slate-200 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <p className="font-medium text-slate-800">
            Informativo. Não substitui atendimento de saúde. Emergência: SAMU 192 · Violação de direitos: Disque 100.
          </p>
          <p className="text-slate-500">
            Fonte: IBGE (Censo 2022, Projeções) e CNES/OpenDataSUS · Nenhum dado pessoal é coletado.
          </p>
        </div>
      </footer>
    </div>
  );
}
