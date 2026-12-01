import React, { useEffect, useState } from 'react';
import { Database, ExternalLink, Lock } from 'lucide-react';

interface SobreDadosPayload {
  sistema: string;
  banco: {
    engine: string;
    tabelas: {
      nome: string;
      registros: number;
      pk: string;
      fk: string;
    }[];
  };
  fontes: {
    nome: string;
    nivel: string;
    url: string;
    uso: string;
  }[];
}

export const AboutDataSection: React.FC = () => {
  const [info, setInfo] = useState<SobreDadosPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/sobre-dados')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Falha ao ler metadados'))))
      .then(setInfo)
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div className="space-y-6">
      <section aria-labelledby="titulo-sobre" className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <p className="text-xs font-medium text-teal-800">Transparência metodológica e LGPD</p>
        <h2 id="titulo-sobre" className="text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
          Sobre os Dados e Fontes Oficiais
        </h2>
        <p className="text-sm text-slate-600 mt-1.5 max-w-3xl leading-relaxed">
          O sistema <strong>Ciranda Grisalha</strong> utiliza exclusivamente dados públicos agregados e cadastrais de estabelecimentos de saúde, sem qualquer coleta, armazenamento ou exibição de dados pessoais individuais.
        </p>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Lock className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <span>Privacidade por projeto (LGPD)</span>
            </div>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Não há contas de usuário, formulários com dados pessoais, cookies de rastreamento nem ferramentas de analytics. Todos os cálculos demográficos operam sobre totais municipais, estaduais e nacionais do IBGE.
            </p>
          </div>

          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/70">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Database className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <span>Plano B (Contingência offline)</span>
            </div>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              O servidor persiste respostas em SQLite e mantém amostras reais em <code>data/unidades.json</code> (2.702 estabelecimentos reais do CNES no RJ) e <code>data/amostra_ibge.json</code> para operar caso alguma API externa fique indisponível.
            </p>
          </div>
        </div>
      </section>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {info && (
        <>
          <section aria-labelledby="titulo-fontes" className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
            <h3 id="titulo-fontes" className="text-lg font-bold text-slate-900 mb-4">
              Fontes de dados abertos utilizadas
            </h3>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {info.fontes.map((f) => (
                <div key={f.nome} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-teal-800">{f.nivel}</span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mt-0.5">{f.nome}</h4>
                    <p className="text-xs text-slate-600 mt-1">{f.uso}</p>
                    <p className="text-[11px] font-mono text-slate-500 mt-1 break-all">{f.url}</p>
                  </div>
                  <a
                    href={f.url.includes('{UF}') ? 'https://servicodados.ibge.gov.br/api/docs' : f.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:underline whitespace-nowrap shrink-0"
                  >
                    Endpoint / Docs
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              ))}
            </div>
          </section>

          <section aria-labelledby="titulo-banco" className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
            <h3 id="titulo-banco" className="text-lg font-bold text-slate-900">
              Banco de dados relacional e cache ({info.banco.engine})
            </h3>
            <p className="text-xs text-slate-600 mt-1 mb-4">
              Esquema com 4 tabelas relacionadas por chaves primárias (PK) e estrangeiras (FK) armazenando apenas dados agregados e estabelecimentos públicos.
            </p>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <tr>
                    <th scope="col" className="py-2.5 px-3 font-semibold">Tabela</th>
                    <th scope="col" className="py-2.5 px-3 font-semibold">Chave Primária (PK)</th>
                    <th scope="col" className="py-2.5 px-3 font-semibold">Chave Estrangeira (FK)</th>
                    <th scope="col" className="py-2.5 px-3 font-semibold text-right">Registros em cache</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {info.banco.tabelas.map((t) => (
                    <tr key={t.nome}>
                      <td className="py-2 px-3 font-mono font-semibold text-slate-900">{t.nome}</td>
                      <td className="py-2 px-3 font-mono text-slate-700">{t.pk}</td>
                      <td className="py-2 px-3 font-mono text-slate-600">{t.fk}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900">
                        {t.registros.toLocaleString('pt-BR')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-200 text-xs text-slate-600 space-y-1.5">
              <p className="font-semibold text-slate-800">Limitações conhecidas:</p>
              <p>• As projeções populacionais do IBGE (SIDRA 7358, revisão 2018) estão publicadas para Brasil e Unidades da Federação (2000–2060), não havendo projeção oficial por faixa etária e sexo para municípios.</p>
              <p>• Alguns estabelecimentos do CNES não possuem latitude/longitude preenchidas no cadastro nacional; esses registros permanecem visíveis na listagem textual do município.</p>
              <p>• O indicador "Idosos por UBS" considera estabelecimentos ativos dos tipos 1 (Posto de Saúde) e 2 (Centro de Saúde/Unidade Básica), expressando pressão potencial e não qualidade assistencial.</p>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
