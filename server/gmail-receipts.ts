type GmailMessage = { sender: string; to: string; subject: string; text: string };
type SmtpOptions = {
  host: string; port: number; secure: boolean; auth: { user: string; pass: string };
  connectionTimeout: number; greetingTimeout: number; socketTimeout: number;
  disableFileAccess: boolean; disableUrlAccess: boolean;
};
type SmtpFactory = (options: SmtpOptions) => {
  sendMail(message: Omit<GmailMessage, 'sender'> & { from: { name: string; address: string }; messageId: string }): Promise<{ accepted: unknown[] }>;
  close(): void;
};

export async function sendGmailReceipt(
  id: string, message: GmailMessage, transportFactory?: SmtpFactory,
) {
  const { sender: user, ...content } = message;
  const pass = (process.env.CUSTOMER_GMAIL_APP_PASSWORD || '').replace(/\s/g, '');
  if (!/^[a-z0-9._+-]+@gmail\.com$/i.test(user) || !pass) {
    throw new Error('MAIL_GMAIL_NOT_CONFIGURED');
  }
  const createTransport: SmtpFactory = transportFactory ?? (await import('nodemailer')).createTransport;
  const transport = createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true,
    auth: { user, pass }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000,
    disableFileAccess: true, disableUrlAccess: true,
  });
  const messageId = `<aram-order-${encodeURIComponent(id)}@gmail.com>`;
  try {
    const result = await transport.sendMail({
      ...content, from: { name: 'Aram Creations', address: user }, messageId,
    });
    if (!result.accepted?.length) throw new Error('No recipient accepted');
    return messageId;
  } catch (error) {
    const smtp = error as { code?: string; command?: string; responseCode?: number };
    // A negative SMTP reply or a connection/authentication failure precedes acceptance.
    if (smtp.code === 'EAUTH') throw new Error('MAIL_GMAIL_AUTH');
    if (smtp.responseCode >= 400 && smtp.responseCode < 600) throw new Error('MAIL_GMAIL_REJECTED');
    if (smtp.code === 'EDNS' || smtp.code === 'ECONNREFUSED') {
      throw new Error('MAIL_GMAIL_CONNECTION');
    }
    // A disconnect during DATA may follow acceptance. SMTP has no idempotency key.
    throw new Error('MAIL_GMAIL_DELIVERY_UNCERTAIN');
  } finally {
    transport.close();
  }
}
