import { z } from "zod";

const periode = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Période invalide (AAAA-MM)");

export const generateInvoicesSchema = z.object({ periode });

export const listInvoicesQuerySchema = z.object({
  periode: periode.optional(),
  statut: z.enum(["IMPAYEE", "PARTIELLE", "PAYEE", "ANNULEE"]).optional(),
});

export const createPaymentSchema = z.object({
  montant: z
    .number("Le montant doit être un nombre")
    .int("Entier attendu (FCFA)")
    .positive("Le montant doit être supérieur à 0"),
  mode: z.enum(["ESPECES", "MOBILE_MONEY", "VIREMENT", "AUTRE"], "Mode de paiement invalide"),
  reference: z.string().trim().max(60).optional(),
});

export type GenerateInvoicesInput = z.infer<typeof generateInvoicesSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;