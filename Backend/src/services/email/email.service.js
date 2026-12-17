/**
 * Email service for sending system emails (e.g., password reset).
 * Uses nodemailer if installed and configured, and logs the reset link
 * to the terminal for easy local development and testing.
 */


import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EMAIL_LOGO_CID = "forum-logo";

const getFrontendUrl = () =>
  (process.env.FRONTEND_URL || "https://forum.abdusebur.com").replace(/\/+$/, "");

const resolveEmailLogo = () => {
  const configuredUrl = String(process.env.EMAIL_LOGO_URL || "").trim();
  if (/^https?:\/\//i.test(configuredUrl)) {
    return { logoSrc: configuredUrl, attachments: [] };
  }

  const assetsDir = path.join(__dirname, "assets");
  const candidates = ["Logo.png", "logo.png", "Logo.jpg", "logo.jpg", "logo.jpeg"];
  for (const filename of candidates) {
    const filePath = path.join(assetsDir, filename);
    if (fs.existsSync(filePath)) {
      return {
        logoSrc: `cid:${EMAIL_LOGO_CID}`,
        attachments: [
          {
            filename,
            path: filePath,
            cid: EMAIL_LOGO_CID,
            contentDisposition: "inline",
          },
        ],
      };
    }
  }

  return { logoSrc: "", attachments: [] };
};

/**
 *
 *
 * @param {string} resetLink - The full reset password URL.
 * @returns {string} HTML string
 */
export const buildResetEmailTemplate = (
  resetLink,
  logoSrc = resolveEmailLogo().logoSrc,
) => {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset Your Password</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; padding: 40px 0;">
    <tr>
      <td align="center">
        <!-- Container -->
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; background-color: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.06);">
          
          <!-- Header Logo / Branding -->
          <tr>
            <td align="center" style="padding: 30px 20px; background-color: #ffffff; border-bottom: 1px solid #f1f5f9;">
              ${
                logoSrc
                  ? `<img src="${logoSrc}" alt="Evangadi Forum" style="display: block; max-height: 44px; width: auto; margin: 0 auto; border: 0;" />`
                  : `<h1 style="margin: 0; font-size: 26px; font-weight: 800; letter-spacing: 2px; color: #1e293b;">
                      EVANGADI<span style="color: #f97316;">FORUM</span>
                    </h1>`
              }
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td align="center" style="padding: 40px 30px; background-color: #fff9f5;">
              <h2 style="margin: 0 0 20px 0; font-size: 24px; font-weight: 700; color: #1e293b;">
                Reset your password
              </h2>
              <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.6; color: #475569;">
                You've requested to reset your password for Evangadi Forum.
              </p>
              <p style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.6; color: #475569;">
                Please click on the reset button below to do so.
              </p>
              <p style="margin: 0 0 30px 0; font-size: 14px; line-height: 1.6; color: #64748b;">
                If you didn't request this, please ignore this email.
              </p>

              <!-- CTA Button -->
              <table cellpadding="0" cellspacing="0" style="margin: 0 auto;">
                <tr>
                  <td align="center" style="background-color: #f97316; border-radius: 6px;">
                    <a href="${resetLink}" target="_blank" style="display: inline-block; padding: 14px 32px; font-size: 16px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 6px;">
                      Reset Password
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="padding: 30px 20px; background-color: #ffffff; border-top: 1px solid #f1f5f9;">
              <p style="margin: 0 0 8px 0; font-size: 13px; color: #64748b; line-height: 1.5;">
                If you have any questions, feel free to reach out to us at <strong style="color: #f97316;">+251977769520</strong> or email us at <a href="mailto:solomontareke41@gmail.com" style="color: #f97316; text-decoration: none; font-weight: 600;">solomontareke41@gmail.com</a>.
              </p>
              <p style="margin: 0 0 12px 0; font-size: 12px; color: #94a3b8;">
                If you wish to unsubscribe from these emails, <a href="#" style="color: #94a3b8; text-decoration: underline;">click here</a>.
              </p>
              <p style="margin: 0; font-size: 12px; color: #94a3b8;">
                &copy; 2026 EvangadiForum. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
};

/**
 * Sends the password reset email.
 *
 * @param {Object} options
 * @param {string} options.to - User's email
 * @param {string} options.resetToken - Short-lived JWT reset token
 */
