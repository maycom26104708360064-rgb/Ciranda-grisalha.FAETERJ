import React, { useEffect, useMemo, useState } from 'react';
import { Pause, Play, Table as TableIcon, BarChart3 } from 'lucide-react';
import type { PiramideFaixa, ResumoDemografico } from '../types';

interface PyramidSectionProps {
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
}

const fmtNum = (n: number) => n.toLocaleString('pt-BR');
const fmtPct = (n: number) => `${n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

export const PyramidSection: React.FC<PyramidSectionProps> = ({ censo2022, serieHistorica }) => {
  const [selectedYear, setSelectedYear] = useState<number>(2022);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showUfOverlay, setShowUfOverlay] = useState(true);
  const [showBrasilOverlay, setShowBrasilOverlay] = useState(true);
  const [showTable, setShowTable] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(12); // Destaca 60 a 64 anos inicialmente

  const anos = serieHistorica.anosDisponiveis;

  useEffect(() => {
    setSelectedYear(2022);
    setIsPlaying(false);
  }, [censo2022.municipio.codigo]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setSelectedYear((prev) => {
        const idx = anos.indexOf(prev);
        if (idx === -1 || idx === anos.length - 1) return anos[0];
        return anos[idx + 1];
      });
    }, 1500);
    return () => window.clearInterval(timer);
  }, [isPlaying, anos]);

  const activeMun = serieHistorica.municipioPorAno[String(selectedYear)] ?? null;
  const activeUf = serieHistorica.ufPorAno[String(selectedYear)] ?? censo2022.uf;
  const activeBr = serieHistorica.brasilPorAno[String(selectedYear)] ?? censo2022.brasil;

  // Quando o ano selecionado é projeção futura (2030–2060), a série principal passa a ser a UF
  const primarySeries = activeMun ?? activeUf;
  const isProjectionOnly = !activeMun;

  const maxPct = useMemo(() => {
    let maxVal = 5;
    const scan = (r: ResumoDemografico | null) => {
      if (!r) return;
      for (const f of r.faixas) {
        if (f.pctHomens > maxVal) maxVal = f.pctHomens;
        if (f.pctMulheres > maxVal) maxVal = f.pctMulheres;
      }
    };
    scan(primarySeries);
    if (showUfOverlay) scan(activeUf);
    if (showBrasilOverlay) scan(activeBr);
    return Math.ceil(maxVal + 0.5);
  }, [primarySeries, activeUf, activeBr, showUfOverlay, showBrasilOverlay]);

  // Ordem visual da pirâmide: do topo (80 anos ou mais) até a base (0 a 4 anos)
  const reversedIndices = useMemo(() => {
    const arr: number[] = [];
    for (let i = primarySeries.faixas.length - 1; i >= 0; i--) arr.push(i);
    return arr;
  }, [primarySeries.faixas.length]);

  const activeRowMun: PiramideFaixa | null = activeMun?.faixas[activeIndex] ?? null;
  const activeRowUf: PiramideFaixa = activeUf.faixas[activeIndex];
  const activeRowBr: PiramideFaixa = activeBr.faixas[activeIndex];

  const handleRowKeyDown = (e: React.KeyboardEvent, visualPos: number, faixaIdx: number) => {
    if (e.key === 'ArrowDown' && visualPos < reversedIndices.length - 1) {
      e.preventDefault();
      const nextIdx = reversedIndices[visualPos + 1];
      setActiveIndex(nextIdx);
      const nextEl = document.getElementById(`pyramid-row-${nextIdx}`);
      nextEl?.focus();
    } else if (e.key === 'ArrowUp' && visualPos > 0) {
      e.preventDefault();
      const prevIdx = reversedIndices[visualPos - 1];
      setActiveIndex(prevIdx);
      const prevEl = document.getElementById(`pyramid-row-${prevIdx}`);
      prevEl?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setActiveIndex(faixaIdx);
    }
  };

  return (
    <section aria-labelledby="titulo-piramide" className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-teal-800 mb-1">
            Estrutura etária comparativa · {primarySeries.fonte}
          </p>
          <h2 id="titulo-piramide" className="text-xl sm:text-2xl font-bold text-slate-900">
            Pirâmide Etária: {isProjectionOnly ? `${activeUf.nome} e Brasil (${selectedYear})` : `${censo2022.municipio.nome} (${selectedYear})`}
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Proporção da população por sexo e faixa etária quinquenal. Barras à esquerda representam homens e à direita, mulheres, permitindo comparar o ritmo de envelhecimento territorial.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            aria-pressed={showTable}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {showTable ? <BarChart3 className="w-4 h-4 text-teal-700" /> : <TableIcon className="w-4 h-4 text-teal-700" />}
            {showTable ? 'Ver gráfico de pirâmide' : 'Ver tabela alternativa (IBGE)'}
          </button>
        </div>
      </div>

      {/* Controles da Linha do Tempo (2000 -> 2060) + Sobreposições */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 py-4 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Linha do tempo de censos e projeções">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            aria-label={isPlaying ? 'Pausar animação da pirâmide etária' : 'Reproduzir animação de 2000 a 2060'}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isPlaying ? 'Pausar' : 'Animar 2000–2060'}
          </button>

          <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {anos.map((ano) => {
              const isFuture = ano >= 2030;
              const active = selectedYear === ano;
              return (
                <button
                  key={ano}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setSelectedYear(ano);
                  }}
                  aria-pressed={active}
                  className={`px-2.5 py-1 text-xs font-mono tabular-nums rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title={isFuture ? `${ano} (Projeção IBGE para UF e Brasil)` : `${ano} (Censo Demográfico IBGE)`}
                >
                  {ano}
                  {isFuture ? '*' : ''}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
          {!isProjectionOnly && (
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showUfOverlay}
                onChange={(e) => setShowUfOverlay(e.target.checked)}
                className="w-4 h-4 accent-slate-800 rounded"
              />
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3.5 h-0.5 border-t-2 border-dashed border-slate-800 inline-block" aria-hidden="true" />
                Comparar com {activeUf.nome} (UF)
              </span>
            </label>
          )}
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showBrasilOverlay}
              onChange={(e) => setShowBrasilOverlay(e.target.checked)}
              className="w-4 h-4 accent-amber-600 rounded"
            />
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-2.5 h-2.5 rounded-full border-2 border-amber-600 bg-white inline-block" aria-hidden="true" />
              Comparar com Brasil
            </span>
          </label>
        </div>
      </div>

      {isProjectionOnly && (
        <div className="mt-4 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
          <strong>Nota metodológica ({selectedYear}):</strong> O IBGE publica projeções populacionais por sexo e idade apenas para Unidades da Federação e Brasil (SIDRA 7358). Para os Censos 2000, 2010 e 2022, a visualização inclui os dados municipais exatos.
        </div>
      )}

      {!showTable ? (
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Gráfico Pirâmide */}
          <div className="lg:col-span-8">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-2 px-1">
              <span className="text-blue-800">Homens (% do total)</span>
              <span className="text-slate-500 font-normal">Faixa etária</span>
              <span className="text-rose-800">Mulheres (% do total)</span>
            </div>

            <div
              role="list"
              aria-label={`Pirâmide etária de ${primarySeries.nome} em ${selectedYear}. Use as setas para cima e para baixo para inspecionar cada faixa etária.`}
              className="space-y-1"
            >
              {reversedIndices.map((idx, visualPos) => {
                const row = primarySeries.faixas[idx];
                const ufRow = activeUf.faixas[idx];
                const brRow = activeBr.faixas[idx];
                const isSelected = activeIndex === idx;
                const isSenior = idx >= 12; // 60+

                const leftPct = Math.min((row.pctHomens / maxPct) * 100, 100);
                const rightPct = Math.min((row.pctMulheres / maxPct) * 100, 100);
                const ufLeftPct = Math.min((ufRow.pctHomens / maxPct) * 100, 100);
                const ufRightPct = Math.min((ufRow.pctMulheres / maxPct) * 100, 100);
                const brLeftPct = Math.min((brRow.pctHomens / maxPct) * 100, 100);
                const brRightPct = Math.min((brRow.pctMulheres / maxPct) * 100, 100);

                return (
                  <div
                    key={row.faixa}
                    id={`pyramid-row-${idx}`}
                    role="listitem"
                    tabIndex={0}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onFocus={() => setActiveIndex(idx)}
                    onClick={() => setActiveIndex(idx)}
                    onKeyDown={(e) => handleRowKeyDown(e, visualPos, idx)}
                    aria-label={`${row.faixa}: Homens ${fmtPct(row.pctHomens)} (${fmtNum(row.homens)} pessoas), Mulheres ${fmtPct(row.pctMulheres)} (${fmtNum(row.mulheres)} pessoas)`}
                    className={`grid grid-cols-[1fr_92px_1fr] sm:grid-cols-[1fr_116px_1fr] items-center gap-2 py-1 px-1.5 rounded-md cursor-pointer transition-colors ${
                      isSelected ? 'bg-teal-50/80 ring-1 ring-teal-700/30' : 'hover:bg-slate-50'
                    }`}
                  >
                    {/* Lado Esquerdo: Homens */}
                    <div className="relative h-5 bg-slate-100/80 rounded-l overflow-hidden flex justify-end items-center">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isSenior ? 'bg-blue-700' : 'bg-blue-600/75'
                        }`}
                        style={{ width: `${leftPct}%` }}
                      />
                      {!isProjectionOnly && showUfOverlay && (
                        <div
                          className="absolute top-0 bottom-0 right-0 border-l-2 border-dashed border-slate-900/80 pointer-events-none"
                          style={{ width: `${ufLeftPct}%` }}
                        />
                      )}
                      {showBrasilOverlay && (
                        <div
                          className="absolute top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white border-2 border-amber-600 pointer-events-none"
                          style={{ right: `calc(${brLeftPct}% - 4px)` }}
                        />
                      )}
                    </div>

                    {/* Rótulo Central da Faixa Etária */}
                    <div
                      className={`text-center text-[11px] sm:text-xs font-mono tabular-nums truncate ${
                        isSenior ? 'font-semibold text-slate-900' : 'text-slate-600'
                      }`}
                    >
                      {row.faixa.replace(' anos', '').replace(' ou mais', '+')}
                    </div>

                    {/* Lado Direito: Mulheres */}
                    <div className="relative h-5 bg-slate-100/80 rounded-r overflow-hidden flex justify-start items-center">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isSenior ? 'bg-rose-700' : 'bg-rose-600/75'
                        }`}
                        style={{ width: `${rightPct}%` }}
                      />
                      {!isProjectionOnly && showUfOverlay && (
                        <div
                          className="absolute top-0 bottom-0 left-0 border-r-2 border-dashed border-slate-900/80 pointer-events-none"
                          style={{ width: `${ufRightPct}%` }}
                        />
                      )}
                      {showBrasilOverlay && (
                        <div
                          className="absolute top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-white border-2 border-amber-600 pointer-events-none"
                          style={{ left: `calc(${brRightPct}% - 4px)` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Escala inferior */}
            <div className="grid grid-cols-[1fr_92px_1fr] sm:grid-cols-[1fr_116px_1fr] gap-2 mt-2 px-1.5 text-[11px] font-mono tabular-nums text-slate-500">
              <div className="flex justify-between">
                <span>{maxPct}%</span>
                <span>{(maxPct / 2).toFixed(1)}%</span>
                <span>0%</span>
              </div>
              <div className="text-center font-sans text-slate-400">60+ destacado</div>
              <div className="flex justify-between">
                <span>0%</span>
                <span>{(maxPct / 2).toFixed(1)}%</span>
                <span>{maxPct}%</span>
              </div>
            </div>
          </div>

          {/* Painel de Leitura Detalhada da Faixa Selecionada */}
          <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5" aria-live="polite">
            <p className="text-xs font-medium text-slate-500">Faixa etária selecionada · {selectedYear}</p>
            <h3 className="text-lg font-bold text-slate-900 mt-0.5">{activeRowUf.faixa}</h3>

            <div className="mt-4 space-y-4 divide-y divide-slate-200">
              {activeRowMun && (
                <div className="pt-1">
                  <p className="text-xs font-semibold text-teal-800">{censo2022.municipio.nome} (Município)</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500 block">Homens</span>
                      <span className="font-mono tabular-nums font-semibold text-blue-800">
                        {fmtNum(activeRowMun.homens)} ({fmtPct(activeRowMun.pctHomens)})
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Mulheres</span>
                      <span className="font-mono tabular-nums font-semibold text-rose-800">
                        {fmtNum(activeRowMun.mulheres)} ({fmtPct(activeRowMun.pctMulheres)})
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 font-mono tabular-nums">
                    Total na faixa: {fmtNum(activeRowMun.total)} pessoas
                  </p>
                </div>
              )}

              <div className="pt-3">
                <p className="text-xs font-semibold text-slate-800">{activeUf.nome} (UF)</p>
                <div className="mt-1.5 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-500 block">Homens</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {fmtPct(activeRowUf.pctHomens)} ({fmtNum(activeRowUf.homens)})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Mulheres</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {fmtPct(activeRowUf.pctMulheres)} ({fmtNum(activeRowUf.mulheres)})
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3">
                <p className="text-xs font-semibold text-amber-800">Brasil (Nacional)</p>
                <div className="mt-1.5 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-slate-500 block">Homens</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {fmtPct(activeRowBr.pctHomens)} ({fmtNum(activeRowBr.homens)})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Mulheres</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {fmtPct(activeRowBr.pctMulheres)} ({fmtNum(activeRowBr.mulheres)})
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 text-xs text-slate-600 space-y-1">
                <div className="flex justify-between">
                  <span>Proporção 60+ ({primarySeries.nome})</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">{fmtPct(primarySeries.pct60Mais)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Proporção 60+ ({activeUf.nome})</span>
                  <span className="font-mono tabular-nums font-medium text-slate-800">{fmtPct(activeUf.pct60Mais)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Proporção 60+ (Brasil)</span>
                  <span className="font-mono tabular-nums font-medium text-slate-800">{fmtPct(activeBr.pct60Mais)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Tabela Alternativa Acessível e Auditável contra o IBGE */
        <div className="mt-5 overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <caption className="sr-only">
              Tabela populacional por faixa etária e sexo comparando {primarySeries.nome}, {activeUf.nome} e Brasil em {selectedYear}
            </caption>
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
              <tr>
                <th scope="col" className="py-2.5 px-3 font-semibold">Faixa etária</th>
                {!isProjectionOnly && (
                  <>
                    <th scope="col" className="py-2.5 px-3 font-semibold text-right">Mun. Homens</th>
                    <th scope="col" className="py-2.5 px-3 font-semibold text-right">Mun. Mulheres</th>
                    <th scope="col" className="py-2.5 px-3 font-semibold text-right">Mun. Total (%)</th>
                  </>
                )}
                <th scope="col" className="py-2.5 px-3 font-semibold text-right">UF Total (%)</th>
                <th scope="col" className="py-2.5 px-3 font-semibold text-right">Brasil Total (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reversedIndices.map((idx) => {
                const munR = activeMun?.faixas[idx];
                const ufR = activeUf.faixas[idx];
                const brR = activeBr.faixas[idx];
                const isSenior = idx >= 12;
                return (
                  <tr key={ufR.faixa} className={isSenior ? 'bg-teal-50/40' : 'hover:bg-slate-50'}>
                    <th scope="row" className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap">
                      {ufR.faixa}
                    </th>
                    {!isProjectionOnly && munR && (
                      <>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-blue-900">
                          {fmtNum(munR.homens)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-rose-900">
                          {fmtNum(munR.mulheres)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 font-medium">
                          {fmtNum(munR.total)} ({fmtPct(munR.pctHomens + munR.pctMulheres)})
                        </td>
                      </>
                    )}
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {fmtNum(ufR.total)} ({fmtPct(ufR.pctHomens + ufR.pctMulheres)})
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700">
                      {fmtNum(brR.total)} ({fmtPct(brR.pctHomens + brR.pctMulheres)})
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
