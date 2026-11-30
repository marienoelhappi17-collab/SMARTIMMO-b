import crypto from "crypto";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import { hashToken } from "../../utils/jwt";

type TokenType = "EMAIL_VERIFICATION" | "PASSWORD_RESET" | "INVITATION";

// 48 h pour la vérification et l'invitation, 30 min pour la réinitialisation
const TTL_MS: Record<TokenType, number> = {
  EMAIL_VERIFICATION: 48 * 60 * 60 * 1000,
  PASSWORD_RESET: 30 * 60 * 1000,
  INVITATION: 48 * 60 * 60 * 1000,
};

// Crée un jeton, ne stocke que son empreinte, renvoie le jeton en clair (pour l'e-mail)
export async function createAuthToken(userId: string, type: TokenType): Promise<string> {
  // un seul lien valide à la fois par type
  await prisma.authToken.deleteMany({ where: { userId, type, usedAt: null } });

  const token = crypto.randomBytes(32).toString("hex");
  await prisma.authToken.create({
    data: {
      userId,
      type,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + TTL_MS[type]),
    },
  });
  return token;
}

// Vérifie le jeton, le marque comme utilisé, renvoie l'id de l'utilisateur
export async function consumeAuthToken(token: string, type: TokenType): Promise<string> {
  const invalide = new AppError("Lien invalide ou expiré", 400);

  const record = await prisma.authToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!record || record.type !== type) throw invalide;

  // updateMany conditionnel : deux clics simultanés ne peuvent pas utiliser le lien deux fois
  const { count } = await prisma.authToken.updateMany({
    where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  if (count === 0) throw invalide;

  return record.userId;
}