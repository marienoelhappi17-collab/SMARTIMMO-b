import { Request, Response } from "express";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { findOwnedBuilding, unitWithTenant } from "./patrimoine.service";
import type { CreateBuildingInput, UpdateBuildingInput } from "./schemas/patrimoine.schemas";

function stats(statuts: { statut: string }[]) {
  const nbLogements = statuts.length;
  const nbOccupes = statuts.filter((u) => u.statut === "OCCUPE").length;
  return {
    nbLogements,
    nbOccupes,
    tauxOccupation: nbLogements ? Math.round((nbOccupes * 100) / nbLogements) : 0,
  };
}

export const listBuildings = async (req: Request, res: Response) => {
  const buildings = await prisma.building.findMany({
    where: { landlordId: req.user!.id },
    orderBy: { createdAt: "desc" },
    include: { units: { select: { statut: true } } },
  });

  const data = buildings.map(({ units, ...b }) => ({ ...b, ...stats(units) }));
  res.json({ success: true, message: "Liste des bâtiments", data });
};

export const getBuilding = async (req: Request, res: Response) => {
  const owned = await findOwnedBuilding(req);
  const building = await prisma.building.findUniqueOrThrow({
    where: { id: owned.id },
    include: { units: { select: unitWithTenant, orderBy: { libelle: "asc" } } },
  });

  res.json({
    success: true,
    message: "Bâtiment trouvé",
    data: { ...building, ...stats(building.units) },
  });
};

export const createBuilding = async (req: Request, res: Response) => {
  const building = await prisma.building.create({
    data: { ...(req.body as CreateBuildingInput), landlordId: req.user!.id },
  });
  res.status(201).json({ success: true, message: "Bâtiment créé", data: building });
};

export const updateBuilding = async (req: Request, res: Response) => {
  const building = await findOwnedBuilding(req);
  const updated = await prisma.building.update({
    where: { id: building.id },
    data: req.body as UpdateBuildingInput,
  });
  res.json({ success: true, message: "Bâtiment modifié", data: updated });
};

export const deleteBuilding = async (req: Request, res: Response) => {
  const building = await findOwnedBuilding(req);

  // On ne détruit jamais l'historique des baux
  const baux = await prisma.lease.count({ where: { unit: { buildingId: building.id } } });
  if (baux > 0) {
    throw new AppError("Ce bâtiment a un historique de baux : suppression impossible", 409);
  }

  await prisma.$transaction([
    prisma.unit.deleteMany({ where: { buildingId: building.id } }),
    prisma.building.delete({ where: { id: building.id } }),
  ]);
  res.json({ success: true, message: "Bâtiment supprimé" });
};