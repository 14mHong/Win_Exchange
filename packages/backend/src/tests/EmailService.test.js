const nodemailer = require('nodemailer');
const EmailService = require('../services/EmailService');

const emailEnvKeys = [
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_SECURE',
  'SMTP_USER',
  'SMTP_PASS',
  'FROM_EMAIL'
];
const originalEnv = Object.fromEntries(emailEnvKeys.map(key => [key, process.env[key]]));

describe('EmailService', () => {
  beforeEach(() => {
    emailEnvKeys.forEach(key => delete process.env[key]);
    process.env.FROM_EMAIL = 'noreply@example.test';
    jest.clearAllMocks();
  });

  afterAll(() => {
    emailEnvKeys.forEach(key => {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    });
  });

  it('sends through the configured SMTP transport', async () => {
    process.env.SMTP_HOST = 'smtp.example.test';
    process.env.SMTP_PORT = '587';

    const service = new EmailService();
    const result = await service.sendEmail({
      to: 'user@example.test',
      subject: 'Test',
      text: 'Test message',
      html: '<p>Test message</p>'
    });
    const transporter = nodemailer.createTransport.mock.results[0].value;

    expect(nodemailer.createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.test',
      port: 587,
      secure: false
    });
    expect(transporter.sendMail).toHaveBeenCalledWith({
      to: 'user@example.test',
      from: 'noreply@example.test',
      subject: 'Test',
      text: 'Test message',
      html: '<p>Test message</p>'
    });
    expect(result).toEqual({ success: true, messageId: 'test_message_id' });
  });

  it('uses the standard SMTP submission port when no port is configured', () => {
    process.env.SMTP_HOST = 'smtp.example.test';

    new EmailService();

    expect(nodemailer.createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.test',
      port: 587,
      secure: false
    });
  });

  it('requires SMTP configuration instead of falling back to another provider', () => {
    expect(() => new EmailService()).toThrow('SMTP_HOST must be configured to send email');
  });

  it('rejects incomplete SMTP authentication configuration', () => {
    process.env.SMTP_HOST = 'smtp.example.test';
    process.env.SMTP_USER = 'smtp-user';

    expect(() => new EmailService()).toThrow(
      'Both SMTP_USER and SMTP_PASS must be configured for SMTP authentication'
    );
  });
});
