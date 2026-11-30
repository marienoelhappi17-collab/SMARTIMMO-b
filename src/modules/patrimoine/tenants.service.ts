import { Request } from "express";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { idParamSchema } from "./schemas/patrimoine.schemas";

// La fiche doit appartenir au bailleur connecté, sinon 404
export async function findOwnedTenant(req: Request) {
  const { id } = idParamSchema.parse(req.params);
  const tenant = await prisma.tenant.findFirst({
    where: { id, landlordId: req.user!.id },
  });
  if (!tenant) throw new AppError("Locataire introuvable", 404);
  return tenant;
}