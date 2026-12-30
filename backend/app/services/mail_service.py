"""SMTP email delivery helpers for outbound notifications and demo requests."""
from email.message import EmailMessage
from html import escape
import smtplib
import ssl
from flask import current_app


def send_demo_request_email(demo_req) -> tuple[bool, str, str | None]:
    """Send a demo booking request email via configured SMTP settings.

    Returns ``(sent_ok, status, error_message)`` where status is one of:
    - ``"sent"``: SMTP server accepted the message.
    - ``"pending_smtp"``: SMTP credentials/host are not configured in env.
    - ``"failed"``: SMTP connection or authentication raised an error.
    """
    cfg = current_app.config
    smtp_host = (cfg.get("SMTP_HOST") or "").strip()
    smtp_port = int(cfg.get("SMTP_PORT") or 587)
    smtp_user = (cfg.get("SMTP_USERNAME") or "").strip()
    smtp_password = cfg.get("SMTP_PASSWORD") or ""
    from_email = (cfg.get("SMTP_FROM_EMAIL") or smtp_user or "noreply@qorolabs.com").strip()
    recipient = (demo_req.recipient_email or cfg.get("DEMO_RECIPIENT_EMAIL") or "sales@qorolabs.com").strip()
    use_ssl = bool(cfg.get("SMTP_USE_SSL")) or smtp_port == 465
    use_tls = bool(cfg.get("SMTP_USE_TLS", True)) and not use_ssl

    if not smtp_host:
        return (
            False,
            "pending_smtp",
            "SMTP_HOST is not configured in backend/.env; demo request saved to database.",
        )

    msg = EmailMessage()
    msg["Subject"] = f"[QoroLabs HRMS] Demo Request — {demo_req.company_name} ({demo_req.full_name})"
    msg["From"] = f"QoroLabs HRMS <{from_email}>"
    msg["To"] = recipient
    msg["Reply-To"] = demo_req.email

    text_body = (
        f"New QoroLabs HRMS Demo Request (#{demo_req.id})\n"
        f"{'-' * 48}\n"
        f"Full Name      : {demo_req.full_name}\n"
        f"Work Email     : {demo_req.email}\n"
        f"Company Name   : {demo_req.company_name}\n"
        f"Phone          : {demo_req.phone or 'Not provided'}\n"
        f"Team Size      : {demo_req.team_size or 'Not specified'}\n"
        f"Preferred Date : {demo_req.preferred_date or 'Flexible'}\n"
        f"Requested Via  : {demo_req.source_button or 'Landing Page'}\n\n"
        f"Notes:\n{demo_req.notes or 'None'}\n"
    )
    html_body = f"""
    <div style="font-family: Inter, Arial, sans-serif; color: #0F172A; max-width: 600px; margin: 0 auto; border: 1px solid #E2ECFF; border-radius: 12px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #0F172A 0%, #2B59FF 100%); color: #FFFFFF; padding: 20px 24px;">
        <div style="font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.85;">QoroLabs HRMS • Lead Alert</div>
        <h2 style="margin: 6px 0 0; font-size: 20px;">New Demo Request #{demo_req.id}</h2>
      </div>
      <div style="padding: 20px 24px; background: #F8FBFF;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tr><td style="padding: 6px 0; color: #475569; width: 140px;">Full Name</td><td style="padding: 6px 0; font-weight: 600;">{escape(demo_req.full_name)}</td></tr>
          <tr><td style="padding: 6px 0; color: #475569;">Work Email</td><td style="padding: 6px 0; font-weight: 600;">{escape(demo_req.email)}</td></tr>
          <tr><td style="padding: 6px 0; color: #475569;">Company</td><td style="padding: 6px 0; font-weight: 600;">{escape(demo_req.company_name)}</td></tr>
          <tr><td style="padding: 6px 0; color: #475569;">Phone</td><td style="padding: 6px 0;">{escape(demo_req.phone or 'Not provided')}</td></tr>
          <tr><td style="padding: 6px 0; color: #475569;">Team Size</td><td style="padding: 6px 0;">{escape(demo_req.team_size or 'Not specified')}</td></tr>
          <tr><td style="padding: 6px 0; color: #475569;">Preferred Date</td><td style="padding: 6px 0;">{escape(demo_req.preferred_date or 'Flexible')}</td></tr>
          <tr><td style="padding: 6px 0; color: #475569;">Source CTA</td><td style="padding: 6px 0;">{escape(demo_req.source_button or 'Landing Page')}</td></tr>
        </table>
        <div style="margin-top: 14px; padding: 12px 14px; background: #FFFFFF; border: 1px solid #E2ECFF; border-radius: 8px;">
          <div style="font-size: 12px; font-weight: 700; color: #2B59FF; margin-bottom: 4px;">NOTES</div>
          <div style="font-size: 14px; color: #0F172A; white-space: pre-wrap;">{escape(demo_req.notes or 'No additional notes provided.')}</div>
        </div>
      </div>
    </div>
    """
    msg.set_content(text_body)
    msg.add_alternative(html_body, subtype="html")

    try:
        context = ssl.create_default_context()
        if use_ssl:
            with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=12, context=context) as server:
                if smtp_user:
                    server.login(smtp_user, smtp_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=12) as server:
                server.ehlo()
                if use_tls:
                    server.starttls(context=context)
                    server.ehlo()
                if smtp_user:
                    server.login(smtp_user, smtp_password)
                server.send_message(msg)
        return True, "sent", None
    except Exception as exc:
        current_app.logger.warning("Failed to dispatch demo request email #%s: %s", demo_req.id, exc)
        return False, "failed", str(exc)[:380]
