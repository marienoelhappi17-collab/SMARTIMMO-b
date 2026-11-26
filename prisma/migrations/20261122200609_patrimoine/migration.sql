
CREATE TYPE "UnitStatus" AS ENUM ('LIBRE', 'OCCUPE', 'TRAVAUX');


CREATE TYPE "LeaseStatus" AS ENUM ('ACTIF', 'TERMINE', 'RESILIE');


CREATE TYPE "InvoiceType" AS ENUM ('LOYER', 'CAUTION', 'EAU', 'ELECTRICITE', 'PENALITE', 'AUTRE');


CREATE TYPE "InvoiceStatus" AS ENUM ('IMPAYEE', 'PARTIELLE', 'PAYEE', 'ANNULEE');

ALTER TYPE "AuthTokenType" ADD VALUE 'INVITATION';


CREATE TABLE "Building" (
    "id" TEXT NOT NULL,
    "landlordId" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "ville" TEXT NOT NULL,
    "quartier" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Building_pkey" PRIMARY KEY ("id")
);


CREATE TABLE "Unit" (
    "id" TEXT NOT NULL,
    "buildingId" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "loyer" INTEGER NOT NULL,
    "statut" "UnitStatus" NOT NULL DEFAULT 'LIBRE',

    CONSTRAINT "Unit_pkey" PRIMARY KEY ("id")
);


CREATE TABLE "Tenant" (
    "id" TEXT NOT NULL,
    "landlordId" TEXT NOT NULL,
    "userId" TEXT,
    "nom" TEXT NOT NULL,
    "telephone" TEXT NOT NULL,
    "email" TEXT,
    "cni" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);


CREATE TABLE "Lease" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "dateDebut" TIMESTAMP(3) NOT NULL,
    "dateFin" TIMESTAMP(3),
    "loyer" INTEGER NOT NULL,
    "caution" INTEGER NOT NULL,
    "jourEcheance" INTEGER NOT NULL DEFAULT 5,
    "occupants" INTEGER NOT NULL DEFAULT 1,
    "statut" "LeaseStatus" NOT NULL DEFAULT 'ACTIF',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Lease_pkey" PRIMARY KEY ("id")
);


CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "leaseId" TEXT NOT NULL,
    "type" "InvoiceType" NOT NULL,
    "periode" TEXT NOT NULL,
    "montant" INTEGER NOT NULL,
    "montantPaye" INTEGER NOT NULL DEFAULT 0,
    "echeance" TIMESTAMP(3) NOT NULL,
    "statut" "InvoiceStatus" NOT NULL DEFAULT 'IMPAYEE',

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);


CREATE INDEX "Building_landlordId_idx" ON "Building"("landlordId");


CREATE UNIQUE INDEX "Unit_buildingId_libelle_key" ON "Unit"("buildingId", "libelle");


CREATE UNIQUE INDEX "Tenant_userId_key" ON "Tenant"("userId");


CREATE INDEX "Tenant_landlordId_idx" ON "Tenant"("landlordId");


CREATE INDEX "Lease_unitId_idx" ON "Lease"("unitId");


CREATE INDEX "Lease_tenantId_idx" ON "Lease"("tenantId");


CREATE UNIQUE INDEX "Invoice_leaseId_type_periode_key" ON "Invoice"("leaseId", "type", "periode");


ALTER TABLE "Building" ADD CONSTRAINT "Building_landlordId_fkey" FOREIGN KEY ("landlordId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "Unit" ADD CONSTRAINT "Unit_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "Building"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_landlordId_fkey" FOREIGN KEY ("landlordId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


ALTER TABLE "Lease" ADD CONSTRAINT "Lease_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "Lease" ADD CONSTRAINT "Lease_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_leaseId_fkey" FOREIGN KEY ("leaseId") REFERENCES "Lease"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "Lease_unitId_actif_key" ON "Lease"("unitId") WHERE "statut" = 'ACTIF';