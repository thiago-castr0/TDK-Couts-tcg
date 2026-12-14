import { NextResponse } from 'next/server';
import { z } from 'zod';
import { formatCentavosToBRL, parseBRLToCentavos } from '@/lib/currency-brl';
import {
  deleteAuctionRecord,
  ensureHydratedDatabase,
  insertAuctionRecord,
  updateAuctionRecord,
} from '@/lib/db-store';
import { canEditProductDescriptions, verifyRBAC } from '@/lib/rbac';
import { calculateTreasuryPayouts } from '@/lib/skills/accounting-skills';

const createAuctionSchema = z.object({
  nomeLeilao: z.string().trim().min(2, 'Nome do leilão é obrigatório'),
  responsavelId: z.string().min(1),
  dataLeilao: z.string().min(8).optional(),
  totalEsperadoBRL: z.union([z.string(), z.number()]).optional().default('0,00'),
  statusRepasse: z.enum(['Pendente', 'Em Conferencia', 'Repassado']).optional().default('Pendente'),
});

const updateAuctionSchema = z.object({
  id: z.string().min(1),
  nomeLeilao: z.string().trim().min(2).optional(),
  responsavelId: z.string().min(1).optional(),
  dataLeilao: z.string().min(8).optional(),
  totalEsperadoBRL: z.union([z.string(), z.number()]).optional(),
  statusRepasse: z.enum(['Pendente', 'Em Conferencia', 'Repassado']).optional(),
});

export async function GET(request: Request) {
  const rbac = verifyRBAC(request, ['ADMIN', 'PARTNER', 'TREASURER']);
  if (!rbac.ok) return rbac.response;

  const db = await ensureHydratedDatabase();
  const partnerSummaries = calculateTreasuryPayouts(db.auctions, db.sales, db.profiles);

  const auctions = db.auctions.map((auc) => {
    const auctionSales = db.sales.filter((s) => s.auctionId === auc.id);
    const arrematado = auctionSales.reduce((acc, s) => acc + s.valorArremateCentavos, 0) || auc.totalArrematadoCentavos;
    const pago = auctionSales.filter((s) => s.statusPagamento === 'Pago').reduce((acc, s) => acc + s.valorArremateCentavos, 0);
    const pendente = Math.max(0, arrematado - pago);
    const custo = auctionSales.reduce((acc, s) => acc + s.custoVinculadoCentavos, 0);
    const lucro = auctionSales.reduce((acc, s) => acc + (s.statusConciliacao === 'Conciliado' ? s.lucroCentavos : 0), 0);

    return {
      ...auc,
      totalEsperadoBRL: formatCentavosToBRL(auc.totalEsperadoCentavos, true),
      totalArrematadoCentavos: arrematado,
      totalArrematadoBRL: formatCentavosToBRL(arrematado, true),
      totalPagoPixCentavos: pago,
      totalPagoPixBRL: formatCentavosToBRL(pago, true),
      totalPendenteCentavos: pendente,
      totalPendenteBRL: formatCentavosToBRL(pendente, true),
      custoVinculadoBRL: formatCentavosToBRL(custo, true),
      lucroLiquidoCentavos: lucro,
      lucroLiquidoBRL: formatCentavosToBRL(lucro, true),
      totalItens: auctionSales.length,
    };
  });

  const totalInvestidoCentavos = db.purchases.reduce((acc, p) => acc + p.valorCompraCentavos, 0);
  const totalArrematadoGlobalCentavos = db.sales.reduce((acc, s) => acc + s.valorArremateCentavos, 0);
  const totalPendenteReceberCentavos = db.sales
    .filter((s) => s.statusPagamento !== 'Pago')
    .reduce((acc, s) => acc + s.valorArremateCentavos, 0);
  const totalLucroRealizadoCentavos = db.sales
    .filter((s) => s.statusConciliacao === 'Conciliado')
    .reduce((acc, s) => acc + s.lucroCentavos, 0);

  return NextResponse.json({
    auctions,
    partnerSummaries,
    kpis: {
      totalInvestidoCentavos,
      totalInvestidoBRL: formatCentavosToBRL(totalInvestidoCentavos, true),
      totalArrematadoGlobalCentavos,
      totalArrematadoGlobalBRL: formatCentavosToBRL(totalArrematadoGlobalCentavos, true),
      totalPendenteReceberCentavos,
      totalPendenteReceberBRL: formatCentavosToBRL(totalPendenteReceberCentavos, true),
      totalLucroRealizadoCentavos,
      totalLucroRealizadoBRL: formatCentavosToBRL(totalLucroRealizadoCentavos, true),
    },
  });
}

