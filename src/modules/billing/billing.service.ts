import { Request } from "express";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { idParamSchema } from "../patrimoine/schemas/patrimoine.schemas";

// La facture doit concerner un logement du bailleur connecté, sinon 404
export async function findOwnedInvoice(req: Request) {
  const { id } = idParamSchema.parse(req.params);
  const invoice = await prisma.invoice.findFirst({
    where: { id, lease: { unit: { building: { landlordId: req.user!.id } } } },
    include: { lease: { include: { tenant: true, unit: true } } },
  });
  if (!invoice) throw new AppError("Facture introuvable", 404);
  return invoice;
}

// Solde, arriérés, caution et historique d'un locataire
export async function situationDuLocataire(tenantId: string) {
  const factures = await prisma.invoice.findMany({
    where: { lease: { tenantId }, statut: { not: "ANNULEE" } },
    orderBy: [{ periode: "desc" }, { type: "asc" }],
    include: {
      payments: { orderBy: { payeLe: "desc" } },
      lease: { select: { unit: { select: { libelle: true } } } },
    },
  });

  const maintenant = new Date();
  const reste = (f: { montant: number; montantPaye: number }) => f.montant - f.montantPaye;
  const loyers = factures.filter((f) => f.type !== "CAUTION");
  const cautions = factures.filter((f) => f.type === "CAUTION");

  return {
    totalDu: loyers.reduce((s, f) => s + reste(f), 0),
    // arriérés : ce qui est dû et dont l'échéance est passée
    arrieres: loyers.filter((f) => f.echeance < maintenant).reduce((s, f) => s + reste(f), 0),
    cautionAttendue: cautions.reduce((s, f) => s + f.montant, 0),
    cautionVersee: cautions.reduce((s, f) => s + f.montantPaye, 0),
    factures,
  };
}