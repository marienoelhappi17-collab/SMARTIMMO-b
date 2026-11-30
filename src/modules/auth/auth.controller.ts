import { Request, Response } from "express";
import bcrypt from "bcrypt";
import prisma from "../../config/prisma";
import { AppError } from "../../utils/app-error";
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../../utils/jwt";
import { consumeAuthToken, createAuthToken } from "./auth-token.service";
import { sendPasswordResetEmail, sendVerificationEmail } from "./auth.mails";
import {
  ChangePasswordInput,
  CreateLocataireInput,
  ForgotPasswordInput,
  LoginInput,
  RefreshTokenInput,
  RegisterInput,
  ResendVerificationInput,
  ResetPasswordInput,
  VerifyEmailInput,
  AcceptInviteInput,
} from "./schemas/auth.schemas";

const SALT_ROUNDS = 10;

// Colonnes autorisées à sortir : jamais passwordHash ni refreshToken
const publicUser = {
  id: true,
  nom: true,
  email: true,
  telephone: true,
  role: true,
  createdAt: true,
} as const;

export const register = async (req: Request, res: Response) => {
  const { nom, email, telephone, password, role } = req.body as RegisterInput;
  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  // E-mail déjà pris -> Prisma P2002 -> errorHandler -> 409
  const user = await prisma.user.create({
    data: { nom, email, telephone, passwordHash, role },
    select: publicUser,
  });

  const token = await createAuthToken(user.id, "EMAIL_VERIFICATION");
  await sendVerificationEmail(user.email, user.nom, token);

  res.status(201).json({
    success: true,
    message: "Compte créé. Un e-mail de vérification vous a été envoyé.",
    data: user,
  });
};

export const login = async (req: Request, res: Response) => {
  const { email, password } = req.body as LoginInput;
  const user = await prisma.user.findUnique({ where: { email } });

  // Même message que l'e-mail ou le mot de passe soit faux
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new AppError("Identifiants incorrects", 401);
  }

  // Testé APRÈS le mot de passe : on ne révèle pas si un compte existe
  if (!user.emailVerifiedAt) {
    throw new AppError("Veuillez vérifier votre e-mail avant de vous connecter", 403);
  }

  const accessToken = signAccessToken(user.id);
  const refreshToken = signRefreshToken(user.id);

  await prisma.user.update({
    where: { id: user.id },
    data: { refreshToken: hashToken(refreshToken) },
  });

  res.json({
    success: true,
    message: "Connexion réussie",
    data: {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        nom: user.nom,
        email: user.email,
        telephone: user.telephone,
        role: user.role,
      },
    },
  });
};

export const verifyEmail = async (req: Request, res: Response) => {
  const { token } = req.body as VerifyEmailInput;
  const userId = await consumeAuthToken(token, "EMAIL_VERIFICATION");

  await prisma.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });

  res.json({ success: true, message: "E-mail vérifié. Vous pouvez vous connecter." });
};

// Même réponse que le compte existe ou non
export const resendVerification = async (req: Request, res: Response) => {
  const { email } = req.body as ResendVerificationInput;
  const user = await prisma.user.findUnique({ where: { email } });

  if (user && !user.emailVerifiedAt) {
    const token = await createAuthToken(user.id, "EMAIL_VERIFICATION");
    await sendVerificationEmail(user.email, user.nom, token);
  }

  res.json({
    success: true,
    message: "Si ce compte existe et n'est pas vérifié, un e-mail vient d'être envoyé.",
  });
};

export const forgotPassword = async (req: Request, res: Response) => {
  const { email } = req.body as ForgotPasswordInput;
  const user = await prisma.user.findUnique({ where: { email } });

  if (user) {
    const token = await createAuthToken(user.id, "PASSWORD_RESET");
    await sendPasswordResetEmail(user.email, user.nom, token);
  }

  res.json({
    success: true,
    message: "Si ce compte existe, un e-mail de réinitialisation vient d'être envoyé.",
  });
};

export const resetPassword = async (req: Request, res: Response) => {
  const { token, newPassword } = req.body as ResetPasswordInput;
  const userId = await consumeAuthToken(token, "PASSWORD_RESET");

  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: await bcrypt.hash(newPassword, SALT_ROUNDS),
      refreshToken: null, // déconnecte les sessions ouvertes
    },
  });

  res.json({ success: true, message: "Mot de passe modifié. Vous pouvez vous connecter." });
};

export const refresh = async (req: Request, res: Response) => {
  const { refreshToken } = req.body as RefreshTokenInput;

  const userId = verifyRefreshToken(refreshToken); // invalide ou expiré -> 401
  const user = await prisma.user.findUnique({ where: { id: userId } });

  // Le jeton doit être celui actuellement enregistré (rotation)
  if (!user || user.refreshToken !== hashToken(refreshToken)) {
    throw new AppError("Refresh token invalide", 401);
  }

  const newAccessToken = signAccessToken(user.id);
  const newRefreshToken = signRefreshToken(user.id);

  await prisma.user.update({
    where: { id: user.id },
    data: { refreshToken: hashToken(newRefreshToken) },
  });

  res.json({
    success: true,
    message: "Jetons renouvelés",
    data: { accessToken: newAccessToken, refreshToken: newRefreshToken },
  });
};

export const logout = async (req: Request, res: Response) => {
  await prisma.user.update({
    where: { id: req.user!.id },
    data: { refreshToken: null },
  });
  res.json({ success: true, message: "Déconnecté" });
};

export const me = async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: publicUser,
  });
  if (!user) throw new AppError("Utilisateur introuvable", 404);

  res.json({ success: true, message: "Utilisateur courant", data: user });
};

export const changePassword = async (req: Request, res: Response) => {
  const { oldPassword, newPassword } = req.body as ChangePasswordInput;
  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) throw new AppError("Utilisateur introuvable", 404);

  if (!(await bcrypt.compare(oldPassword, user.passwordHash))) {
    // 400 et non 401 : le front déconnecte l'utilisateur sur une 401
    throw new AppError("Ancien mot de passe incorrect", 400);
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(newPassword, SALT_ROUNDS) },
  });

  res.json({ success: true, message: "Mot de passe modifié" });
};

// Réservé au bailleur : crée un compte LOCATAIRE (remplacé par l'invitation en phase 2)
export const createLocataire = async (req: Request, res: Response) => {
  const { nom, email, telephone, password } = req.body as CreateLocataireInput;

  const user = await prisma.user.create({
    data: {
      nom,
      email,
      telephone,
      passwordHash: await bcrypt.hash(password, SALT_ROUNDS),
      role: "LOCATAIRE",
      emailVerifiedAt: new Date(), // le bailleur se porte garant de l'adresse
    },
    select: publicUser,
  });

  res.status(201).json({ success: true, message: "Locataire créé", data: user });
};
// Le locataire choisit son mot de passe : son compte est activé et rattaché à sa fiche
export const acceptInvite = async (req: Request, res: Response) => {
  const { token, password } = req.body as AcceptInviteInput;
  const userId = await consumeAuthToken(token, "INVITATION");

  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: await bcrypt.hash(password, SALT_ROUNDS),
      emailVerifiedAt: new Date(), // le lien reçu par e-mail prouve l'adresse
    },
  });

  res.json({ success: true, message: "Compte activé. Vous pouvez vous connecter." });
};
