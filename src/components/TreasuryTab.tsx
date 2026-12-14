'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { PokeballIcon } from '@/components/icons/pokemon-lucide';
import { RowCrudActions } from '@/components/RowCrudActions';
import { apiFetch, type ActiveSession } from '@/lib/client-api';
import { formatCentavosToBRL, sanitizeBRLInput } from '@/lib/currency-brl';
import type { PartnerTreasurySummary } from '@/lib/skills/accounting-skills';
import { DEFAULT_PROFILES } from '@/lib/users';

interface AuctionSummaryRow {
  id: string;
  nomeLeilao: string;
  responsavelId: string;
  responsavelNome: string;
  dataLeilao: string;
  totalEsperadoCentavos: number;
  totalEsperadoBRL: string;
  totalArrematadoBRL: string;
  totalPagoPixBRL: string;
  totalPendenteBRL: string;
  custoVinculadoBRL: string;
  lucroLiquidoBRL: string;
  statusRepasse: 'Pendente' | 'Em Conferencia' | 'Repassado';
  totalItens: number;
}

interface TreasuryResponse {
  auctions: AuctionSummaryRow[];
  partnerSummaries: PartnerTreasurySummary[];
}

export function TreasuryTab({ session }: { session: ActiveSession }) {
  const [data, setData] = useState<TreasuryResponse | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editingAuction, setEditingAuction] = useState<AuctionSummaryRow | null>(null);
  const [feedback, setFeedback] = useState('');

  const loadTreasury = useCallback(async () => {
    const res = await apiFetch<TreasuryResponse>('/api/treasury', session);
    setData(res);
  }, [session]);

  useEffect(() => {
    void loadTreasury();
  }, [loadTreasury]);

  async function handleStatusChange(id: string, statusRepasse: AuctionSummaryRow['statusRepasse']) {
    try {
      await apiFetch('/api/treasury', session, {
        method: 'PATCH',
        body: JSON.stringify({ id, statusRepasse }),
      });
      setFeedback(`Status de repasse atualizado para "${statusRepasse}".`);
      void loadTreasury();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Sem permissão para alterar repasse.');
    }
  }

  async function handleDeleteAuction(auction: AuctionSummaryRow) {
    try {
      await apiFetch(`/api/treasury?id=${encodeURIComponent(auction.id)}`, session, {
        method: 'DELETE',
      });
      setFeedback(`Leilão "${auction.nomeLeilao}" excluído com sucesso.`);
      void loadTreasury();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao excluir leilão.');
    }
  }

  const canWrite = session.role !== 'TREASURER';
  const canApprove = session.role === 'ADMIN' || session.role === 'TREASURER';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <PokeballIcon size={20} className="text-purple-600 dark:text-yellow-400" />
            Tesouraria &amp; Repasses aos Sócios
          </h2>
          <p className="text-xs text-slate-500 dark:text-purple-300">
            Consolidação de leilões: Valor Esperado vs. Arrematado Real vs. PIX Recebido por Sócio Responsável.
          </p>
        </div>
        {canWrite && (
          <button
            type="button"
            data-testid="open-create-auction"
            onClick={() => setShowCreate(true)}
            className="flex items-center gap-1.5 rounded-md border-2 border-purple-600 bg-transparent px-3.5 py-2 text-xs font-extrabold text-purple-700 transition hover:bg-purple-50 dark:border-yellow-400 dark:text-yellow-300 dark:hover:bg-yellow-400/10"
          >
            <Plus size={15} /> Novo Leilão
          </button>
        )}
      </div>

      {feedback && <p className="rounded bg-purple-500/20 px-3 py-2 text-xs font-medium text-purple-700 dark:text-purple-200">{feedback}</p>}
      <PartnerSummaryCards summaries={data?.partnerSummaries ?? []} />
      <AuctionsPayoutTable
        auctions={data?.auctions ?? []}
        canApprove={canApprove}
        canWrite={canWrite}
        onStatusChange={handleStatusChange}
        onEdit={setEditingAuction}
        onDelete={handleDeleteAuction}
      />

      {(showCreate || editingAuction) && (
        <AuctionFormModal
          session={session}
          editingAuction={editingAuction}
          onClose={() => {
            setShowCreate(false);
            setEditingAuction(null);
          }}
          onSaved={() => void loadTreasury()}
        />
      )}
    </div>
  );
}

