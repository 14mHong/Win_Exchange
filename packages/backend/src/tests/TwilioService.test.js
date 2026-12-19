const originalTwilioEnv = {
  TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN,
  TWILIO_PHONE_NUMBER: process.env.TWILIO_PHONE_NUMBER
};

describe('TwilioService configuration', () => {
  afterEach(() => {
    jest.resetModules();
    Object.entries(originalTwilioEnv).forEach(([key, value]) => {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    });
  });

  it('does not initialize Twilio with example placeholder credentials', () => {
    process.env.TWILIO_ACCOUNT_SID = 'replace_with_twilio_account_sid';
    process.env.TWILIO_AUTH_TOKEN = 'replace_with_twilio_auth_token';
    process.env.TWILIO_PHONE_NUMBER = '+10000000000';
    const twilioFactory = jest.fn();
    jest.doMock('twilio', () => twilioFactory);

    const service = require('../services/TwilioService');

    expect(twilioFactory).not.toHaveBeenCalled();
    expect(service.enabled).toBe(false);
  });

  it('initializes Twilio with a valid account SID and configured credentials', () => {
    process.env.TWILIO_ACCOUNT_SID = `AC${'a'.repeat(32)}`;
    process.env.TWILIO_AUTH_TOKEN = 'configured-auth-token';
    process.env.TWILIO_PHONE_NUMBER = '+15551234567';
    const twilioFactory = jest.fn(() => ({ messages: { create: jest.fn() } }));
    jest.doMock('twilio', () => twilioFactory);

    const service = require('../services/TwilioService');

    expect(twilioFactory).toHaveBeenCalledWith(process.env.TWILIO_ACCOUNT_SID, 'configured-auth-token');
    expect(service.enabled).toBe(true);
  });
});
