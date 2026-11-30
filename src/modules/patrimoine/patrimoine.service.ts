import { Request } from "express";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { idParamSchema } from "./schemas/patrimoine.schemas";

// Le bâtiment doit appartenir au bailleur connecté, sinon 404 (et non 403) :
// on ne révèle même pas que l'identifiant existe.
export async function findOwnedBuilding(req: Request) {
  const { id } = idParamSchema.parse(req.params);
  const building = await prisma.building.findFirst({
    where: { id, landlordId: req.user!.id },
  });
  if (!building) throw new AppError("Bâtiment introuvable", 404);
  return building;
}

export async function findOwnedUnit(req: Request) {
  const { id } = idParamSchema.parse(req.params);
  const unit = await prisma.unit.findFirst({
    where: { id, building: { landlordId: req.user!.id } },
  });
  if (!unit) throw new AppError("Logement introuvable", 404);
  return unit;
}

// Un logement avec son locataire actuel (pour le plan en cartes)
export const unitWithTenant = {
  id: true,
  libelle: true,
  type: true,
  loyer: true,
  statut: true,
  leases: {
    where: { statut: "ACTIF" as const },
    select: { id: true, loyer: true, tenant: { select: { id: true, nom: true } } },
  },
} as const;