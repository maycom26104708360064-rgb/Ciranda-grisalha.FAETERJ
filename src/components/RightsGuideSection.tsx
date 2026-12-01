import React from 'react';
import { ExternalLink, Phone, ShieldCheck } from 'lucide-react';
import type { DireitosResponse } from '../types';

interface RightsGuideSectionProps {
  direitos: DireitosResponse | null;
  loading: boolean;
}

export const RightsGuideSection: React.FC<RightsGuideSectionProps> = ({ direitos, loading }) => {
  if (loading || !direitos) {
    return (
      <section className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
        Carregando guia de direitos da pessoa idosa...
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho e nota de linguagem não etarista */}
      <section aria-labelledby="titulo-direitos" className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-teal-800">
              Fontes oficiais · Revisado em {direitos.revisao.data_revisao}
            </p>
            <h2 id="titulo-direitos" className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
              Guia de Direitos e Rede de Proteção da Pessoa Idosa
            </h2>
            <p className="text-sm text-slate-600 mt-1.5 max-w-3xl leading-relaxed">
              {direitos.revisao.nota_linguagem}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 shrink-0">
            <ShieldCheck className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <span>Estatuto da Pessoa Idosa · Lei nº 10.741/2003</span>
          </div>
        </div>

        {/* Canais de Proteção e Denúncia — destaque para Disque 100 */}
        <div className="mt-5">
          <h3 className="text-base font-bold text-slate-900 mb-3">
            Canais imediatos de proteção e denúncia de violência
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {direitos.canais_protecao.map((canal) => {
              const isDisque100 = canal.id === 'disque-100';
              return (
                <article
                  key={canal.id}
                  className={`rounded-xl border p-4 sm:p-5 flex flex-col justify-between ${
                    isDisque100
                      ? 'bg-rose-50/60 border-rose-200'
                      : 'bg-slate-50/70 border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">{canal.disponibilidade}</span>
                      <Phone
                        className={`w-4 h-4 shrink-0 ${isDisque100 ? 'text-rose-700' : 'text-teal-700'}`}
                        aria-hidden="true"
                      />
                    </div>
                    <h4 className="text-base font-bold text-slate-900 mt-1.5">{canal.nome}</h4>
                    <p
                      className={`text-2xl font-bold font-mono tabular-nums mt-2 ${
                        isDisque100 ? 'text-rose-800' : 'text-teal-800'
                      }`}
                    >
                      {canal.telefone}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-700 mt-2 leading-relaxed">
                      {canal.atendimento}
                    </p>
                    <p className="text-xs text-slate-600 mt-2">{canal.outros_canais}</p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-200/80 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600 truncate">{canal.fonte}</span>
                    <a
                      href={canal.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-teal-800 hover:underline whitespace-nowrap shrink-0"
                    >
                      Site oficial
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Benefícios, Transporte, Saúde e Documentação */}
      <section aria-labelledby="titulo-beneficios" className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <h3 id="titulo-beneficios" className="text-lg font-bold text-slate-900 mb-4">
          Benefícios sociais, transporte gratuito e atenção à saúde
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {direitos.direitos.map((item) => (
            <article
              key={item.titulo}
              className="border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between"
            >
              <div>
                <p className="text-xs font-medium text-teal-800">{item.categoria}</p>
                <h4 className="text-base font-bold text-slate-900 mt-1">{item.titulo}</h4>
                <p className="text-sm text-slate-700 mt-2 leading-relaxed">{item.resumo}</p>
                <div className="mt-3 pt-3 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-800">Como acessar</p>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.como_acessar}</p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  {item.base_legal} · {item.fonte}
                </span>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-teal-800 hover:underline whitespace-nowrap"
                >
                  Consultar fonte
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
