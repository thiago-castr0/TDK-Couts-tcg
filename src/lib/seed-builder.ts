import fs from 'node:fs';
import path from 'node:path';
import initialPurchasesFallback from '@/lib/initial-purchases-fallback.json';
import { DEFAULT_PROFILES } from '@/lib/rbac';
import { extractCardNumber } from '@/lib/skills/accounting-skills';
import { parseExcelToJSON } from '@/lib/skills/excel-skills';
import type { Purchase, TcgDatabaseState } from '@/types/tcg';

const CSV_RELATIVE_PATH = path.join('Documentação inicial', 'Controle de Compras - Pokémon TCG - Página1.csv');

function detectCondition(descricao: string): Purchase['condicao'] {
  if (/\bSP\b/i.test(descricao)) return 'SP';
  if (/\bMP\b/i.test(descricao)) return 'MP';
  if (/\bHP\b/i.test(descricao)) return 'HP';
  return 'NM';
}

function buildSeedPurchases(): Purchase[] {
  const csvPath = path.join(process.cwd(), CSV_RELATIVE_PATH);
  if (!fs.existsSync(csvPath)) {
    return (initialPurchasesFallback as Purchase[]).map((item) => ({
      ...item,
      valorAlocadoCentavos: 0,
      statusEstoque: 'Disponivel',
    }));
  }

  const buffer = fs.readFileSync(csvPath);
  const parsed = parseExcelToJSON(
    buffer,
    'Controle de Compras - Pokémon TCG - Página1.csv',
    'text/csv',
    buffer.byteLength,
    'compras'
  );

  return parsed.validRows.map((row, idx) => {
    const r = row as {
      vendedor: string;
      descricao: string;
      valorCentavos: number;
      statusPagamento: 'Pago' | 'Pendente';
      categoria: Purchase['categoria'];
    };
    const isGabriele = idx % 3 === 1;
    return {
      id: `pur-${String(idx + 1).padStart(4, '0')}`,
      userId: isGabriele ? 'usr-gabriele-partner' : 'usr-thiago-admin',
      vendedor: r.vendedor,
      descricao: r.descricao,
      categoria: r.categoria,
      condicao: detectCondition(r.descricao),
      colecaoNumero: extractCardNumber(r.descricao) ?? undefined,
      valorCompraCentavos: r.valorCentavos,
      valorAlocadoCentavos: 0,
      valorLigaCentavos: r.valorCentavos > 0 ? r.valorCentavos + 400 : null,
      statusPagamento: r.statusPagamento,
      statusEstoque: 'Disponivel',
      dataCompra: '2026-11-10',
      createdAt: '2026-11-10T12:00:00.000Z',
    };
  });
}

/**
 * Estado inicial limpo: preserva apenas os perfis oficiais e as 343 compras reais.
 * Arremates, leilões, clientes e conciliações começam zerados para operação real.
 */
export function buildInitialDatabaseState(): TcgDatabaseState {
  return {
    profiles: DEFAULT_PROFILES,
    customers: [],
    purchases: buildSeedPurchases(),
    auctions: [],
    sales: [],
    reconciliations: [],
  };
}
