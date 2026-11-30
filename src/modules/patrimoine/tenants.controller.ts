import crypto from "crypto";
import bcrypt from "bcrypt";
import { Request, Response } from "express";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { createAuthToken } from "../auth/auth-token.service";
import { sendInvitationEmail } from "../auth/auth.mails";
import { findOwnedTenant } from "./tenants.service";
import type { CreateTenantInput, UpdateTenantInput } from "./schemas/tenants.schemas";

const tenantSelect = {
  id: true,
  nom: true,
  telephone: true,
  email: true,
  cni: true,
  createdAt: true,
  user: { select: { emailVerifiedAt: true } },
  leases: {
    where: { statut: "ACTIF" as const },
    select: {
      id: true,
      loyer: true,
      unit: { select: { libelle: true, building: { select: { nom: true } } } },
    },
  },
} as const;

// AUCUN : pas de compte, INVITE : lien envoyé, ACTIF : compte activé
function withCompte<T extends { user: { emailVerifiedAt: Date | null } | null }>(t: T) {
  const { user, ...rest } = t;
  const statutCompte = !user ? "AUCUN" : user.emailVerifiedAt ? "ACTIF" : "INVITE";
  return { ...rest, statutCompte };
}

export const listTenants = async (req: Request, res: Response) => {
  const tenants = await prisma.tenant.findMany({
    where: { landlordId: req.user!.id },
    orderBy: { nom: "asc" },
    select: tenantSelect,
  });
  res.json({ success: true, message: "Liste des locataires", data: tenants.map(withCompte) });
};

export const createTenant = async (req: Request, res: Response) => {
  const tenant = await prisma.tenant.create({
    data: { ...(req.body as CreateTenantInput), landlordId: req.user!.id },
    select: tenantSelect,
  });
  res.status(201).json({ success: true, message: "Locataire créé", data: withCompte(tenant) });
};

export const getTenant = async (req: Request, res: Response) => {
  const owned = await findOwnedTenant(req);
  const tenant = await prisma.tenant.findUniqueOrThrow({
    where: { id: owned.id },
    select: {
      ...tenantSelect,
      // historique complet des baux (la fiche locataire)
      leases: {
        orderBy: { dateDebut: "desc" },
        select: {
          id: true,
          statut: true,
          loyer: true,
          dateDebut: true,
          dateFin: true,
          unit: { select: { libelle: true, building: { select: { nom: true } } } },
        },
      },
    },
  });
  res.json({ success: true, message: "Locataire trouvé", data: withCompte(tenant) });
};

export const updateTenant = async (req: Request, res: Response) => {
  const tenant = await findOwnedTenant(req);
  const input = req.body as UpdateTenantInput;

  // Le compte est lié à l'adresse e-mail : on ne la change plus après l'invitation
  if (input.email !== undefined && tenant.userId && input.email !== tenant.email) {
    throw new AppError("Un compte est déjà lié à ce locataire : l'e-mail ne peut plus changer", 409);
  }

  const updated = await prisma.tenant.update({
    where: { id: tenant.id },
    data: input,
    select: tenantSelect,
  });
  res.json({ success: true, message: "Locataire modifié", data: withCompte(updated) });
};

export const inviteTenant = async (req: Request, res: Response) => {
  const tenant = await findOwnedTenant(req);
  if (!tenant.email) {
    throw new AppError("Renseignez d'abord l'e-mail du locataire", 400);
  }

  let userId = tenant.userId;

  if (userId) {
    const compte = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (compte.emailVerifiedAt) {
      throw new AppError("Ce locataire a déjà activé son compte", 409);
    }
    // sinon : invitation déjà envoyée, on la renvoie avec un nouveau lien
  } else {
    const pris = await prisma.user.findUnique({ where: { email: tenant.email } });
    if (pris) throw new AppError("Cette adresse e-mail est déjà utilisée par un compte", 409);

    // Compte « en attente » : mot de passe aléatoire, inutilisable tant que le lien n'est pas ouvert
    const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
    const nouveau = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          nom: tenant.nom,
          email: tenant.email!,
          telephone: tenant.telephone,
          passwordHash,
          role: "LOCATAIRE",
        },
      });
      await tx.tenant.update({ where: { id: tenant.id }, data: { userId: user.id } });
      return user;
    });
    userId = nouveau.id;
  }

  const bailleur = await prisma.user.findUniqueOrThrow({
    where: { id: req.user!.id },
    select: { nom: true },
  });
  const token = await createAuthToken(userId, "INVITATION");
  await sendInvitationEmail(tenant.email, tenant.nom, bailleur.nom, token);

  res.json({ success: true, message: "Invitation envoyée (lien valable 48 h)" });
};