// Load .env from root directory
require('dotenv').config({ path: require('path').join(__dirname, '../../../.env') });
const nodemailer = require('nodemailer');

// Test SMTP configuration
async function testEmail() {
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = Number(process.env.SMTP_PORT || 587);
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  console.log('🔍 Testing SMTP Email Configuration...\n');

  // Display current configuration
  console.log('Configuration:');
  console.log('- SMTP Host:', smtpHost || 'NOT SET');
  console.log('- SMTP Port:', smtpPort);
  console.log('- SMTP User:', smtpUser || 'not required');
  console.log('- From Email:', process.env.FROM_EMAIL || 'NOT SET');
  console.log('');

  // Check if required vars are set
  if (!smtpHost) {
    console.error('❌ SMTP_HOST is not set in .env file');
    process.exit(1);
  }

  if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
    console.error('❌ SMTP_PORT must be an integer between 1 and 65535');
    process.exit(1);
  }

  if (!process.env.FROM_EMAIL) {
    console.error('❌ FROM_EMAIL is not set in .env file');
    process.exit(1);
  }

  if (Boolean(smtpUser) !== Boolean(smtpPass)) {
    console.error('❌ Both SMTP_USER and SMTP_PASS must be configured for SMTP authentication');
    process.exit(1);
  }

  // Create transporter
  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: process.env.SMTP_SECURE === 'true',
    ...(smtpUser && smtpPass ? { auth: { user: smtpUser, pass: smtpPass } } : {})
  });

  // Verify connection
  console.log('🔌 Verifying SMTP connection...');
  try {
    await transporter.verify();
    console.log('✅ SMTP connection verified successfully!\n');
  } catch (error) {
    console.error('❌ SMTP connection failed:', error.message);
    console.error('Full error:', error);
    process.exit(1);
  }

  // Get test email from command line or use FROM_EMAIL
  const testEmail = process.argv[2] || process.env.FROM_EMAIL;

  console.log(`📧 Sending test email to: ${testEmail}\n`);

  // Send test email
  try {
    const info = await transporter.sendMail({
      from: process.env.FROM_EMAIL,
      to: testEmail,
      subject: '✅ Win Exchange - Email Test Successful',
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background: #059669; color: white; padding: 20px; text-align: center; border-radius: 5px; }
            .content { padding: 20px; background: #f9f9f9; margin-top: 20px; border-radius: 5px; }
            .success { color: #059669; font-size: 20px; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>🎉 Email Test Successful!</h1>
            </div>
            <div class="content">
              <p class="success">✅ Your SMTP email service is working correctly!</p>
              <p>This test email confirms that:</p>
              <ul>
                <li>The SMTP connection is working</li>
                <li>The sender is set to ${process.env.FROM_EMAIL}</li>
                <li>The SMTP server accepted the test message</li>
              </ul>
              <p>You can now use the registration system with confidence.</p>
              <hr>
              <p><small>Test conducted at: ${new Date().toISOString()}</small></p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `
        ✅ Email Test Successful!

        Your SMTP email service is working correctly!

        This confirms:
        - The SMTP connection is working
        - The sender is set to ${process.env.FROM_EMAIL}
        - The SMTP server accepted the test message

        Test conducted at: ${new Date().toISOString()}
      `
    });

    console.log('✅ Test email sent successfully!');
    console.log('Message ID:', info.messageId);
    console.log('Response:', info.response);
    console.log('\n🎉 Email service is working correctly!\n');

  } catch (error) {
    console.error('❌ Failed to send test email:', error.message);
    console.error('\nFull error details:');
    console.error('- Code:', error.code);
    console.error('- Response:', error.response);
    console.error('- Command:', error.command);
    console.error('\nCommon issues:');
    console.error('1. Check that the SMTP host and port are reachable');
    console.error('2. Check SMTP_USER and SMTP_PASS if authentication is required');
    console.error('3. Check that SMTP_SECURE matches the server configuration');
    process.exit(1);
  }
}

// Run the test
testEmail().catch(error => {
  console.error('Unexpected error:', error);
  process.exit(1);
});
