import React from 'react';
import { ArrowRight, Building2, Users } from 'lucide-react';
import type { MunicipioConsolidadoResponse } from '../types';
import { getPressureMeta } from './NetworkMapSection';

interface FichaMunicipioSectionProps {
  data: MunicipioConsolidadoResponse;
  onNavigateTab: (tab: 'piramide' | 'rede' | 'direitos') => void;
}

const fmtNum = (n: number) => n.toLocaleString('pt-BR');
const fmtPct = (n: number) => `${n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const fmtDec = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const FichaMunicipioSection: React.FC<FichaMunicipioSectionProps> = ({ data, onNavigateTab }) => {
  const { municipio: mun, uf, brasil } = data.censo2022;
  const rede = data.redeCuidado;

  let nivelPressao: 'sem_ubs' | 'alta' | 'elevada' | 'moderada' = 'moderada';
  if (rede.ubsAtivas === 0) nivelPressao = 'sem_ubs';
  else if ((rede.idososPorUbs ?? 0) >= 3500) nivelPressao = 'alta';
  else if ((rede.idososPorUbs ?? 0) >= 2000) nivelPressao = 'elevada';
  const pressureMeta = getPressureMeta(nivelPressao);

  const deltaUf60 = mun.pct60Mais - uf.pct60Mais;
  const deltaBr60 = mun.pct60Mais - brasil.pct60Mais;

  return (
    <div className="space-y-6">
      {/* Cabeçalho da Ficha do Município */}
      <section aria-labelledby="titulo-ficha" className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-teal-800">
              Ficha demográfica e rede básica · IBGE Censo 2022 ({mun.codigo})
            </p>
            <h2 id="titulo-ficha" className="text-2xl sm:text-3xl font-bold text-slate-900 mt-0.5">
              {mun.nome}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              População residente total de <strong className="font-mono tabular-nums text-slate-900">{fmtNum(mun.popTotal)}</strong> pessoas, comparada a {uf.nome} e ao Brasil.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('piramide')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Abrir pirâmide etária</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('rede')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Ver mapa e ranking</span>
            </button>
          </div>
        </div>

        {/* 4 KPIs principais em grade uniforme */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="border border-slate-200 rounded-lg p-4">
            <p className="text-xs font-medium text-slate-600">Pessoas com 60 anos ou mais</p>
            <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
              {fmtPct(mun.pct60Mais)}
            </p>
            <p className="text-xs font-mono tabular-nums text-slate-600 mt-1">
              {fmtNum(mun.pop60Mais)} pessoas residentes
            </p>
            <p className="text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100">
              {deltaUf60 >= 0 ? `+${fmtDec(deltaUf60)} p.p.` : `${fmtDec(deltaUf60)} p.p.`} vs {uf.nome} ({fmtPct(uf.pct60Mais)})
            </p>
          </div>

          <div className="border border-slate-200 rounded-lg p-4">
            <p className="text-xs font-medium text-slate-600">Pessoas com 80 anos ou mais</p>
            <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
              {fmtPct(mun.pct80Mais)}
            </p>
            <p className="text-xs font-mono tabular-nums text-slate-600 mt-1">
              {fmtNum(mun.pop80Mais)} pessoas residentes
            </p>
            <p className="text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100">
              Prioridade especial prevista na Lei nº 13.466/2017
            </p>
          </div>

          <div className="border border-slate-200 rounded-lg p-4">
            <p className="text-xs font-medium text-slate-600">Índice de envelhecimento</p>
            <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-teal-800 mt-1.5">
              {fmtDec(mun.indiceEnvelhecimento)}
            </p>
            <p className="text-xs text-slate-600 mt-1">
              pessoas 60+ por 100 jovens (0–14 anos)
            </p>
            <p className="text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100 font-mono tabular-nums">
              UF: {fmtDec(uf.indiceEnvelhecimento)} · Brasil: {fmtDec(brasil.indiceEnvelhecimento)}
            </p>
          </div>

          <div className="border border-slate-200 rounded-lg p-4">
            <p className="text-xs font-medium text-slate-600">Idosos por UBS (pressão)</p>
            <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 mt-1.5">
              {rede.idososPorUbs !== null ? fmtNum(Math.round(rede.idososPorUbs)) : 'Sem UBS'}
            </p>
            <p className={`text-xs font-semibold mt-1 inline-flex items-center gap-1 ${pressureMeta.textClass}`}>
              <span aria-hidden="true">{pressureMeta.symbol}</span>
              <span>{pressureMeta.label}</span>
            </p>
            <p className="text-xs text-slate-500 mt-2 pt-2 border-t border-slate-100">
              {fmtNum(rede.ubsAtivas)} UBS ativas · Indicador de pressão, não de qualidade
            </p>
          </div>
        </div>
      </section>

      {/* Comparativo Territorial e Detalhe 80+ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section aria-labelledby="titulo-comp" className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex items-center gap-2 text-teal-800 text-xs font-medium mb-1">
            <Users className="w-4 h-4" aria-hidden="true" />
            <span>Comparação territorial · Censo 2022</span>
          </div>
          <h3 id="titulo-comp" className="text-lg font-bold text-slate-900">
            Município frente ao Estado e ao País
          </h3>
          <p className="text-xs text-slate-600 mt-1 mb-4">
            Diferença de {deltaBr60 >= 0 ? `+${fmtDec(deltaBr60)}` : fmtDec(deltaBr60)} pontos percentuais na proporção de pessoas com 60+ anos em relação à média nacional ({fmtPct(brasil.pct60Mais)}).
          </p>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <tr>
                  <th scope="col" className="py-2.5 px-3 font-semibold">Território</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold text-right">0–14 anos (%)</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold text-right">60+ anos (%)</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold text-right">80+ anos (%)</th>
                  <th scope="col" className="py-2.5 px-3 font-semibold text-right">Índ. Envelh.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr className="bg-teal-50/40 font-semibold">
                  <th scope="row" className="py-2.5 px-3 text-slate-900">{mun.nome}</th>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">{fmtPct(mun.pct0a14)}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-teal-900">{fmtPct(mun.pct60Mais)}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">{fmtPct(mun.pct80Mais)}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-teal-900">{fmtDec(mun.indiceEnvelhecimento)}</td>
                </tr>
                <tr>
                  <th scope="row" className="py-2.5 px-3 font-medium text-slate-800">{uf.nome} (UF)</th>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{fmtPct(uf.pct0a14)}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">{fmtPct(uf.pct60Mais)}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{fmtPct(uf.pct80Mais)}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">{fmtDec(uf.indiceEnvelhecimento)}</td>
                </tr>
                <tr>
                  <th scope="row" className="py-2.5 px-3 font-medium text-slate-800">Brasil</th>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{fmtPct(brasil.pct0a14)}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">{fmtPct(brasil.pct60Mais)}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">{fmtPct(brasil.pct80Mais)}</td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">{fmtDec(brasil.indiceEnvelhecimento)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-500 mt-2.5">
            Fórmula do índice de envelhecimento: (população de 60+ anos ÷ população de 0 a 14 anos) × 100. Valores acima de 100 indicam mais pessoas idosas que crianças e adolescentes até 14 anos.
          </p>
        </section>

        {/* Detalhe 80+ e Resumo da Rede Local */}
        <section aria-labelledby="titulo-longevidade" className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-teal-800 text-xs font-medium mb-1">
              <Building2 className="w-4 h-4" aria-hidden="true" />
              <span>Longevidade e rede local</span>
            </div>
            <h3 id="titulo-longevidade" className="text-lg font-bold text-slate-900">
              População com 80+ anos por faixa (Censo 2022)
            </h3>

            {mun.detalhe80Mais && mun.detalhe80Mais.length > 0 ? (
              <div className="mt-4 space-y-2.5">
                {mun.detalhe80Mais.map((d) => {
                  const pctOf80 = mun.pop80Mais > 0 ? (d.total / mun.pop80Mais) * 100 : 0;
                  return (
                    <div key={d.faixa}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-slate-800">{d.faixa}</span>
                        <span className="font-mono tabular-nums text-slate-700">
                          {fmtNum(d.total)} ({fmtNum(d.homens)} H · {fmtNum(d.mulheres)} M)
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-teal-700 rounded-full" style={{ width: `${Math.min(pctOf80, 100)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500 mt-3">Desagregação detalhada disponível no Censo 2022.</p>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Precisa de informações sobre BPC, transporte ou proteção contra violência?
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('direitos')}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Guia de direitos
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