export async function POST(request: Request) {
  const rbac = verifyRBAC(request, ['ADMIN', 'PARTNER']);
  if (!rbac.ok) return rbac.response;

  const body = await request.json().catch(() => null);
  const parsed = createAuctionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos para criar leilão.' }, { status: 400 });
  }

  const esperadoCentavos = parseBRLToCentavos(parsed.data.totalEsperadoBRL);
  if (esperadoCentavos === null) {
    return NextResponse.json({ error: 'Valor esperado inválido. Use vírgula (ex: 250,00).' }, { status: 400 });
  }

  const db = await ensureHydratedDatabase();
  const owner = db.profiles.find((p) => p.id === parsed.data.responsavelId) ?? db.profiles[0];
  const created = await insertAuctionRecord({
    nomeLeilao: parsed.data.nomeLeilao,
    responsavelId: owner.id,
    responsavelNome: owner.nome,
    dataLeilao: parsed.data.dataLeilao ?? new Date().toISOString().slice(0, 10),
    totalEsperadoCentavos: esperadoCentavos,
    totalArrematadoCentavos: 0,
    statusRepasse: parsed.data.statusRepasse,
  });

  return NextResponse.json({ item: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const rbac = verifyRBAC(request, ['ADMIN', 'PARTNER', 'TREASURER']);
  if (!rbac.ok) return rbac.response;

  const body = await request.json().catch(() => null);
  const parsed = updateAuctionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Dados inválidos para atualizar leilão.' }, { status: 400 });
  }

  const altersDetails = Boolean(
    parsed.data.nomeLeilao ||
      parsed.data.responsavelId ||
      parsed.data.dataLeilao ||
      parsed.data.totalEsperadoBRL !== undefined
  );
  if (altersDetails && !canEditProductDescriptions(rbac.auth.role)) {
    return NextResponse.json(
      { error: 'Perfil Tesoureiro só pode alterar o status de repasse.' },
      { status: 403 }
    );
  }
  if (parsed.data.statusRepasse && rbac.auth.role === 'PARTNER' && !altersDetails) {
    return NextResponse.json(
      { error: 'Apenas Admin ou Tesouraria podem aprovar status de repasse.' },
      { status: 403 }
    );
  }

  const patch: Record<string, unknown> = {};
  if (parsed.data.nomeLeilao) patch.nomeLeilao = parsed.data.nomeLeilao;
  if (parsed.data.dataLeilao) patch.dataLeilao = parsed.data.dataLeilao;
  if (parsed.data.statusRepasse) patch.statusRepasse = parsed.data.statusRepasse;
  if (parsed.data.responsavelId) {
    const db = await ensureHydratedDatabase();
    const owner = db.profiles.find((p) => p.id === parsed.data.responsavelId);
    if (owner) {
      patch.responsavelId = owner.id;
      patch.responsavelNome = owner.nome;
    }
  }
  if (parsed.data.totalEsperadoBRL !== undefined) {
    const centavos = parseBRLToCentavos(parsed.data.totalEsperadoBRL);
    if (centavos === null) {
      return NextResponse.json({ error: 'Valor esperado inválido. Use vírgula.' }, { status: 400 });
    }
    patch.totalEsperadoCentavos = centavos;
  }

  const updated = await updateAuctionRecord(parsed.data.id, patch);
  if (!updated) return NextResponse.json({ error: 'Leilão não encontrado.' }, { status: 404 });
  return NextResponse.json({ item: updated });
}

export async function DELETE(request: Request) {
  const rbac = verifyRBAC(request, ['ADMIN', 'PARTNER']);
  if (!rbac.ok) return rbac.response;

  const { searchParams } = new URL(request.url);
  const id = (searchParams.get('id') ?? '').trim();
  if (!id) return NextResponse.json({ error: 'ID do leilão é obrigatório.' }, { status: 400 });

  const removed = await deleteAuctionRecord(id);
  if (!removed) return NextResponse.json({ error: 'Leilão não encontrado.' }, { status: 404 });
  return NextResponse.json({ deleted: true, id });
}
