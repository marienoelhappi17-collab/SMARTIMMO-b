import { Request } from "express";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { idParamSchema } from "./schemas/patrimoine.schemas";

// Le bail doit concerner un logement du bailleur connecté, sinon 404
export async function findOwnedLease(req: Request) {
  const { id } = idParamSchema.parse(req.params);
  const lease = await prisma.lease.findFirst({
    where: { id, unit: { building: { landlordId: req.user!.id } } },
  });
  if (!lease) throw new AppError("Bail introuvable", 404);
  return lease;
}

// Solde de tout compte : la caution versée compense ce que le locataire doit encore
export async function calculerSolde(leaseId: string) {
  const factures = await prisma.invoice.findMany({
    where: { leaseId, statut: { not: "ANNULEE" } },
  });
  const cautionVersee = factures.find((f) => f.type === "CAUTION")?.montantPaye ?? 0;
  const totalDu = factures
    .filter((f) => f.type !== "CAUTION")
    .reduce((somme, f) => somme + (f.montant - f.montantPaye), 0);

  return {
    cautionVersee,
    totalDu,
    aRestituer: Math.max(0, cautionVersee - totalDu),
    resteARegler: Math.max(0, totalDu - cautionVersee),
  };
}