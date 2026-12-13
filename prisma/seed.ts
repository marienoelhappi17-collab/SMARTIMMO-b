import bcrypt from "bcrypt";
import prisma from "../src/config/prisma";
import type { Role } from "../src/generated/prisma/client";

const MOT_DE_PASSE = "Password123!";

// Date d'échéance : le 5 du mois de la période "AAAA-MM"
const echeance = (periode: string, jour = 5) => {
  const [annee, mois] = periode.split("-").map(Number);
  return new Date(Date.UTC(annee, mois - 1, jour));
};

async function compte(email: string, nom: string, telephone: string, role: Role, passwordHash: string) {
  const emailVerifiedAt = new Date();
  return prisma.user.upsert({
    where: { email },
    update: { emailVerifiedAt },
    create: { nom, email, telephone, passwordHash, role, emailVerifiedAt },
  });
}

async function bail(unitId: string, tenantId: string, dateDebut: string, loyer: number, caution: number) {
  const b = await prisma.lease.create({
    data: { unitId, tenantId, dateDebut: new Date(dateDebut), loyer, caution, jourEcheance: 5, occupants: 1 },
  });
  await prisma.unit.update({ where: { id: unitId }, data: { statut: "OCCUPE" } });
  return b;
}

// Une facture, avec son paiement si une partie (ou la totalité) est déjà réglée
async function facture(
  leaseId: string,
  type: "LOYER" | "CAUTION",
  periode: string,
  montant: number,
  paye: number,
) {
  const statut = paye === 0 ? "IMPAYEE" : paye >= montant ? "PAYEE" : "PARTIELLE";
  return prisma.invoice.create({
    data: {
      leaseId,
      type,
      periode,
      montant,
      montantPaye: paye,
      statut,
      echeance: echeance(periode),
      ...(paye > 0
        ? { payments: { create: [{ montant: paye, mode: "MOBILE_MONEY" as const, reference: `OM-${periode}` }] } }
        : {}),
    },
  });
}

const main = async () => {
  const passwordHash = await bcrypt.hash(MOT_DE_PASSE, 10);

  // Comptes de base : un par rôle, plus un second bailleur pour prouver le cloisonnement
  const bailleur = await compte("bailleur@test.com", "Bailleur Test", "690000001", "BAILLEUR", passwordHash);
  await compte("locataire@test.com", "Locataire Test", "690000002", "LOCATAIRE", passwordHash);
  await compte("bailleur2@test.com", "Bailleur Deux", "690000003", "BAILLEUR", passwordHash);

  // Données de démonstration : créées une seule fois
  const existe = await prisma.building.findFirst({
    where: { landlordId: bailleur.id, nom: "Résidence Les Palmiers" },
  });
  if (existe) {
    console.log("Seed done (données de démo déjà présentes)");
    return;
  }

  const palmiers = await prisma.building.create({
    data: {
      landlordId: bailleur.id,
      nom: "Résidence Les Palmiers",
      ville: "Douala",
      quartier: "Bonamoussadi",
      units: {
        create: [
          { libelle: "Ch. 1", type: "chambre", loyer: 45000 },
          { libelle: "Ch. 2", type: "chambre", loyer: 45000 },
          { libelle: "Studio A", type: "studio", loyer: 60000 },
          { libelle: "Appt B", type: "appartement", loyer: 120000 },
        ],
      },
    },
    include: { units: true },
  });

  await prisma.building.create({
    data: {
      landlordId: bailleur.id,
      nom: "Immeuble Akwa",
      ville: "Douala",
      quartier: "Akwa",
      units: {
        create: [
          { libelle: "Boutique 1", type: "boutique", loyer: 80000 },
          { libelle: "Ch. 5", type: "chambre", loyer: 40000, statut: "TRAVAUX" },
        ],
      },
    },
  });

  const unite = (libelle: string) => palmiers.units.find((u) => u.libelle === libelle)!;

  // Aïcha a déjà un compte actif (espace locataire en lecture seule)
  const compteAicha = await compte("aicha@demo.test", "Aïcha Ngono", "690000070", "LOCATAIRE", passwordHash);
  const aicha = await prisma.tenant.create({
    data: { landlordId: bailleur.id, userId: compteAicha.id, nom: "Aïcha Ngono", telephone: "690000070", email: "aicha@demo.test" },
  });
  const paul = await prisma.tenant.create({
    data: { landlordId: bailleur.id, nom: "Paul Essomba", telephone: "690000071", email: "paul@demo.test" },
  });
  const marie = await prisma.tenant.create({
    data: { landlordId: bailleur.id, nom: "Marie Tchoua", telephone: "690000072", email: "marie@demo.test" },
  });

  // Aïcha : à jour jusqu'en novembre, décembre payé en partie
  const bailAicha = await bail(unite("Ch. 1").id, aicha.id, "2026-10-01", 45000, 90000);
  await facture(bailAicha.id, "CAUTION", "2026-10", 90000, 90000);
  await facture(bailAicha.id, "LOYER", "2026-10", 45000, 45000);
  await facture(bailAicha.id, "LOYER", "2026-11", 45000, 45000);
  await facture(bailAicha.id, "LOYER", "2026-12", 45000, 20000);

  // Paul : deux loyers impayés, donc des arriérés
  const bailPaul = await bail(unite("Ch. 2").id, paul.id, "2026-11-01", 45000, 90000);
  await facture(bailPaul.id, "CAUTION", "2026-11", 90000, 90000);
  await facture(bailPaul.id, "LOYER", "2026-11", 45000, 0);
  await facture(bailPaul.id, "LOYER", "2026-12", 45000, 0);

  // Marie : entrée en décembre, caution versée en partie
  const bailMarie = await bail(unite("Studio A").id, marie.id, "2026-12-01", 60000, 120000);
  await facture(bailMarie.id, "CAUTION", "2026-12", 120000, 60000);
  await facture(bailMarie.id, "LOYER", "2026-12", 60000, 0);

  console.log("Seed done (comptes et données de démo créés)");
};

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
