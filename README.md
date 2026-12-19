# CEX Exchange MVP

A comprehensive centralized cryptocurrency exchange built with modern web technologies.

## 🚀 Features

### Core Functionality
- **User Authentication & Security**
  - JWT-based authentication
  - Two-factor authentication (2FA)
  - Email and SMS verification
  - OAuth integration (Google, Facebook)
  - Account lockout protection
  - Session management

- **Wallet Management**
  - Multi-currency wallet support (BTC, ETH, USDT, LTC, ADA)
  - Secure deposit and withdrawal operations
  - Internal transfers between users
  - Transaction history and analytics
  - Real-time balance updates

- **Trading Engine**
  - Advanced order matching system
  - Market and limit orders
  - Real-time order book
  - Trade execution with FIFO logic
  - Trading fees calculation
  - Order history and analytics

- **Real-time Communication**
  - WebSocket integration for live updates
  - Real-time order book updates
  - Live trade notifications
  - Price ticker updates

- **Security Features**
  - Rate limiting and IP blacklisting
  - Request validation and sanitization
  - Encrypted sensitive data
  - Comprehensive audit logging
  - Security headers and CORS protection

## 🛠 Technology Stack

### Backend
- **Runtime**: Node.js 24 LTS
- **Framework**: Express.js
- **Database**: PostgreSQL 15
- **Cache**: Redis 7
- **Authentication**: JWT + Speakeasy (2FA)
- **Communication**: Socket.io
- **Validation**: Joi
- **Logging**: Winston

### Frontend
- **Framework**: Vue.js 3
- **Build Tool**: Vite
- **State Management**: Pinia
- **Styling**: Tailwind CSS
- **Router**: Vue Router 4
- **HTTP Client**: Axios
- **Real-time**: Socket.io Client

### DevOps
- **Containerization**: Docker
- **CI/CD**: GitHub Actions
- **Process Management**: PM2
- **Monitoring**: Prometheus + Grafana
- **Logging**: ELK Stack

## 📁 Project Structure

```
CEX/
├── packages/
│   ├── backend/                 # Node.js API server
│   │   ├── src/
│   │   │   ├── config/         # Database, Redis, Logger
│   │   │   ├── models/         # Data models
│   │   │   ├── services/       # Business logic
│   │   │   ├── controllers/    # Route handlers
│   │   │   ├── middleware/     # Auth, Security, Validation
│   │   │   ├── routes/         # API routes
│   │   │   └── utils/          # Helper functions
│   │   ├── database/           # SQL schemas and migrations
│   │   ├── tests/              # Test suites
│   │   └── Dockerfile
│   └── frontend/               # Vue.js application
│       ├── src/
│       │   ├── components/     # Reusable components
│       │   ├── views/          # Page components
│       │   ├── stores/         # Pinia state management
│       │   ├── services/       # API services
│       │   ├── router/         # Route configuration
│       │   └── utils/          # Helper functions
│       └── Dockerfile
├── docker-compose.yml          # Development environment
├── .github/workflows/          # CI/CD pipelines
└── README.md
```

## 🚀 Quick Start

### Prerequisites
- Node.js 24 LTS
- Python 3.10+
- Docker and Docker Compose
- Git

### 1. Clone the Repository
```bash
git clone <repository-url>
cd CEX
```

### 2. Environment Setup
```bash
# Generate local secrets, then build and start the Docker application
python scripts/setup_local.py
```

The setup script creates `.env` from `.env.example` if needed, generates missing
JWT, encryption, database, and development wallet secrets, and preserves existing
non-placeholder values. It then runs `docker compose up --build --detach --wait`.
The generated wallet mnemonic is for local development only; do not use it for
funded wallets or production.

### 3. Start Development Environment
```bash
# Start PostgreSQL and Redis for local development
docker compose up -d postgres redis

# Install dependencies
npm install
npm run install:all

# Start development servers
npm run dev
```

### 4. Access the Application
- Frontend: http://localhost:5173
- Backend API: http://localhost:3000
- API Documentation: http://localhost:3000/api-docs

