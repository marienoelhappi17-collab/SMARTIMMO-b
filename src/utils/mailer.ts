import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { env } from "../config/env";

let transporter: Transporter | null = null;

async function getTransporter(): Promise<Transporter> {
  if (transporter) return transporter;

  if (env.SMTP_HOST) {
    // Vrai serveur SMTP (Mailtrap, production...)
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    });
  } else {
    // Développement : compte de test Ethereal créé automatiquement
    const account = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: "smtp.ethereal.email",
      port: 587,
      secure: false,
      auth: { user: account.user, pass: account.pass },
    });
    console.log("[MAIL] Compte de test Ethereal créé");
  }
  return transporter;
}

// Ne lève jamais d'erreur : un e-mail raté ne doit pas faire échouer une inscription
export async function sendMail(to: string, subject: string, html: string): Promise<boolean> {
  try {
    const t = await getTransporter();
    const info = await t.sendMail({ from: env.MAIL_FROM, to, subject, html });
    const apercu = nodemailer.getTestMessageUrl(info);
    if (apercu) console.log("[MAIL] Aperçu :", apercu);
    return true;
  } catch (err) {
    console.error("[MAIL]", err instanceof Error ? err.message : err);
    return false;
  }
}