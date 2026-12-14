'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Link2, X } from 'lucide-react';
import { PokeballIcon } from '@/components/icons/pokemon-lucide';
import { RowCrudActions } from '@/components/RowCrudActions';
import { apiFetch, type ActiveSession } from '@/lib/client-api';
import { formatCentavosToBRL, sanitizeBRLInput } from '@/lib/currency-brl';
import type { MatchSuggestion, Purchase, Sale } from '@/types/tcg';

interface ReconciledSaleRow extends Sale {
  valorArremateBRL: string;
  custoVinculadoBRL: string;
  lucroBRL: string;
}

interface PendingSaleRow extends Sale {
  valorArremateBRL: string;
}

interface AvailablePurchaseRow extends Purchase {
  valorCompraBRL: string;
  saldoDisponivelCentavos: number;
  saldoDisponivelBRL: string;
}

interface ReconciliationResponse {
  suggestions: MatchSuggestion[];
  reconciledSales: ReconciledSaleRow[];
  pendingSales: PendingSaleRow[];
  availablePurchases: AvailablePurchaseRow[];
  lucroTotalBRL: string;
}

async function submitReconciliationLink(
  session: ActiveSession,
  saleId: string,
  purchaseId: string,
  custoAlocadoBRL: string,
  tipoMatch: 'AUTO' | 'MANUAL',
  score?: number
) {
  await apiFetch('/api/reconciliation', session, {
    method: 'POST',
    body: JSON.stringify({
      saleId,
      links: [{ purchaseId, custoAlocadoBRL, tipoMatch, score }],
    }),
  });
}

