// "2026-12" à partir d'une date
export const periodeDe = (d: Date): string =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

// Premier loyer au prorata des jours restants dans le mois d'entrée
export function prorata(loyer: number, debut: Date): number {
  const joursDansMois = new Date(
    Date.UTC(debut.getUTCFullYear(), debut.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const restants = joursDansMois - debut.getUTCDate() + 1;
  return Math.round((loyer * restants) / joursDansMois);
}

// Échéance : le jour d'échéance du mois, ou la date d'entrée si elle est déjà passée
export function echeanceDuMois(debut: Date, jour: number): Date {
  const echeance = new Date(Date.UTC(debut.getUTCFullYear(), debut.getUTCMonth(), jour));
  return echeance < debut ? debut : echeance;
}