function PartnerSummaryCards({ summaries }: { summaries: PartnerTreasurySummary[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {summaries.map((partner) => (
        <div key={partner.profileId} className="rounded-xl border border-purple-700/50 bg-white p-5 shadow-sm dark:bg-[#1E1035]">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-base font-extrabold dark:text-yellow-400">{partner.responsavelNome}</h3>
              <p className="text-xs text-slate-500 dark:text-purple-300">Chave PIX: {partner.pixKey}</p>
            </div>
            <span className="rounded-full bg-purple-500/20 px-3 py-1 text-xs font-bold">
              {partner.totalLeiloes} Leilão(ões)
            </span>
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded bg-slate-50 p-2.5 dark:bg-[#130924]">
              <span className="text-slate-500 dark:text-purple-300">Arrematado Total</span>
              <p className="mt-1 text-sm font-bold">{partner.totalArrematadoBRL}</p>
            </div>
            <div className="rounded bg-slate-50 p-2.5 dark:bg-[#130924]">
              <span className="text-slate-500 dark:text-purple-300">PIX Confirmado</span>
              <p className="mt-1 text-sm font-bold text-emerald-600 dark:text-emerald-400">{partner.totalPagoPixBRL}</p>
            </div>
            <div className="rounded bg-slate-50 p-2.5 dark:bg-[#130924]">
              <span className="text-slate-500 dark:text-purple-300">Aguardando PIX</span>
              <p className="mt-1 text-sm font-bold text-amber-600 dark:text-amber-400">{partner.totalPendenteBRL}</p>
            </div>
            <div className="rounded bg-slate-50 p-2.5 dark:bg-[#130924]">
              <span className="text-slate-500 dark:text-purple-300">Lucro Conciliado</span>
              <p className="mt-1 text-sm font-bold text-emerald-600 dark:text-emerald-400">{partner.lucroLiquidoBRL}</p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function AuctionsPayoutTable({
  auctions,
  canApprove,
  canWrite,
  onStatusChange,
  onEdit,
  onDelete,
}: {
  auctions: AuctionSummaryRow[];
  canApprove: boolean;
  canWrite: boolean;
  onStatusChange: (id: string, status: AuctionSummaryRow['statusRepasse']) => void;
  onEdit: (a: AuctionSummaryRow) => void;
  onDelete: (a: AuctionSummaryRow) => void;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-purple-800/60 dark:bg-[#1E1035]">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-100 text-xs uppercase dark:bg-[#130924] dark:text-purple-200">
          <tr>
            <th className="px-4 py-3">Leilão</th>
            <th className="px-4 py-3">Responsável</th>
            <th className="px-4 py-3">Esperado</th>
            <th className="px-4 py-3">Arrematado</th>
            <th className="px-4 py-3">PIX Pago</th>
            <th className="px-4 py-3">Status Repasse</th>
            {canWrite && <th className="px-4 py-3">Ações</th>}
          </tr>
        </thead>
        <tbody>
          {auctions.length === 0 ? (
            <tr>
              <td colSpan={canWrite ? 7 : 6} className="px-4 py-10 text-center text-sm text-slate-500 dark:text-purple-300">
                Nenhum leilão cadastrado ainda. Clique em <strong>Novo Leilão</strong> ou registre um arremate.
              </td>
            </tr>
          ) : (
            auctions.map((auc) => (
              <tr key={auc.id} className="border-t border-slate-100 dark:border-purple-800/40">
                <td className="px-4 py-3 font-semibold">{auc.nomeLeilao}</td>
                <td className="px-4 py-3 text-xs">{auc.responsavelNome}</td>
                <td className="px-4 py-3">{auc.totalEsperadoBRL}</td>
                <td className="px-4 py-3 font-bold dark:text-yellow-300">{auc.totalArrematadoBRL}</td>
                <td className="px-4 py-3 font-semibold text-emerald-600 dark:text-emerald-400">{auc.totalPagoPixBRL}</td>
                <td className="px-4 py-3">
                  <select
                    disabled={!canApprove}
                    value={auc.statusRepasse}
                    onChange={(e) => onStatusChange(auc.id, e.target.value as AuctionSummaryRow['statusRepasse'])}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold disabled:opacity-60 dark:border-purple-700 dark:bg-[#130924]"
                  >
                    <option value="Pendente">Pendente</option>
                    <option value="Em Conferencia">Em Conferencia</option>
                    <option value="Repassado">Repassado</option>
                  </select>
                </td>
                {canWrite && (
                  <td className="px-4 py-3">
                    <RowCrudActions
                      entity="auction"
                      itemId={auc.id}
                      itemLabel={auc.nomeLeilao}
                      canEdit
                      canDelete
                      onEdit={() => onEdit(auc)}
                      onDelete={() => onDelete(auc)}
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

function AuctionFormModal({
  session,
  editingAuction,
  onClose,
  onSaved,
}: {
  session: ActiveSession;
  editingAuction?: AuctionSummaryRow | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const owners = DEFAULT_PROFILES.filter((p) => p.role !== 'TREASURER');
  const [nomeLeilao, setNomeLeilao] = useState(editingAuction?.nomeLeilao ?? '');
  const [responsavelId, setResponsavelId] = useState(
    editingAuction?.responsavelId ?? owners[0]?.id ?? 'usr-thiago-admin'
  );
  const [dataLeilao, setDataLeilao] = useState(
    editingAuction?.dataLeilao ?? new Date().toISOString().slice(0, 10)
  );
  const [totalEsperadoBRL, setTotalEsperadoBRL] = useState(
    editingAuction ? formatCentavosToBRL(editingAuction.totalEsperadoCentavos) : '0,00'
  );
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/treasury', session, {
        method: editingAuction ? 'PATCH' : 'POST',
        body: JSON.stringify({
          ...(editingAuction ? { id: editingAuction.id } : {}),
          nomeLeilao,
          responsavelId,
          dataLeilao,
          totalEsperadoBRL,
        }),
      });
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar leilão.');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-xl border border-purple-700/60 bg-white p-5 dark:bg-[#1E1035]">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-extrabold dark:text-yellow-400">
            {editingAuction ? 'Editar Leilão' : 'Cadastrar Novo Leilão'}
          </h3>
          <button type="button" onClick={onClose}><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <input data-testid="input-auction-nome" placeholder="Nome do Leilão (ex: Leilão #01) *" value={nomeLeilao} onChange={(e) => setNomeLeilao(e.target.value)} required className="w-full rounded border border-slate-300 bg-transparent px-3 py-2 dark:border-purple-700" />
          <select data-testid="input-auction-owner" value={responsavelId} onChange={(e) => setResponsavelId(e.target.value)} className="w-full rounded border border-slate-300 bg-white px-3 py-2 dark:border-purple-700 dark:bg-[#130924]">
            {owners.map((o) => (
              <option key={o.id} value={o.id}>{o.nome}</option>
            ))}
          </select>
          <input data-testid="input-auction-data" type="date" value={dataLeilao} onChange={(e) => setDataLeilao(e.target.value)} required className="w-full rounded border border-slate-300 bg-transparent px-3 py-2 dark:border-purple-700" />
          <input data-testid="input-auction-esperado" placeholder="Valor Esperado (ex: 250,00)" value={totalEsperadoBRL} onChange={(e) => setTotalEsperadoBRL(sanitizeBRLInput(e.target.value))} required className="w-full rounded border border-slate-300 bg-transparent px-3 py-2 dark:border-purple-700" />
          {error && <p className="text-xs text-red-500">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="rounded border border-slate-300 bg-transparent px-3 py-1.5 text-xs dark:border-purple-700">Cancelar</button>
            <button type="submit" data-testid="submit-auction-form" className="rounded border-2 border-purple-600 bg-transparent px-3.5 py-1.5 text-xs font-bold text-purple-700 hover:bg-purple-50 dark:border-yellow-400 dark:text-yellow-300 dark:hover:bg-yellow-400/10">
              {editingAuction ? 'Salvar Alterações' : 'Salvar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
