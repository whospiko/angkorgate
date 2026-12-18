import { escapeHtml } from '../../common/utils/string.util';

export function inviteUserTemplate(params: {
    email: string;
    inviteUrl: string;
    expiresInHours: number;
}): { subject: string; html: string; text: string } {
    const { email, inviteUrl, expiresInHours } = params;
    const displayName = email.split('@')[0] || email;

    return {
        subject: 'You are invited to AngkorGate',
        html: `
      <div style="font-family:sans-serif;max-width:600px;margin:auto;padding:24px">
        <h2>Hi ${escapeHtml(displayName)},</h2>
        <p>You have been invited to join <strong>AngkorGate</strong>. Click the button below to set your password and activate your account:</p>
        <p>
          <a href="${inviteUrl}"
             style="display:inline-block;padding:12px 24px;background:#2563eb;color:#fff;border-radius:6px;text-decoration:none">
            Accept Invitation
          </a>
        </p>
        <p style="color:#666;font-size:14px">
          Or copy this link: <a href="${inviteUrl}">${inviteUrl}</a>
        </p>
        <p style="color:#666;font-size:14px">
          This invitation link expires in ${expiresInHours} hours.
          If you were not expecting this invitation, you can safely ignore this email.
        </p>
      </div>
    `,
        text: `Hi ${displayName},\n\nYou have been invited to AngkorGate. Accept your invitation and set your password here:\n${inviteUrl}\n\nThis link expires in ${expiresInHours} hours.`,
    };
}