When using Docker Compose, the frontend is served at `http://localhost` by
default; set `FRONTEND_URL=http://localhost` so OAuth returns to the running
frontend. For Vite development, start it with `npm run dev:frontend` and set
`FRONTEND_URL=http://localhost:5173`.

The backend sends email through the SMTP server configured in `.env`. Set
`SMTP_HOST` to your provider's SMTP hostname and `SMTP_PORT` to its port (commonly
587 for STARTTLS or 465 for implicit TLS); set `SMTP_SECURE=true` when using port
465. The backend container must be able to reach that server.

To send a test message through the configured SMTP server, run
`node packages/backend/scripts/test-email.js [recipient]`.

## Production Deployment

Production uses a separate Compose file so the local development setup remains
unchanged. It adds Caddy for automatic HTTPS and publishes only ports 80 and 443;
the backend, PostgreSQL, and Redis have no host-published ports.

1. Point the `A` record for `wintoken.live` to the server's public IPv4 address.
   Add an `AAAA` record only if the server is reachable over IPv6.
2. Copy `.env.production.example` to `.env` on the server and replace all
   placeholders with production values. Use unique random values for the
   database password, Redis password, and JWT secret. Keep the encryption key
   safe and back it up securely; losing it can make encrypted data unreadable.
3. Configure the Google OAuth authorized redirect URI as
   `https://wintoken.live/api/auth/oauth/google/callback` if Google login is
   enabled.
4. Ensure the firewall permits inbound TCP 80 and 443 and that those ports are
   not already occupied by another web server. Caddy needs public reachability
   on both ports to obtain and renew its certificate.
5. Start and check the deployment:

   ```sh
   docker compose -f docker-compose.prod.yml up --build -d
   docker compose -f docker-compose.prod.yml ps
   docker compose -f docker-compose.prod.yml logs -f caddy backend
   ```

PostgreSQL and Redis data, Caddy certificates, and backend logs are stored in
named Docker volumes. Back up the PostgreSQL data regularly and keep a protected
backup of the encryption key. Do not use the local setup script or development
wallet mnemonic for production.

### Automatic deployment from GitHub

The `main` branch workflow runs tests, the dependency security audit, and image
builds before deploying over SSH. Configure these values under GitHub
**Settings → Environments → production**:

