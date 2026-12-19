const originalEnv = {
  NODE_ENV: process.env.NODE_ENV,
  FRONTEND_URL: process.env.FRONTEND_URL,
  CORS_ORIGINS: process.env.CORS_ORIGINS
};

describe('CORS configuration', () => {
  afterEach(() => {
    jest.resetModules();
    Object.entries(originalEnv).forEach(([key, value]) => {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    });
  });

  it('allows the Docker-served local frontend in development', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.FRONTEND_URL;
    delete process.env.CORS_ORIGINS;

    const { corsOptions } = require('../middleware/security');
    const callback = jest.fn();
    corsOptions.origin('http://localhost', callback);

    expect(callback).toHaveBeenCalledWith(null, true);
  });

  it('does not implicitly allow the local origin in production', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.FRONTEND_URL;
    delete process.env.CORS_ORIGINS;

    const { corsOptions } = require('../middleware/security');
    const callback = jest.fn();
    corsOptions.origin('http://localhost', callback);

    expect(callback).toHaveBeenCalledWith(expect.any(Error));
  });
});
