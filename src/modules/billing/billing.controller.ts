import { Request, Response } from "express";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { findOwnedTenant } from "../patrimoine/tenants.service";
import { sendPaymentEmail, sendReminderEmail } from "./billing.mails";
import { findOwnedInvoice, situationDuLocataire } from "./billing.service";
import {
  listInvoicesQuerySchema,
  type CreatePaymentInput,
  type GenerateInvoicesInput,
} from "./schemas/billing.schemas";

// Génère les loyers d'un mois : peut être relancé sans jamais créer de doublon
export const generateInvoices = async (req: Request, res: Response) => {
  const { periode } = req.body as GenerateInvoicesInput;
  const [annee, mois] = periode.split("-").map(Number);
  const debutMois = new Date(Date.UTC(annee, mois - 1, 1));
  const finMois = new Date(Date.UTC(annee, mois, 0));

  const baux = await prisma.lease.findMany({
    where: {
      statut: "ACTIF",
      unit: { building: { landlordId: req.user!.id } },
      dateDebut: { lte: finMois },
      OR: [{ dateFin: null }, { dateFin: { gte: debutMois } }],
    },
  });

  // la contrainte unique (bail, type, période) + skipDuplicates garantit l'absence de doublon
  const { count } = await prisma.invoice.createMany({
    data: baux.map((b) => ({
      leaseId: b.id,
      type: "LOYER" as const,
      periode,
      montant: b.loyer,
      echeance: new Date(Date.UTC(annee, mois - 1, b.jourEcheance)),
    })),
    skipDuplicates: true,
  });

  res.json({
    success: true,
    message: `Loyers de ${periode} générés`,
    data: { periode, baux: baux.length, crees: count, dejaExistants: baux.length - count },
  });
};

export const listInvoices = async (req: Request, res: Response) => {
  const { periode, statut } = listInvoicesQuerySchema.parse(req.query);

  const invoices = await prisma.invoice.findMany({
    where: {
      lease: { unit: { building: { landlordId: req.user!.id } } },
      ...(periode ? { periode } : {}),
      ...(statut ? { statut } : {}),
    },
    orderBy: [{ periode: "desc" }, { echeance: "asc" }],
    select: {
      id: true,
      type: true,
      periode: true,
      montant: true,
      montantPaye: true,
      echeance: true,
      statut: true,
      lease: {
        select: {
          id: true,
          unit: { select: { libelle: true, building: { select: { nom: true } } } },
          tenant: { select: { id: true, nom: true } },
        },
      },
    },
  });

  const actives = invoices.filter((f) => f.statut !== "ANNULEE");
  res.json({
    success: true,
    message: "Liste des loyers",
    data: {
      invoices,
      attendu: actives.reduce((s, f) => s + f.montant, 0),
      encaisse: actives.reduce((s, f) => s + f.montantPaye, 0),
    },
  });
};

export const createPayment = async (req: Request, res: Response) => {
  const invoice = await findOwnedInvoice(req);
  const input = req.body as CreatePaymentInput;

  const resultat = await prisma.$transaction(async (tx) => {
    const f = await tx.invoice.findUniqueOrThrow({ where: { id: invoice.id } });
    if (f.statut === "ANNULEE") throw new AppError("Cette facture est annulée", 409);

    const reste = f.montant - f.montantPaye;
    if (reste <= 0) throw new AppError("Cette facture est déjà soldée", 409);
    if (input.montant > reste) {
      throw new AppError(`Montant supérieur au reste dû (${reste} FCFA)`, 409);
    }

    const nouveau = f.montantPaye + input.montant;
    const statut = nouveau === f.montant ? ("PAYEE" as const) : ("PARTIELLE" as const);

    // Verrou optimiste : si un autre paiement est passé entre-temps, on refuse
    const { count } = await tx.invoice.updateMany({
      where: { id: f.id, montantPaye: f.montantPaye },
      data: { montantPaye: nouveau, statut },
    });
    if (count === 0) throw new AppError("Un autre paiement vient d'être enregistré, réessayez", 409);

    const paiement = await tx.payment.create({
      data: {
        invoiceId: f.id,
        montant: input.montant,
        mode: input.mode,
        reference: input.reference,
      },
    });
    return { paiement, reste: f.montant - nouveau, statut };
  });

  const { tenant, unit } = invoice.lease;
  const emailEnvoye = tenant.email
    ? await sendPaymentEmail(tenant.email, tenant.nom, input.montant, resultat.reste, invoice.periode, unit.libelle)
    : false;

  res.status(201).json({
    success: true,
    message: "Paiement enregistré",
    data: { ...resultat, emailEnvoye },
  });
};

export const remindInvoice = async (req: Request, res: Response) => {
  const invoice = await findOwnedInvoice(req);
  if (invoice.statut !== "IMPAYEE" && invoice.statut !== "PARTIELLE") {
    throw new AppError("Cette facture n'a pas besoin de rappel", 409);
  }

  const { tenant, unit } = invoice.lease;
  if (!tenant.email) throw new AppError("Ce locataire n'a pas d'adresse e-mail", 400);

  const ok = await sendReminderEmail(
    tenant.email,
    tenant.nom,
    invoice.montant - invoice.montantPaye,
    invoice.periode,
    unit.libelle,
  );
  if (!ok) throw new AppError("Envoi de l'e-mail impossible", 502);

  res.json({ success: true, message: "Rappel envoyé" });
};

// Pour le bailleur : la situation d'un de ses locataires
export const getTenantSituation = async (req: Request, res: Response) => {
  const tenant = await findOwnedTenant(req);
  const situation = await situationDuLocataire(tenant.id);
  res.json({
    success: true,
    message: "Situation du locataire",
    data: { locataire: { id: tenant.id, nom: tenant.nom }, ...situation },
  });
};

// Pour le locataire connecté : uniquement SES données
export const mySituation = async (req: Request, res: Response) => {
  const tenant = await prisma.tenant.findUnique({
    where: { userId: req.user!.id },
    include: {
      leases: {
        where: { statut: "ACTIF" },
        select: {
          id: true,
          loyer: true,
          jourEcheance: true,
          unit: { select: { libelle: true, building: { select: { nom: true } } } },
        },
      },
    },
  });
  if (!tenant) throw new AppError("Aucun dossier locataire n'est lié à ce compte", 404);

  const { leases, ...fiche } = tenant;
  const situation = await situationDuLocataire(tenant.id);
  res.json({
    success: true,
    message: "Ma situation",
    data: { locataire: { nom: fiche.nom }, baux: leases, ...situation },
  });
};