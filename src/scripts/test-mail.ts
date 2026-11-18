import { sendMail } from "../utils/mailer";

const to = process.argv[2] ?? "test@example.com";

sendMail(to, "Test BailFacile", "<p>Si vous lisez ceci, Nodemailer fonctionne.</p>").then((ok) =>
  console.log(ok ? "Envoyé" : "Échec"),
);