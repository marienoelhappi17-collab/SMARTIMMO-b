import { z } from "zod";

const telephone = z
  .string()
  .trim()
  .regex(/^\+?[0-9]{8,15}$/, "Téléphone invalide (8 à 15 chiffres)");

export const createTenantSchema = z.object({
  nom: z.string().trim().min(1, "Le nom est obligatoire").max(100),
  telephone,
  email: z.email("E-mail invalide").toLowerCase().optional(),
  cni: z.string().trim().min(5, "CNI trop courte").max(30).optional(),
});

export const updateTenantSchema = createTenantSchema
  .partial()
  .refine((d) => Object.keys(d).length > 0, { message: "Au moins un champ est requis" });

export type CreateTenantInput = z.infer<typeof createTenantSchema>;
export type UpdateTenantInput = z.infer<typeof updateTenantSchema>;