import { Request, Response } from "express";
import prisma from "../../config/prisma";
import { Prisma } from "../../generated/prisma/client";
import { AppError } from "../../utils/app-error";
import { echeanceDuMois, periodeDe, prorata } from "./lease.utils";
import { calculerSolde, findOwnedLease } from "./leases.service";
import z from "zod";
import type { CreateLeaseInput, TerminateLeaseInput } from "./schemas/leases.schemas";

const leaseSummary = {
  id: true,
  statut: true,
  loyer: true,
  caution: true,
  dateDebut: true,
  dateFin: true,
  unit: { select: { libelle: true, building: { select: { nom: true } } } },
  tenant: { select: { id: true, nom: true } },
} as const;

export const listLeases = async (req: Request, res: Response) => {
  const statut = z.enum(["ACTIF", "TERMINE", "RESILIE"]).optional().parse(req.query.statut);
  const leases = await prisma.lease.findMany({
    where: { unit: { building: { landlordId: req.user!.id } }, ...(statut ? { statut } : {}) },
    orderBy: { createdAt: "desc" },
    select: leaseSummary,
  });
  res.json({ success: true, message: "Liste des baux", data: leases });
};

export const getLease = async (req: Request, res: Response) => {
  const owned = await findOwnedLease(req);
  const lease = await prisma.lease.findUniqueOrThrow({
    where: { id: owned.id },
    include: {
      invoices: { orderBy: [{ periode: "asc" }, { type: "asc" }] },
      unit: { select: { libelle: true, building: { select: { nom: true } } } },
      tenant: { select: { id: true, nom: true, telephone: true } },
    },
  });
  res.json({
    success: true,
    message: "Bail trouvé",
    data: { ...lease, solde: await calculerSolde(lease.id) },
  });
};

export const createLease = async (req: Request, res: Response) => {
  const input = req.body as CreateLeaseInput;
  const landlordId = req.user!.id;

  // Le logement et le locataire doivent appartenir au bailleur : sinon 404
  const unit = await prisma.unit.findFirst({
    where: { id: input.unitId, building: { landlordId } },
  });
  if (!unit) throw new AppError("Logement introuvable", 404);
  const tenant = await prisma.tenant.findFirst({ where: { id: input.tenantId, landlordId } });
  if (!tenant) throw new AppError("Locataire introuvable", 404);

  const loyer = input.loyer ?? unit.loyer; // figé à la signature

  // Tout réussit ou rien n'est enregistré
  const lease = await prisma.$transaction(async (tx) => {
    // Verrou atomique : seul un logement LIBRE peut être loué, même si deux requêtes arrivent ensemble
    const { count } = await tx.unit.updateMany({
      where: { id: unit.id, statut: "LIBRE" },
      data: { statut: "OCCUPE" },
    });
    if (count === 0) throw new AppError("Ce logement n'est pas libre", 409);

    const bail = await tx.lease.create({
      data: {
        unitId: unit.id,
        tenantId: tenant.id,
        dateDebut: input.dateDebut,
        loyer,
        caution: input.caution,
        jourEcheance: input.jourEcheance,
        occupants: input.occupants,
      },
    });

    const periode = periodeDe(input.dateDebut);
    const factures: Prisma.InvoiceCreateManyInput[] = [
      {
        leaseId: bail.id,
        type: "LOYER",
        periode,
        montant: prorata(loyer, input.dateDebut),
        echeance: echeanceDuMois(input.dateDebut, input.jourEcheance),
      },
    ];
    if (input.caution > 0) {
      factures.push({
        leaseId: bail.id,
        type: "CAUTION",
        periode,
        montant: input.caution,
        echeance: input.dateDebut,
      });
    }
    await tx.invoice.createMany({ data: factures });

    return tx.lease.findUniqueOrThrow({
      where: { id: bail.id },
      include: {
        invoices: true,
        unit: { select: { libelle: true } },
        tenant: { select: { nom: true } },
      },
    });
  });

  res.status(201).json({ success: true, message: "Bail créé", data: lease });
};

export const terminateLease = async (req: Request, res: Response) => {
  const lease = await findOwnedLease(req);
  if (lease.statut !== "ACTIF") throw new AppError("Ce bail n'est plus actif", 409);

  const { dateFin } = req.body as TerminateLeaseInput;
  const fin = dateFin ?? new Date(new Date().toISOString().slice(0, 10));
  if (fin < lease.dateDebut) {
    throw new AppError("La date de fin précède le début du bail", 400);
  }

  await prisma.$transaction([
    prisma.lease.update({ where: { id: lease.id }, data: { statut: "RESILIE", dateFin: fin } }),
    prisma.unit.update({ where: { id: lease.unitId }, data: { statut: "LIBRE" } }),
  ]);

  res.json({
    success: true,
    message: "Bail résilié",
    data: { solde: await calculerSolde(lease.id) },
  });
};