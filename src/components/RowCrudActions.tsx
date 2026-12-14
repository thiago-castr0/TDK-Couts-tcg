'use client';

import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';

interface RowCrudActionsProps {
  itemId: string;
  itemLabel: string;
  entity: 'purchase' | 'sale' | 'reconciliation' | 'customer' | 'auction';
  canEdit?: boolean;
  canDelete?: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
}

/**
 * Controles reutilizáveis de Editar e Excluir (com confirmação em 2 cliques) no estilo outline.
 */
export function RowCrudActions({
  itemId,
  itemLabel,
  entity,
  canEdit = false,
  canDelete = false,
  onEdit,
  onDelete,
  deleteLabel = 'Excluir',
}: RowCrudActionsProps) {
  const [confirming, setConfirming] = useState(false);

  if (!canEdit && !canDelete) return null;

  if (confirming && canDelete && onDelete) {
    return (
      <span className="inline-flex items-center gap-1">
        <button
          type="button"
          data-testid={`confirm-delete-${entity}-${itemId}`}
          onClick={() => {
            setConfirming(false);
            onDelete();
          }}
          className="rounded border border-red-600 bg-transparent px-2 py-1 text-xs font-bold text-red-600 transition hover:bg-red-50 dark:border-red-400 dark:text-red-400 dark:hover:bg-red-500/10"
        >
          Confirmar
        </button>
        <button
          type="button"
          onClick={() => setConfirming(false)}
          className="rounded border border-slate-300 bg-transparent px-2 py-1 text-xs text-slate-600 transition hover:bg-slate-100 dark:border-purple-700 dark:text-slate-300"
        >
          Cancelar
        </button>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      {canEdit && onEdit && (
        <button
          type="button"
          data-testid={`edit-${entity}-${itemId}`}
          onClick={onEdit}
          title={`Editar ${itemLabel}`}
          aria-label={`Editar ${itemLabel}`}
          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-transparent px-2 py-1 text-xs font-semibold text-slate-700 transition hover:border-purple-500 hover:text-purple-700 dark:border-purple-700 dark:text-purple-200 dark:hover:border-yellow-400 dark:hover:text-yellow-300"
        >
          <Pencil size={12} /> Editar
        </button>
      )}
      {canDelete && onDelete && (
        <button
          type="button"
          data-testid={`delete-${entity}-${itemId}`}
          onClick={() => setConfirming(true)}
          title={`${deleteLabel} ${itemLabel}`}
          aria-label={`${deleteLabel} ${itemLabel}`}
          className="inline-flex items-center gap-1 rounded border border-red-300 bg-transparent px-2 py-1 text-xs font-semibold text-red-600 transition hover:border-red-500 hover:bg-red-50 dark:border-red-500/50 dark:text-red-400 dark:hover:bg-red-500/10"
        >
          <Trash2 size={12} /> {deleteLabel}
        </button>
      )}
    </span>
  );
}