- Secrets: `PROD_HOST` (server IP or hostname), `PROD_USER` (a dedicated
  deployment account), `PROD_SSH_KEY` (its private SSH key),
  `PROD_KNOWN_HOSTS` (the server's verified SSH host-key entry).
- Environment variable: `PROD_PATH` (absolute path to the checked-out
  repository, such as `/home/deploy/Win_Exchange`).

Install the matching public key in the deployment account's
`~/.ssh/authorized_keys`. The account needs Docker Compose access and permission
to update the repository. For a private repository, configure a separate
read-only GitHub deploy key on the server so `git pull --ff-only origin main`
can authenticate. Keep the server's production `.env` outside version control.
Verify the server's SSH host-key fingerprint out of band before saving its
`known_hosts` entry in GitHub; do not disable SSH host-key checking.

Each successful push to `main` deploys after the required checks pass. A failed
test, audit, build, SSH connection, or Compose health check stops deployment.
Because Docker access grants powerful control over the server, protect the
production environment and restrict who can change workflow files or approve
deployments.

## 🔧 Development

### Available Scripts

```bash
# Start development servers
npm run dev

# Start backend only
npm run dev:backend

# Start frontend only
npm run dev:frontend

# Build for production
npm run build

# Run tests
npm run test

# Lint code
npm run lint

# Start with Docker
npm run docker:up
npm run docker:down
```

### Database Management

```bash
# Run migrations
npm run migrate

# Seed database
npm run seed

# Reset database
npm run db:reset
```

## 🏗 API Documentation

### Authentication Endpoints
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/profile` - Get user profile
- `POST /api/auth/verify/email` - Verify email
- `POST /api/auth/2fa/setup` - Setup 2FA

### Wallet Endpoints
- `GET /api/wallet/wallets` - Get user wallets
- `GET /api/wallet/wallets/:currency` - Get specific wallet
- `POST /api/wallet/deposit/simulate` - Simulate deposit
- `POST /api/wallet/withdraw` - Process withdrawal
- `GET /api/wallet/transactions` - Transaction history

### Trading Endpoints
- `GET /api/trading/pairs` - Get trading pairs
- `GET /api/trading/orderbook/:pair` - Get order book
- `POST /api/trading/orders` - Place order
- `DELETE /api/trading/orders/:id` - Cancel order
- `GET /api/trading/trades` - Get trade history

## 🧪 Testing

### Backend Tests
```bash
cd packages/backend
npm test                    # Run all tests
npm run test:unit          # Unit tests
npm run test:integration   # Integration tests
npm run test:coverage      # Coverage report
```

### Frontend Tests
```bash
cd packages/frontend
npm test                   # Run all tests
npm run test:unit         # Unit tests
npm run test:e2e          # End-to-end tests
```

## 🚀 Deployment

### Production Build
```bash
# Build all packages
npm run build

# Build Docker images
docker-compose -f docker-compose.prod.yml build

# Deploy to production
docker-compose -f docker-compose.prod.yml up -d
```

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment | development |
| `PORT` | Server port | 3000 |
| `DATABASE_URL` | PostgreSQL connection | - |
| `REDIS_URL` | Redis connection | - |
| `JWT_SECRET` | JWT secret key | - |
| `TWILIO_ACCOUNT_SID` | Twilio SID | - |
| `SMTP_HOST` | SMTP server host | required |
| `SMTP_PORT` | SMTP server port | `587` |
| `SMTP_SECURE` | Use implicit TLS for SMTP | `false` |
| `SMTP_USER` | SMTP authentication username, if required | - |
| `SMTP_PASS` | SMTP authentication password, if required | - |
| `FROM_EMAIL` | Sender email address | - |

## 📊 Monitoring

### Health Checks
- Backend: `GET /health`
- Database: `GET /health/db`
- Redis: `GET /health/redis`

### Metrics
- API response times
- Database query performance
- Trading volume and activity
- User engagement metrics

## 🔒 Security

### Security Features Implemented
- ✅ JWT authentication with refresh tokens
- ✅ Two-factor authentication (TOTP)
- ✅ Rate limiting and IP blacklisting
- ✅ Input validation and sanitization
- ✅ SQL injection prevention
- ✅ XSS protection
- ✅ CSRF protection
- ✅ Secure headers (helmet.js)
- ✅ Password hashing (bcrypt)
- ✅ Session management
- ✅ Audit logging

### Security Best Practices
- Use HTTPS in production
- Regular security audits
- Keep dependencies updated
- Monitor for suspicious activity
- Implement proper error handling
- Use environment variables for secrets

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Ensure all tests pass
6. Submit a pull request

### Code Style
- Follow ESLint configuration
- Use Prettier for formatting
- Write meaningful commit messages
- Add JSDoc comments for functions

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

### Common Issues

**Database Connection Failed**
```bash
# Check if PostgreSQL is running
docker-compose ps postgres

# Reset database
npm run db:reset
```

**Frontend Build Errors**
```bash
# Clear cache and reinstall
rm -rf node_modules package-lock.json
npm install
```

**WebSocket Connection Issues**
- Check firewall settings
- Verify CORS configuration
- Ensure backend is running

### Getting Help
- Check the [Issues](https://github.com/your-repo/issues) page
- Review the [Documentation](https://docs.your-exchange.com)
- Join our [Discord Community](https://discord.gg/your-exchange)

## 🗺 Roadmap

### Phase 1 (MVP) ✅
- Basic trading functionality
- Wallet management
- User authentication
- Real-time updates

### Phase 2 (Enhanced Features)
- Advanced order types (stop-loss, take-profit)
- Margin trading
- Mobile application
- Advanced charting

### Phase 3 (Scale & Performance)
- Microservices architecture
- High-frequency trading support
- Advanced analytics
- Institutional features

---

**Built with ❤️ by the CEX Exchange Team**# Win_Exchange
# Win_Exchange
# Win_Exchange
# Win_Exchange
# Win_Exchange
