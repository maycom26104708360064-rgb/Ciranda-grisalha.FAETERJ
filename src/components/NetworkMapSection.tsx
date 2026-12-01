import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { AlertTriangle, Building2, MapPin, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import type { MunicipioConsolidadoResponse, RankingResponse, UnidadeSaude } from '../types';

interface NetworkMapSectionProps {
  data: MunicipioConsolidadoResponse;
  ranking: RankingResponse | null;
  rankingLoading: boolean;
  malhaGeojson: any | null;
  selectedUf: number;
  onSelectMunicipio: (codigoIbge: string) => void;
  onLoadFullStateCnes: () => Promise<void>;
}

const fmtNum = (n: number) => n.toLocaleString('pt-BR');
const fmtDec = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function getPressureMeta(nivel: string): {
  label: string;
  symbol: string;
  textClass: string;
  bgClass: string;
  mapColor: string;
} {
  switch (nivel) {
    case 'sem_ubs':
      return {
        label: 'Sem UBS cadastrada',
        symbol: '■',
        textClass: 'text-rose-900',
        bgClass: 'bg-rose-50 border-rose-200',
        mapColor: '#9f1239',
      };
    case 'alta':
      return {
        label: 'Alta pressão (≥ 3.500/UBS)',
        symbol: '▲',
        textClass: 'text-red-800',
        bgClass: 'bg-red-50 border-red-200',
        mapColor: '#dc2626',
      };
    case 'elevada':
      return {
        label: 'Pressão elevada (2.000–3.499)',
        symbol: '◆',
        textClass: 'text-amber-900',
        bgClass: 'bg-amber-50 border-amber-200',
        mapColor: '#d97706',
      };
    case 'moderada':
      return {
        label: 'Pressão moderada (< 2.000)',
        symbol: '●',
        textClass: 'text-teal-900',
        bgClass: 'bg-teal-50 border-teal-200',
        mapColor: '#0f766e',
      };
    default:
      return {
        label: 'Aguardando carga CNES',
        symbol: '○',
        textClass: 'text-slate-700',
        bgClass: 'bg-slate-50 border-slate-200',
        mapColor: '#94a3b8',
      };
  }
}

export const NetworkMapSection: React.FC<NetworkMapSectionProps> = ({
  data,
  ranking,
  rankingLoading,
  malhaGeojson,
  selectedUf,
  onSelectMunicipio,
  onLoadFullStateCnes,
}) => {
  const [mapMode, setMapMode] = useState<'estado' | 'unidades'>('estado');
  const [rankingSearch, setRankingSearch] = useState('');
  const [rankingSort, setRankingSort] = useState<'pressao' | 'pct60' | 'envelhecimento' | 'nome'>('pressao');
  const [unitFilter, setUnitFilter] = useState<'todas' | 'ubs' | 'complementar'>('todas');
  const [unitSearch, setUnitSearch] = useState('');
  const [loadingStateCnes, setLoadingStateCnes] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const munInfo = data.censo2022.municipio;
  const rede = data.redeCuidado;

  const geocodedUnits = useMemo(
    () => rede.unidades.filter((u) => typeof u.latitude === 'number' && typeof u.longitude === 'number'),
    [rede.unidades]
  );

  // Inicializa o mapa Leaflet uma vez
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [-22.5, -42.6],
      zoom: 7,
      scrollWheelZoom: false,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap · Malhas IBGE',
      maxZoom: 18,
    }).addTo(map);
    const layerGroup = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    layerGroupRef.current = layerGroup;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Atualiza camadas do mapa conforme modo (estadual coroplético vs unidades do município)
  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();

    if (mapMode === 'estado' && malhaGeojson?.features?.length) {
      const byCode = new Map((ranking?.municipios || []).map((m) => [m.codigo_ibge, m]));
      const useCnesScale = ranking?.disponivelCnesEstadual;

      const geoLayer = L.geoJSON(malhaGeojson, {
        style: (feature) => {
          const cod = String(feature?.properties?.codarea || '');
          const m = byCode.get(cod);
          const isCurrent = cod === data.codigo_ibge;

          let fillColor = '#cbd5e1';
          if (m) {
            if (useCnesScale) {
              fillColor = getPressureMeta(m.nivel_pressao).mapColor;
            } else {
              // Escala por % 60+ quando CNES estadual ainda não foi carregado
              if (m.pct_60_mais >= 20) fillColor = '#b91c1c';
              else if (m.pct_60_mais >= 16) fillColor = '#d97706';
              else fillColor = '#0f766e';
            }
          }

          return {
            fillColor,
            weight: isCurrent ? 3 : 1,
            opacity: 1,
            color: isCurrent ? '#0f172a' : '#ffffff',
            fillOpacity: isCurrent ? 0.88 : 0.72,
          };
        },
        onEachFeature: (feature, layer) => {
          const cod = String(feature?.properties?.codarea || '');
          const m = byCode.get(cod);
          if (m) {
            const meta = getPressureMeta(m.nivel_pressao);
            const pressaoTxt =
              m.idosos_por_ubs !== null
                ? `${fmtNum(Math.round(m.idosos_por_ubs))} idosos/UBS (${meta.label})`
                : useCnesScale
                  ? 'Sem UBS cadastrada no CNES'
                  : 'Clique para consultar UBS';
            layer.bindTooltip(
              `<div style="font-size:12px;line-height:1.4">
                <strong>${m.nome}</strong><br/>
                60+ anos: ${m.pct_60_mais.toLocaleString('pt-BR')}% (${fmtNum(m.pop_60_mais)})<br/>
                Índice envelhecimento: ${fmtDec(m.indice_envelhecimento)}<br/>
                ${pressaoTxt}
              </div>`,
              { sticky: true }
            );
          }
          layer.on('click', () => {
            if (/^\d{7}$/.test(cod)) {
              onSelectMunicipio(cod);
            }
          });
        },
      });

      geoLayer.addTo(group);
      const bounds = geoLayer.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [16, 16] });
      }
    } else if (mapMode === 'unidades') {
      const boundsPoints: [number, number][] = [];
      for (const u of geocodedUnits) {
        if (u.latitude === null || u.longitude === null) continue;
        const isUbs = u.codigo_tipo_unidade === 1 || u.codigo_tipo_unidade === 2;
        const color = isUbs ? '#0f766e' : '#7c3aed';
        const marker = L.circleMarker([u.latitude, u.longitude], {
          radius: 7,
          fillColor: color,
          color: '#ffffff',
          weight: 2,
          opacity: 1,
          fillOpacity: 0.9,
        });
        marker.bindPopup(
          `<div style="font-size:12px;max-width:240px;line-height:1.45">
            <strong>${u.nome_fantasia}</strong><br/>
            <span>${u.tipo_descricao}</span><br/>
            ${u.endereco ? `<span>${u.endereco}${u.bairro ? ` · ${u.bairro}` : ''}</span><br/>` : ''}
            ${u.telefone ? `<span>Tel: ${u.telefone}</span><br/>` : ''}
            <span style="color:#64748b">CNES ${u.codigo_cnes}</span>
          </div>`
        );
        marker.addTo(group);
        boundsPoints.push([u.latitude, u.longitude]);
      }

      if (boundsPoints.length > 0) {
        map.fitBounds(L.latLngBounds(boundsPoints), { padding: [28, 28], maxZoom: 14 });
      } else if (malhaGeojson?.features?.length) {
        // Centraliza no polígono do município mesmo sem pontos
        const munFeat = malhaGeojson.features.find(
          (f: any) => String(f?.properties?.codarea) === data.codigo_ibge
        );
        if (munFeat) {
          const l = L.geoJSON(munFeat, { style: { color: '#0f766e', weight: 2, fillOpacity: 0.1 } }).addTo(group);
          map.fitBounds(l.getBounds(), { padding: [24, 24] });
        }
      }
    }
  }, [mapMode, malhaGeojson, ranking, data.codigo_ibge, geocodedUnits, onSelectMunicipio]);

  const filteredRanking = useMemo(() => {
    if (!ranking) return [];
    const q = rankingSearch.trim().toLowerCase();
    const list = ranking.municipios.filter((m) => !q || m.nome.toLowerCase().includes(q));
    return [...list].sort((a, b) => {
      if (rankingSort === 'nome') return a.nome.localeCompare(b.nome, 'pt-BR');
      if (rankingSort === 'pct60') return b.pct_60_mais - a.pct_60_mais;
      if (rankingSort === 'envelhecimento') return b.indice_envelhecimento - a.indice_envelhecimento;
      // Padrão: maior pressão primeiro
      if (a.nivel_pressao === 'sem_ubs' && b.nivel_pressao !== 'sem_ubs') return -1;
      if (b.nivel_pressao === 'sem_ubs' && a.nivel_pressao !== 'sem_ubs') return 1;
      return (b.idosos_por_ubs ?? -1) - (a.idosos_por_ubs ?? -1) || b.pct_60_mais - a.pct_60_mais;
    });
  }, [ranking, rankingSearch, rankingSort]);

  const filteredUnits = useMemo(() => {
    const q = unitSearch.trim().toLowerCase();
    return rede.unidades.filter((u: UnidadeSaude) => {
      const isUbs = u.codigo_tipo_unidade === 1 || u.codigo_tipo_unidade === 2;
      if (unitFilter === 'ubs' && !isUbs) return false;
      if (unitFilter === 'complementar' && isUbs) return false;
      if (!q) return true;
      return (
        u.nome_fantasia.toLowerCase().includes(q) ||
        u.bairro.toLowerCase().includes(q) ||
        u.tipo_descricao.toLowerCase().includes(q)
      );
    });
  }, [rede.unidades, unitFilter, unitSearch]);

  const handleLoadState = async () => {
    setLoadingStateCnes(true);
    try {
      await onLoadFullStateCnes();
    } finally {
      setLoadingStateCnes(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Aviso metodológico obrigatório */}
      <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-sm text-amber-950">
          <p className="font-semibold">Como interpretar o indicador "Idosos por UBS"</p>
          <p className="text-amber-900 mt-0.5 leading-relaxed">
            A razão <strong>pessoas com 60+ anos por Unidade Básica de Saúde</strong> mede exclusivamente a{' '}
            <strong>pressão quantitativa potencial</strong> sobre a Atenção Primária (demanda demográfica frente à quantidade de estabelecimentos CNES tipos 1 e 2). Ela{' '}
            <strong>não mede a qualidade do atendimento</strong>, o número de equipes de Saúde da Família nem a capacidade instalada de leitos.
          </p>
        </div>
      </div>

      {/* Mapa Leaflet + Controles */}
      <section aria-labelledby="titulo-mapa" className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-teal-800">
              Malhas IBGE v3 · CNES OpenDataSUS
            </p>
            <h2 id="titulo-mapa" className="text-xl font-bold text-slate-900 mt-0.5">
              Mapa Territorial da Rede e Pressão
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg" role="group" aria-label="Modo do mapa">
              <button
                type="button"
                onClick={() => setMapMode('estado')}
                aria-pressed={mapMode === 'estado'}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mapMode === 'estado' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mapa estadual
              </button>
              <button
                type="button"
                onClick={() => setMapMode('unidades')}
                aria-pressed={mapMode === 'unidades'}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mapMode === 'unidades' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Unidades de {munInfo.nome} ({geocodedUnits.length} no mapa)
              </button>
            </div>

            {ranking && !ranking.disponivelCnesEstadual && selectedUf !== 33 && (
              <button
                type="button"
                onClick={handleLoadState}
                disabled={loadingStateCnes}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingStateCnes ? 'animate-spin' : ''}`} />
                {loadingStateCnes ? 'Carregando UBS do estado...' : 'Carregar UBS de todo o estado (CNES)'}
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8">
            <div
              ref={mapContainerRef}
              className="w-full h-[380px] sm:h-[440px] rounded-lg border border-slate-200 bg-slate-100"
              aria-label="Mapa interativo de municípios e unidades de saúde. Use a tabela de ranking abaixo como alternativa completa por teclado."
            />
          </div>

          {/* Legenda acessível (cor + símbolo + texto) e Resumo do Município no Mapa */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
              <h3 className="text-sm font-bold text-slate-900 mb-3">
                {mapMode === 'estado'
                  ? ranking?.disponivelCnesEstadual
                    ? 'Legenda: Pressão na Atenção Básica'
                    : 'Legenda: Proporção 60+ (Censo 2022)'
                  : `Estabelecimentos em ${munInfo.nome}`}
              </h3>

              {mapMode === 'estado' ? (
                ranking?.disponivelCnesEstadual ? (
                  <ul className="space-y-2 text-xs text-slate-700">
                    {(['sem_ubs', 'alta', 'elevada', 'moderada'] as const).map((tier) => {
                      const meta = getPressureMeta(tier);
                      return (
                        <li key={tier} className="flex items-center gap-2.5">
                          <span
                            className="w-4 h-4 rounded-xs inline-flex items-center justify-center text-[10px] text-white font-bold shrink-0"
                            style={{ backgroundColor: meta.mapColor }}
                            aria-hidden="true"
                          >
                            {meta.symbol}
                          </span>
                          <span>{meta.label}</span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="space-y-2 text-xs text-slate-700">
                    <div className="flex items-center gap-2">
                      <span className="w-4 h-4 rounded-xs bg-red-700 shrink-0" aria-hidden="true" />
                      <span>20% ou mais de pessoas com 60+</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-4 h-4 rounded-xs bg-amber-600 shrink-0" aria-hidden="true" />
                      <span>16% a 19,9% com 60+</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-4 h-4 rounded-xs bg-teal-700 shrink-0" aria-hidden="true" />
                      <span>Abaixo de 16% com 60+</span>
                    </div>
                    <p className="text-slate-500 pt-1">
                      Nota: `data/unidades.json` cobre integralmente os 92 municípios do RJ. Para este estado, clique em "Carregar UBS de todo o estado" para gerar o mapa de pressão completo.
                    </p>
                  </div>
                )
              ) : (
                <ul className="space-y-2.5 text-xs text-slate-700">
                  <li className="flex items-center gap-2">
                    <span className="w-3.5 h-3.5 rounded-full bg-teal-700 border-2 border-white shadow-xs shrink-0" aria-hidden="true" />
                    <span>UBS / Posto de Saúde (CNES tipos 1 e 2)</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <span className="w-3.5 h-3.5 rounded-full bg-violet-600 border-2 border-white shadow-xs shrink-0" aria-hidden="true" />
                    <span>CAPS / Atenção Domiciliar (tipos 70 e 77)</span>
                  </li>
                  <li className="pt-2 border-t border-slate-200 text-slate-600">
                    {rede.unidades.length - geocodedUnits.length > 0
                      ? `${rede.unidades.length - geocodedUnits.length} unidade(s) sem latitude/longitude no CNES constam na lista abaixo.`
                      : 'Todas as unidades listadas possuem coordenadas no CNES.'}
                  </li>
                </ul>
              )}
            </div>

            <div className="border border-slate-200 rounded-lg p-4">
              <p className="text-xs text-slate-500">Município em foco</p>
              <p className="text-base font-bold text-slate-900 mt-0.5">{munInfo.nome}</p>
              <dl className="mt-3 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <dt className="text-slate-600">Pessoas 60+ anos</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900">{fmtNum(munInfo.pop60Mais)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">UBS ativas (tipos 1 e 2)</dt>
                  <dd className="font-mono tabular-nums font-semibold text-slate-900">{fmtNum(rede.ubsAtivas)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">Idosos por UBS</dt>
                  <dd className="font-mono tabular-nums font-bold text-teal-800">
                    {rede.idososPorUbs !== null ? fmtDec(rede.idososPorUbs) : 'Sem UBS cadastrada'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-600">CAPS / Atenção Domiciliar</dt>
                  <dd className="font-mono tabular-nums font-medium text-slate-700">{fmtNum(rede.unidadesComplementares)}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* Ranking Estadual */}
      <section aria-labelledby="titulo-ranking" className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-teal-800">
              Alternativa acessível ao mapa · Clique em um município para abrir sua ficha
            </p>
            <h2 id="titulo-ranking" className="text-xl font-bold text-slate-900 mt-0.5">
              Ranking Estadual de Envelhecimento e Pressão na Atenção Básica
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <label htmlFor="ranking-search" className="sr-only">Filtrar municípios no ranking</label>
              <input
                id="ranking-search"
                type="search"
                value={rankingSearch}
                onChange={(e) => setRankingSearch(e.target.value)}
                placeholder="Filtrar município..."
                className="pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 w-48"
              />
            </div>

            <label htmlFor="ranking-sort" className="sr-only">Ordenar ranking por</label>
            <select
              id="ranking-sort"
              value={rankingSort}
              onChange={(e) => setRankingSort(e.target.value as any)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 font-medium"
            >
              <option value="pressao">Maior pressão (Idosos/UBS)</option>
              <option value="pct60">Maior % 60+ anos</option>
              <option value="envelhecimento">Maior índice de envelhecimento</option>
              <option value="nome">Ordem alfabética (A–Z)</option>
            </select>
          </div>
        </div>

        {rankingLoading ? (
          <div className="py-10 text-center text-sm text-slate-500">Carregando indicadores estaduais do IBGE...</div>
        ) : filteredRanking.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Nenhum município encontrado para "{rankingSearch}".
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto max-h-[420px] border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700 sticky top-0 z-10">
                <tr>
                  <th scope="col" className="py-2.5 px-3 font-semibold">#</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold">Município</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold text-right">Pop. 60+</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold text-right">% 60+</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold text-right">Índ. Envelh.</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold text-right">UBS ativas</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold text-right">Idosos / UBS</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold">Classificação de pressão</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRanking.map((m, i) => {
                  const meta = getPressureMeta(m.nivel_pressao);
                  const isCurrent = m.codigo_ibge === data.codigo_ibge;
                  return (
                    <tr
                      key={m.codigo_ibge}
                      className={isCurrent ? 'bg-teal-50/70 font-medium' : 'hover:bg-slate-50'}
                    >
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-500">{i + 1}</td>
                      <td className="py-2 px-3">
                        <button
                          type="button"
                          onClick={() => onSelectMunicipio(m.codigo_ibge)}
                          className="text-left text-teal-800 hover:underline font-semibold cursor-pointer"
                        >
                          {m.nome}
                        </button>
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">{fmtNum(m.pop_60_mais)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">{m.pct_60_mais.toLocaleString('pt-BR')}%</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">{fmtDec(m.indice_envelhecimento)}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                        {m.ubs_ativas !== null ? fmtNum(m.ubs_ativas) : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {m.idosos_por_ubs !== null ? fmtNum(Math.round(m.idosos_por_ubs)) : '—'}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${meta.textClass}`}>
                          <span aria-hidden="true">{meta.symbol}</span>
                          <span>{meta.label}</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Lista de Unidades do Município */}
      <section aria-labelledby="titulo-unidades" className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-teal-800">
              Fonte: {rede.fonte} · {rede.coletado_em}
            </p>
            <h2 id="titulo-unidades" className="text-xl font-bold text-slate-900 mt-0.5">
              Rede de Cuidado em {munInfo.nome} ({rede.unidades.length} estabelecimentos)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg" role="group" aria-label="Filtrar tipo de unidade">
              <button
                type="button"
                onClick={() => setUnitFilter('todas')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  unitFilter === 'todas' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Todas ({rede.unidades.length})
              </button>
              <button
                type="button"
                onClick={() => setUnitFilter('ubs')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  unitFilter === 'ubs' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                UBS / Postos ({rede.ubsAtivas})
              </button>
              <button
                type="button"
                onClick={() => setUnitFilter('complementar')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                  unitFilter === 'complementar' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                CAPS / Home Care ({rede.unidadesComplementares})
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <label htmlFor="unit-search" className="sr-only">Buscar unidade por nome ou bairro</label>
              <input
                id="unit-search"
                type="search"
                value={unitSearch}
                onChange={(e) => setUnitSearch(e.target.value)}
                placeholder="Nome ou bairro..."
                className="pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 w-44"
              />
            </div>
          </div>
        </div>

        {filteredUnits.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-600 flex flex-col items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-slate-400" aria-hidden="true" />
            <p>
              Nenhuma unidade encontrada com esse filtro em {munInfo.nome}.
            </p>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredUnits.map((u) => {
              const hasGeo = typeof u.latitude === 'number' && typeof u.longitude === 'number';
              return (
                <article
                  key={u.codigo_cnes}
                  className="border border-slate-200 rounded-lg p-4 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">{u.nome_fantasia}</h3>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                      CNES {u.codigo_cnes}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-teal-800 mt-0.5 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{u.tipo_descricao}</span>
                  </p>
                  <p className="text-xs text-slate-600 mt-2">
                    {u.endereco || 'Endereço não informado no CNES'}
                    {u.bairro ? ` · Bairro ${u.bairro}` : ''}
                    {u.cep ? ` · CEP ${u.cep}` : ''}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    {u.telefone && <span>Tel: {u.telefone}</span>}
                    {u.turno && <span>{u.turno}</span>}
                    <span className="inline-flex items-center gap-1 text-slate-600">
                      <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {hasGeo ? 'Georreferenciada no mapa' : 'Sem localização no mapa (CNES)'}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