export const sendResetPasswordEmail = async ({ to, resetToken }) => {
  const frontendUrl = getFrontendUrl();
  const resetLink = `${frontendUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;
  const { logoSrc, attachments } = resolveEmailLogo();
  const html = buildResetEmailTemplate(resetLink, logoSrc);

  // 1. Custom HTTPS Email Webhook (e.g., Google Apps Script Gmail relay — works on Render Free Tier)
  const emailWebhookUrl = String(process.env.EMAIL_WEBHOOK_URL || "").trim();
  if (emailWebhookUrl) {
    try {
      const httpsLogoUrl = /^https?:\/\//i.test(
        String(process.env.EMAIL_LOGO_URL || "").trim(),
      )
        ? String(process.env.EMAIL_LOGO_URL).trim()
        : `${frontendUrl}/favicon.png`;
      const httpsHtml = buildResetEmailTemplate(resetLink, httpsLogoUrl);
      const webhookSecret = String(process.env.EMAIL_WEBHOOK_SECRET || "").trim();

      const response = await fetch(emailWebhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...(webhookSecret ? { secret: webhookSecret } : {}),
          to,
          subject: "Reset your password - EvangadiForum",
          html: httpsHtml,
        }),
        signal: AbortSignal.timeout(12000),
      });

      const responseText = await response.text().catch(() => "");
      if (!response.ok) {
        throw new Error(`Webhook HTTP ${response.status}: ${responseText}`);
      }
      const trimmedResponse = responseText.trim();
      if (!trimmedResponse.startsWith("{")) {
        throw new Error(
          "Webhook did not return JSON (ensure Apps Script Web App access is set to 'Anyone').",
        );
      }
      const parsed = JSON.parse(trimmedResponse);
      if (!parsed || parsed.ok !== true) {
        throw new Error(parsed?.error || "Webhook returned ok !== true");
      }

      console.log(`✅ Reset email delivered via HTTPS webhook to ${to}\n`);
      return { resetLink };
    } catch (error) {
      console.warn(
        `[Email Service Notice]: Webhook email delivery failed (${error.message}). Falling back.`,
      );
    }
  }

  // 2. HTTPS Email API (Brevo — works on Render Free Tier where outbound SMTP ports 465/587 are blocked)
  const brevoApiKey = String(process.env.BREVO_API_KEY || "").trim();
  if (brevoApiKey) {
    try {
      const senderEmail = process.env.EMAIL_USER || "noreply@evangadiforum.com";
      const httpsLogoUrl = /^https?:\/\//i.test(
        String(process.env.EMAIL_LOGO_URL || "").trim(),
      )
        ? String(process.env.EMAIL_LOGO_URL).trim()
        : `${frontendUrl}/favicon.png`;
      const httpsHtml = buildResetEmailTemplate(resetLink, httpsLogoUrl);

      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoApiKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          sender: { name: "Evangadi Forum", email: senderEmail },
          to: [{ email: to }],
          subject: "Reset your password - EvangadiForum",
          htmlContent: httpsHtml,
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        throw new Error(`Brevo HTTP ${response.status}: ${errBody}`);
      }

      console.log(`✅ Reset email delivered via Brevo HTTPS API to ${to}\n`);
      return { resetLink };
    } catch (error) {
      console.warn(
        `[Email Service Notice]: Brevo HTTPS delivery failed (${error.message}). Falling back to SMTP/log.`,
      );
    }
  }

  // 2. SMTP delivery (with short timeouts so blocked SMTP ports never hang HTTP requests)
  try {
    const nodemailerModule = await import("nodemailer").catch(() => null);
    const nodemailer = nodemailerModule?.default;

    if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      console.log(
        "⚠️  NOTE: Real email was not delivered because EMAIL_USER and EMAIL_PASS are not configured in Backend/.env.",
      );
      console.log(`🔗 Password Reset Link: ${resetLink}`);
      console.log(
        "👉 You can copy/click the Reset Link above to test and complete the reset!\n",
      );
      return { resetLink };
    }

    if (nodemailer) {
      const transporter = nodemailer.createTransport({
        service: process.env.EMAIL_SERVICE || "gmail",
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
        auth: {
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_PASS,
        },
      });

      await transporter.sendMail({
        from: `"Evangadi Forum" <${process.env.EMAIL_USER}>`,
        to,
        subject: "Reset your password - EvangadiForum",
        html,
        ...(attachments.length > 0 ? { attachments } : {}),
      });
      console.log(`✅ Reset email successfully delivered to ${to}\n`);
    } else {
      console.warn(
        "⚠️  nodemailer package not found. Run `cd Backend && npm install nodemailer` to send real emails.",
      );
    }
  } catch (error) {
    console.warn(
      `[Email Service Notice]: SMTP delivery skipped (${error.message}).`,
    );
    console.log(`🔗 Password Reset Link: ${resetLink}\n`);
  }

  return { resetLink };
};
