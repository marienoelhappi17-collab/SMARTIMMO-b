import { Request, Response } from "express";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { findOwnedBuilding, findOwnedUnit, unitWithTenant } from "./patrimoine.service";
import type { CreateUnitInput, UpdateUnitInput } from "./schemas/patrimoine.schemas";

export const listUnits = async (req: Request, res: Response) => {
  const building = await findOwnedBuilding(req);
  const units = await prisma.unit.findMany({
    where: { buildingId: building.id },
    select: unitWithTenant,
    orderBy: { libelle: "asc" },
  });
  res.json({ success: true, message: "Liste des logements", data: units });
};

export const createUnit = async (req: Request, res: Response) => {
  const building = await findOwnedBuilding(req);
  const input = req.body as CreateUnitInput;

  const existe = await prisma.unit.findFirst({
    where: { buildingId: building.id, libelle: input.libelle },
  });
  if (existe) throw new AppError("Ce libellé existe déjà dans ce bâtiment", 409);

  const unit = await prisma.unit.create({ data: { ...input, buildingId: building.id } });
  res.status(201).json({ success: true, message: "Logement créé", data: unit });
};

export const getUnit = async (req: Request, res: Response) => {
  const owned = await findOwnedUnit(req);
  const unit = await prisma.unit.findUniqueOrThrow({
    where: { id: owned.id },
    select: { ...unitWithTenant, buildingId: true },
  });
  res.json({ success: true, message: "Logement trouvé", data: unit });
};

export const updateUnit = async (req: Request, res: Response) => {
  const unit = await findOwnedUnit(req);
  const input = req.body as UpdateUnitInput;

  // Le statut d'un logement occupé suit son bail : il ne se modifie pas à la main
  if (input.statut !== undefined && unit.statut === "OCCUPE") {
    throw new AppError("Logement occupé : résiliez d'abord le bail", 409);
  }

  if (input.libelle && input.libelle !== unit.libelle) {
    const existe = await prisma.unit.findFirst({
      where: { buildingId: unit.buildingId, libelle: input.libelle },
    });
    if (existe) throw new AppError("Ce libellé existe déjà dans ce bâtiment", 409);
  }

  // Le loyer d'un bail en cours reste figé : seul le loyer des futurs baux change
  const updated = await prisma.unit.update({ where: { id: unit.id }, data: input });
  res.json({ success: true, message: "Logement modifié", data: updated });
};

export const deleteUnit = async (req: Request, res: Response) => {
  const unit = await findOwnedUnit(req);

  const baux = await prisma.lease.count({ where: { unitId: unit.id } });
  if (baux > 0) {
    throw new AppError("Ce logement a un historique de baux : suppression impossible", 409);
  }

  await prisma.unit.delete({ where: { id: unit.id } });
  res.json({ success: true, message: "Logement supprimé" });
};