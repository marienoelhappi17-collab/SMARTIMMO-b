import { z } from "zod";

const TYPES_LOGEMENT = ["chambre", "studio", "appartement", "boutique"] as const;

export const idParamSchema = z.object({
  id: z.uuid("L'identifiant est invalide"),
});

export const createBuildingSchema = z.object({
  nom: z.string().trim().min(1, "Le nom est obligatoire").max(100),
  ville: z.string().trim().min(1, "La ville est obligatoire").max(100),
  quartier: z.string().trim().min(1, "Le quartier est obligatoire").max(100),
});

export const updateBuildingSchema = createBuildingSchema
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: "Au moins un champ est requis" });

export const createUnitSchema = z.object({
  libelle: z.string().trim().min(1, "Le libellé est obligatoire").max(50),
  type: z.enum(TYPES_LOGEMENT, "Type invalide (chambre, studio, appartement ou boutique)"),
  loyer: z
    .number("Le loyer doit être un nombre")
    .int("Le loyer doit être un entier (FCFA)")
    .positive("Le loyer doit être supérieur à 0")
    .max(100_000_000, "Loyer trop élevé"),
});

// Le statut OCCUPE est géré par les baux : on n'autorise ici que LIBRE et TRAVAUX
export const updateUnitSchema = createUnitSchema
  .partial()
  .extend({ statut: z.enum(["LIBRE", "TRAVAUX"], "Statut invalide").optional() })
  .refine((d) => Object.keys(d).length > 0, { message: "Au moins un champ est requis" });

export type CreateBuildingInput = z.infer<typeof createBuildingSchema>;
export type UpdateBuildingInput = z.infer<typeof updateBuildingSchema>;
export type CreateUnitInput = z.infer<typeof createUnitSchema>;
export type UpdateUnitInput = z.infer<typeof updateUnitSchema>;