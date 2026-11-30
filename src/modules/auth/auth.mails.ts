import { env } from "../../config/env";
import { escapeHtml } from "../../utils/escape-html";
import { sendMail } from "../../utils/mailer";

export async function sendVerificationEmail(to: string, nom: string, token: string) {
  const lien = `${env.APP_URL}/verify-email?token=${token}`;
  await sendMail(
    to,
    "Vérifiez votre adresse e-mail",
    `<p>Bonjour ${escapeHtml(nom)},</p>
     <p>Confirmez votre adresse e-mail (lien valable 48 h) :</p>
     <p><a href="${lien}">Vérifier mon e-mail</a></p>`,
  );
}

export async function sendPasswordResetEmail(to: string, nom: string, token: string) {
  const lien = `${env.APP_URL}/reset-password?token=${token}`;
  await sendMail(
    to,
    "Réinitialisation de votre mot de passe",
    `<p>Bonjour ${escapeHtml(nom)},</p>
     <p>Choisissez un nouveau mot de passe (lien valable 30 minutes, à usage unique) :</p>
     <p><a href="${lien}">Réinitialiser mon mot de passe</a></p>
     <p>Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p>`,
  );
}

export async function sendInvitationEmail(
  to: string,
  nom: string,
  bailleur: string,
  token: string,
) {
  const lien = `${env.APP_URL}/accept-invite?token=${token}`;
  await sendMail(
    to,
    "Invitation à ouvrir votre espace locataire",
    `<p>Bonjour ${escapeHtml(nom)},</p>
     <p>${escapeHtml(bailleur)} vous invite à ouvrir votre espace locataire sur SmartImmo (lien valable 48 h) :</p>
     <p><a href="${lien}">Activer mon compte</a></p>`,
  );
}