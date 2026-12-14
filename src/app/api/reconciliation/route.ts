import { NextResponse } from 'next/server';
import { z } from 'zod';
import { formatCentavosToBRL, parseBRLToCentavos } from '@/lib/currency-brl';
import {
  applyReconciliationLinks,
  deleteReconciliationBySale,
  ensureHydratedDatabase,
  updateReconciliationCost,
} from '@/lib/db-store';
import { verifyRBAC } from '@/lib/rbac';
import { crossReferenceAccounting } from '@/lib/skills/accounting-skills';

const reconcilePayloadSchema = z.object({
  saleId: z.string().min(1),
  links: z.array(
    z.object({
      purchaseId: z.string().min(1),
      custoAlocadoBRL: z.union([z.string(), z.number()]),
      tipoMatch: z.enum(['AUTO', 'MANUAL', 'RATEIO_LOTE']).default('MANUAL'),
      score: z.number().optional(),
    })
  ).min(1, 'Selecione ao menos uma compra para conciliar'),
});

export async function GET(request: Request) {
  const rbac = verifyRBAC(request, ['ADMIN', 'PARTNER', 'TREASURER']);
  if (!rbac.ok) return rbac.response;

  const db = await ensureHydratedDatabase();
  const suggestions = crossReferenceAccounting(db.purchases, db.sales);

  const reconciledSales = db.sales
    .filter((s) => s.statusConciliacao === 'Conciliado')
    .map((s) => ({
      ...s,
      valorArremateBRL: formatCentavosToBRL(s.valorArremateCentavos, true),
      custoVinculadoBRL: formatCentavosToBRL(s.custoVinculadoCentavos, true),
      lucroBRL: formatCentavosToBRL(s.lucroCentavos, true),
    }));

  const pendingSales = db.sales
    .filter((s) => s.statusConciliacao === 'Pendente')
    .map((s) => ({
      ...s,
      valorArremateBRL: formatCentavosToBRL(s.valorArremateCentavos, true),
    }));

  const availablePurchases = db.purchases
    .filter((p) => p.statusEstoque !== 'Vendido')
    .map((p) => ({
      ...p,
      valorCompraBRL: formatCentavosToBRL(p.valorCompraCentavos, true),
      saldoDisponivelCentavos: Math.max(0, p.valorCompraCentavos - p.valorAlocadoCentavos),
      saldoDisponivelBRL: formatCentavosToBRL(Math.max(0, p.valorCompraCentavos - p.valorAlocadoCentavos), true),
    }));

  const lucroTotalCentavos = reconciledSales.reduce((acc, s) => acc + s.lucroCentavos, 0);

  return NextResponse.json({
    suggestions,
    reconciledSales,
    pendingSales,
    availablePurchases,
    lucroTotalCentavos,
    lucroTotalBRL: formatCentavosToBRL(lucroTotalCentavos, true),
  });
}

export async function POST(request: Request) {
  const rbac = verifyRBAC(request, ['ADMIN', 'PARTNER']);
  if (!rbac.ok) return rbac.response;

  const body = await request.json();
  const parsed = reconcilePayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Payload inválido' }, { status: 400 });
  }

  const normalizedLinks = [];
  for (const link of parsed.data.links) {
    const custoCentavos = parseBRLToCentavos(link.custoAlocadoBRL);
    if (custoCentavos === null) {
      return NextResponse.json({ error: 'Custo alocado inválido. Use vírgula (ex: 22,00).' }, { status: 400 });
    }
    normalizedLinks.push({
      purchaseId: link.purchaseId,
      custoAlocadoCentavos: custoCentavos,
      tipoMatch: link.tipoMatch,
      score: link.score,
    });
  }

  const result = await applyReconciliationLinks(parsed.data.saleId, normalizedLinks);
  if (!result) return NextResponse.json({ error: 'Venda não encontrada.' }, { status: 404 });

  return NextResponse.json({
    sale: {
      ...result.sale,
      valorArremateBRL: formatCentavosToBRL(result.sale.valorArremateCentavos, true),
      custoVinculadoBRL: formatCentavosToBRL(result.sale.custoVinculadoCentavos, true),
      lucroBRL: formatCentavosToBRL(result.sale.lucroCentavos, true),
    },
    reconciliations: result.reconciliations,
  });
}

const patchReconciliationSchema = z.object({
  saleId: z.string().min(1),
  custoAlocadoBRL: z.union([z.string(), z.number()]),
});

export async function PATCH(request: Request) {
  const rbac = verifyRBAC(request, ['ADMIN', 'PARTNER']);
  if (!rbac.ok) return rbac.response;

  const body = await request.json().catch(() => null);
  const parsed = patchReconciliationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dados inválidos para atualizar conciliação.' }, { status: 400 });
  }

  const custoCentavos = parseBRLToCentavos(parsed.data.custoAlocadoBRL);
  if (custoCentavos === null) {
    return NextResponse.json({ error: 'Custo alocado inválido. Use vírgula (ex: 22,00).' }, { status: 400 });
  }

  const updated = await updateReconciliationCost(parsed.data.saleId, custoCentavos);
  if (!updated) return NextResponse.json({ error: 'Conciliação não encontrada.' }, { status: 404 });

  return NextResponse.json({
    sale: {
      ...updated,
      valorArremateBRL: formatCentavosToBRL(updated.valorArremateCentavos, true),
      custoVinculadoBRL: formatCentavosToBRL(updated.custoVinculadoCentavos, true),
      lucroBRL: formatCentavosToBRL(updated.lucroCentavos, true),
    },
  });
}

export async function DELETE(request: Request) {
  const rbac = verifyRBAC(request, ['ADMIN', 'PARTNER']);
  if (!rbac.ok) return rbac.response;

  const { searchParams } = new URL(request.url);
  const saleId = (searchParams.get('saleId') ?? '').trim();
  if (!saleId) return NextResponse.json({ error: 'saleId é obrigatório.' }, { status: 400 });

  const reverted = await deleteReconciliationBySale(saleId);
  if (!reverted) return NextResponse.json({ error: 'Venda não encontrada.' }, { status: 404 });
  return NextResponse.json({ deleted: true, saleId });
}
