import { escapeHtml } from "../../utils/escape-html";
import { sendMail } from "../../utils/mailer";

const fcfa = (n: number) => `${new Intl.NumberFormat("fr-FR").format(n)} FCFA`;

export function sendPaymentEmail(
  to: string,
  nom: string,
  montant: number,
  reste: number,
  periode: string,
  logement: string,
) {
  return sendMail(
    to,
    `Paiement reçu pour ${periode}`,
    `<p>Bonjour ${escapeHtml(nom)},</p>
     <p>Nous avons bien reçu votre paiement de <strong>${fcfa(montant)}</strong> pour le loyer de ${escapeHtml(periode)} (${escapeHtml(logement)}).</p>
     <p>${reste > 0 ? `Il vous reste <strong>${fcfa(reste)}</strong> à régler.` : "Votre loyer est entièrement réglé. Merci !"}</p>`,
  );
}

export function sendReminderEmail(
  to: string,
  nom: string,
  reste: number,
  periode: string,
  logement: string,
) {
  return sendMail(
    to,
    `Rappel : loyer de ${periode}`,
    `<p>Bonjour ${escapeHtml(nom)},</p>
     <p>Sauf erreur de notre part, il reste <strong>${fcfa(reste)}</strong> à régler pour le loyer de ${escapeHtml(periode)} (${escapeHtml(logement)}).</p>
     <p>Merci de régulariser votre situation dès que possible.</p>`,
  );
}