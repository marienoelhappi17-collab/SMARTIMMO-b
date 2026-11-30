import { z } from "zod";

const date = (message: string) => z.iso.date(message).transform((s) => new Date(s));

export const createLeaseSchema = z.object({
  unitId: z.uuid("Logement invalide"),
  tenantId: z.uuid("Locataire invalide"),
  dateDebut: date("Date invalide (AAAA-MM-JJ)"),
  // si absent : le loyer actuel du logement, figé à la signature
  loyer: z.number("Le loyer doit être un nombre").int().positive("Le loyer doit être supérieur à 0").max(100_000_000).optional(),
  caution: z.number("La caution doit être un nombre").int("Entier attendu (FCFA)").min(0, "La caution ne peut pas être négative").max(100_000_000),
  jourEcheance: z.number().int().min(1, "Entre 1 et 28").max(28, "Entre 1 et 28").default(5),
  occupants: z.number().int().min(1, "Au moins 1 occupant").max(20).default(1),
});

export const terminateLeaseSchema = z
  .object({ dateFin: date("Date invalide (AAAA-MM-JJ)").optional() })
  .default({});

export type CreateLeaseInput = z.infer<typeof createLeaseSchema>;
export type TerminateLeaseInput = z.infer<typeof terminateLeaseSchema>;