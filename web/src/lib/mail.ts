import "server-only";
import nodemailer from "nodemailer";
import { InputError } from "./db";

type Message = "verify_email" | "reset_password" | "change_email" | "approved" | "rejected" | "revoked";
const wording: Record<Message, [string,string]> = {
  verify_email: ["Confirm your Lexeme email", "Open the link to confirm your email address."],
  reset_password: ["Reset your Lexeme password", "Open the link to choose a new password."],
  change_email: ["Confirm your new email address", "Open the link to update the email address on your Lexeme account."],
  approved: ["Your Early Access request was approved", "Sign in to see the builds available to your account."],
  rejected: ["Your Early Access request was reviewed", "Sign in to see the decision and your request history."],
  revoked: ["Your Early Access status has changed", "Sign in to review the current status of your access."],
};

export function mailConfig() {
  const { SMTP_URL, EMAIL_FROM, APP_ORIGIN } = process.env;
  if (!SMTP_URL || !EMAIL_FROM || !APP_ORIGIN) throw new InputError("Email delivery is currently unavailable.");
  const origin = new URL(APP_ORIGIN);
  const local = ["localhost","127.0.0.1","[::1]"].includes(origin.hostname);
  if (origin.protocol !== "https:" && !(local && origin.protocol === "http:")) throw new Error("Invalid APP_ORIGIN");
  const smtp = new URL(SMTP_URL);
  if (!["smtp:","smtps:"].includes(smtp.protocol)) throw new Error("Invalid SMTP_URL");
  const secure = smtp.protocol === "smtps:";
  const localSmtp = ["localhost","127.0.0.1","[::1]"].includes(smtp.hostname);
  return { origin, from: EMAIL_FROM, transport: nodemailer.createTransport({
    host:smtp.hostname.replace(/^\[|\]$/g,""),port:Number(smtp.port || (secure ? 465 : 587)),secure,requireTLS:!secure && !localSmtp,
    auth:smtp.username ? {user:decodeURIComponent(smtp.username),pass:decodeURIComponent(smtp.password)} : undefined,
    connectionTimeout:5000,greetingTimeout:5000,socketTimeout:10000,
  }) };
}

export async function sendMail(config: ReturnType<typeof mailConfig>, to: string, kind: Message, token?: string) {
  const [subject, message] = wording[kind];
  const path = kind === "reset_password" ? "/reset-password" : token ? "/verify-email" : "/early-access";
  const link = new URL(path, config.origin);
  if (token) link.hash = kind + "." + token;
  const href = link.toString().replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  const result = await config.transport.sendMail({
    from: config.from, to, subject,
    text: message + "\n\n" + link,
    html: '<main style="background:#F0EEE7;color:#191820;padding:32px;font-family:Arial,sans-serif"><p style="font-family:monospace;color:#7659AE">LEXEME</p><h1>' + subject + '</h1><p>' + message + '</p><a style="color:#604590" href="' + href + '">Open Lexeme</a></main>',
  });
  if (!result.accepted.length) throw new Error("SMTP did not accept the email");
}