export function AccountingTab({ session }: { session: ActiveSession }) {
  const [data, setData] = useState<ReconciliationResponse | null>(null);
  const [selectedSaleId, setSelectedSaleId] = useState('');
  const [selectedPurchaseId, setSelectedPurchaseId] = useState('');
  const [custoAlocadoBRL, setCustoAlocadoBRL] = useState('');
  const [editingRow, setEditingRow] = useState<ReconciledSaleRow | null>(null);
  const [feedback, setFeedback] = useState('');

  const loadData = useCallback(async () => {
    const res = await apiFetch<ReconciliationResponse>('/api/reconciliation', session);
    setData(res);
    if (!selectedSaleId && res.pendingSales[0]) setSelectedSaleId(res.pendingSales[0].id);
    if (!selectedPurchaseId && res.availablePurchases[0]) {
      setSelectedPurchaseId(res.availablePurchases[0].id);
      setCustoAlocadoBRL(formatCentavosToBRL(res.availablePurchases[0].saldoDisponivelCentavos));
    }
  }, [session, selectedSaleId, selectedPurchaseId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleAcceptSuggestion(s: MatchSuggestion) {
    try {
      await submitReconciliationLink(session, s.saleId, s.purchaseId, formatCentavosToBRL(s.purchaseDisponivelCentavos), 'AUTO', s.score);
      setFeedback(`Match capturado! ${s.saleDescricao} conciliada com ${s.purchaseDescricao}.`);
      setSelectedSaleId('');
      void loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao conciliar.');
    }
  }

  async function handleManualLink(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSaleId || !selectedPurchaseId) return;
    try {
      await submitReconciliationLink(session, selectedSaleId, selectedPurchaseId, custoAlocadoBRL, 'MANUAL');
      setFeedback('Conciliação manual aplicada com sucesso.');
      setSelectedSaleId('');
      void loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao vincular.');
    }
  }

  async function handleUndoReconciliation(row: ReconciledSaleRow) {
    try {
      await apiFetch(`/api/reconciliation?saleId=${encodeURIComponent(row.id)}`, session, { method: 'DELETE' });
      setFeedback(`Conciliação de "${row.descricao}" estornada com sucesso.`);
      void loadData();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao estornar conciliação.');
    }
  }

  const canReconcile = session.role !== 'TREASURER';

  return (
    <div className="space-y-6">
      <AccountingHeader lucroTotalBRL={data?.lucroTotalBRL ?? 'R$ 0,00'} />
      {feedback && <p className="rounded-md bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">{feedback}</p>}
      <SuggestionsSection suggestions={data?.suggestions ?? []} canReconcile={canReconcile} onAccept={handleAcceptSuggestion} />
      {canReconcile && (
        <ManualLinkSection
          pendingSales={data?.pendingSales ?? []}
          availablePurchases={data?.availablePurchases ?? []}
          selectedSaleId={selectedSaleId}
          onSaleChange={setSelectedSaleId}
          selectedPurchaseId={selectedPurchaseId}
          onPurchaseChange={(id) => {
            setSelectedPurchaseId(id);
            const found = data?.availablePurchases.find((p) => p.id === id);
            if (found) setCustoAlocadoBRL(formatCentavosToBRL(found.saldoDisponivelCentavos));
          }}
          custoAlocadoBRL={custoAlocadoBRL}
          onCustoChange={(v) => setCustoAlocadoBRL(sanitizeBRLInput(v))}
          onSubmit={handleManualLink}
        />
      )}
      <ReconciledHistoryTable rows={data?.reconciledSales ?? []} canReconcile={canReconcile} onEdit={setEditingRow} onDelete={handleUndoReconciliation} />
      {editingRow && (
        <EditReconciliationModal
          session={session}
          row={editingRow}
          onClose={() => setEditingRow(null)}
          onSaved={() => { setFeedback(`Custo alocado de "${editingRow.descricao}" atualizado.`); void loadData(); }}
        />
      )}
    </div>
  );
}

function AccountingHeader({ lucroTotalBRL }: { lucroTotalBRL: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-extrabold">
          <PokeballIcon size={20} className="text-red-500" />
          Contabilidade (De-Para &amp; Lucratividade)
        </h2>
        <p className="text-xs text-slate-500 dark:text-purple-300">
          Fórmula: Valor Arrematado - Custo Alocado · Lucro Consolidado:{' '}
          <strong data-testid="accounting-total-profit" className="text-emerald-600 dark:text-emerald-400">
            {lucroTotalBRL}
          </strong>
        </p>
      </div>
    </div>
  );
}

function SuggestionsSection({
  suggestions,
  canReconcile,
  onAccept,
}: {
  suggestions: MatchSuggestion[];
  canReconcile: boolean;
  onAccept: (s: MatchSuggestion) => void;
}) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4 dark:border-purple-800/60 dark:bg-[#1E1035]">
      <h3 className="mb-3 text-sm font-bold dark:text-yellow-400">
        Sugestões Automáticas de Match ({suggestions.length})
      </h3>
      {suggestions.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-purple-300">Nenhuma sugestão automática pendente.</p>
      ) : (
        <div className="space-y-2">
          {suggestions.slice(0, 6).map((s, idx) => (
            <div
              key={`${s.saleId}-${s.purchaseId}-${idx}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-purple-500/30 bg-slate-50 p-3 text-xs dark:bg-[#130924]"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-purple-600 dark:text-yellow-300">
                  Venda: {s.saleDescricao} ({s.saleValorBRL})
                </span>
                <ArrowRight size={14} />
                <span>
                  Compra: {s.purchaseDescricao} [{s.purchaseVendedor}] ({s.purchaseValorBRL})
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="rounded bg-purple-500/20 px-2 py-0.5 font-semibold">
                  Similaridade {Math.round(s.score * 100)}%
                </span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400">Lucro est.: {s.lucroEstimadoBRL}</span>
                {canReconcile && (
                  <button
                    type="button"
                    data-testid={`capture-match-${idx}`}
                    onClick={() => onAccept(s)}
                    className="flex items-center gap-1.5 rounded-md border-2 border-purple-600 bg-transparent px-3 py-1.5 font-bold text-purple-700 transition hover:bg-purple-50 dark:border-yellow-400 dark:text-yellow-300 dark:hover:bg-yellow-400/10"
                  >
                    <PokeballIcon size={14} /> Capturar Match
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function ManualLinkSection(props: {
  pendingSales: PendingSaleRow[];
  availablePurchases: AvailablePurchaseRow[];
  selectedSaleId: string;
  onSaleChange: (v: string) => void;
  selectedPurchaseId: string;
  onPurchaseChange: (v: string) => void;
  custoAlocadoBRL: string;
  onCustoChange: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <form
      onSubmit={props.onSubmit}
      className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-4 dark:border-purple-800/60 dark:bg-[#1E1035]"
    >
      <div>
        <label className="mb-1 block text-xs font-semibold">Venda Pendente</label>
        <select
          value={props.selectedSaleId}
          onChange={(e) => props.onSaleChange(e.target.value)}
          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-purple-700 dark:bg-[#130924]"
        >
          {props.pendingSales.length === 0 && <option value="">Nenhuma venda pendente</option>}
          {props.pendingSales.map((s) => (
            <option key={s.id} value={s.id}>{s.descricao} ({s.valorArremateBRL})</option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-semibold">Compra / Lote de Origem</label>
        <select
          value={props.selectedPurchaseId}
          onChange={(e) => props.onPurchaseChange(e.target.value)}
          className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-purple-700 dark:bg-[#130924]"
        >
          {props.availablePurchases.slice(0, 80).map((p) => (
            <option key={p.id} value={p.id}>{p.descricao} - {p.vendedor} (Disp: {p.saldoDisponivelBRL})</option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-1 block text-xs font-semibold">Custo Alocado (Rateio BRL)</label>
        <input
          value={props.custoAlocadoBRL}
          onChange={(e) => props.onCustoChange(e.target.value)}
          placeholder="Ex: 22,00"
          className="w-full rounded-md border border-slate-200 bg-transparent px-3 py-2 text-xs dark:border-purple-700"
        />
      </div>
      <div className="flex items-end">
        <button
          type="submit"
          disabled={props.pendingSales.length === 0}
          className="flex w-full items-center justify-center gap-1.5 rounded-md border-2 border-purple-600 bg-transparent px-3 py-2 text-xs font-bold text-purple-700 transition hover:bg-purple-50 disabled:opacity-40 dark:border-yellow-400 dark:text-yellow-300 dark:hover:bg-yellow-400/10"
        >
          <Link2 size={15} /> Vincular Manual / Lote
        </button>
      </div>
    </form>
  );
}

function ReconciledHistoryTable({
  rows,
  canReconcile,
  onEdit,
  onDelete,
}: {
  rows: ReconciledSaleRow[];
  canReconcile: boolean;
  onEdit: (r: ReconciledSaleRow) => void;
  onDelete: (r: ReconciledSaleRow) => void;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-purple-800/60 dark:bg-[#1E1035]">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-100 text-xs uppercase dark:bg-[#130924] dark:text-purple-200">
          <tr>
            <th className="px-4 py-3">Carta Vendida</th>
            <th className="px-4 py-3">Comprador</th>
            <th className="px-4 py-3">Valor Arremate</th>
            <th className="px-4 py-3">Custo Alocado</th>
            <th className="px-4 py-3">Lucro / Prejuízo</th>
            {canReconcile && <th className="px-4 py-3">Ações</th>}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={canReconcile ? 6 : 5} className="px-4 py-8 text-center text-sm text-slate-500 dark:text-purple-300">
                Nenhuma venda conciliada ainda.
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={row.id} className="border-t border-slate-100 dark:border-purple-800/40">
                <td className="flex items-center gap-2 px-4 py-2.5 font-medium">
                  <CheckCircle2 size={15} className="text-emerald-500" /> {row.descricao}
                </td>
                <td className="px-4 py-2.5 text-xs">{row.compradorNome}</td>
                <td className="px-4 py-2.5">{row.valorArremateBRL}</td>
                <td className="px-4 py-2.5">{row.custoVinculadoBRL}</td>
                <td className={`px-4 py-2.5 font-extrabold ${row.lucroCentavos >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                  {row.lucroBRL}
                </td>
                {canReconcile && (
                  <td className="px-4 py-2.5">
                    <RowCrudActions
                      entity="reconciliation"
                      itemId={row.id}
                      itemLabel={row.descricao}
                      canEdit
                      canDelete
                      deleteLabel="Estornar"
                      onEdit={() => onEdit(row)}
                      onDelete={() => onDelete(row)}
                    />
                  </td>
                )}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

function EditReconciliationModal({
  session,
  row,
  onClose,
  onSaved,
}: {
  session: ActiveSession;
  row: ReconciledSaleRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [custoAlocadoBRL, setCustoAlocadoBRL] = useState(
    formatCentavosToBRL(row.custoVinculadoCentavos)
  );
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/reconciliation', session, {
        method: 'PATCH',
        body: JSON.stringify({ saleId: row.id, custoAlocadoBRL }),
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar custo.');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-xl border border-purple-700/60 bg-white p-5 dark:bg-[#1E1035]">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-extrabold dark:text-yellow-400">Editar Custo Alocado</h3>
          <button type="button" onClick={onClose}><X size={18} /></button>
        </div>
        <p className="mb-3 text-xs text-slate-500 dark:text-purple-300">
          {row.descricao} · Arremate: <strong>{row.valorArremateBRL}</strong>
        </p>
        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <input
            data-testid="input-edit-reconciliation-cost"
            value={custoAlocadoBRL}
            onChange={(e) => setCustoAlocadoBRL(sanitizeBRLInput(e.target.value))}
            placeholder="Ex: 20,00"
            required
            className="w-full rounded border border-slate-300 bg-transparent px-3 py-2 dark:border-purple-700"
          />
          {error && <p className="text-xs text-red-500">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded border border-slate-300 bg-transparent px-3 py-1.5 text-xs dark:border-purple-700">Cancelar</button>
            <button type="submit" data-testid="submit-edit-reconciliation" className="rounded border-2 border-purple-600 bg-transparent px-3.5 py-1.5 text-xs font-bold text-purple-700 hover:bg-purple-50 dark:border-yellow-400 dark:text-yellow-300">Salvar</button>
          </div>
        </form>
      </div>
    </div>
  );
}
