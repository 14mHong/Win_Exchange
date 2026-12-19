const request = require('supertest');

// Mock database and redis before requiring app/services
const mockQuery = jest.fn();
const mockTransaction = jest.fn();
const mockConnect = jest.fn();

jest.mock('../config/database', () => ({
  query: mockQuery,
  transaction: mockTransaction,
  pool: { connect: mockConnect, end: jest.fn() },
  getClient: jest.fn(),
  testConnection: jest.fn().mockResolvedValue(true)
}));

const mockRedis = {
  get: jest.fn(),
  setex: jest.fn(),
  del: jest.fn(),
  exists: jest.fn().mockResolvedValue(false),
  incr: jest.fn().mockResolvedValue(1),
  expire: jest.fn(),
  client: { quit: jest.fn() }
};

jest.mock('../config/redis', () => mockRedis);

const { createApp } = require('../app');
const AuthService = require('../services/AuthService');
const EthereumService = require('../services/EthereumService');
const TradingEngine = require('../services/TradingEngine');
const InviteCode = require('../models/InviteCode');
const User = require('../models/User');
const TradingPair = require('../models/TradingPair');
const Order = require('../models/Order');
const WalletService = require('../services/WalletService');
const { authenticateAPIKey } = require('../middleware/auth');

describe('Security & Core Bug Fixes', () => {
  const app = createApp();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Trading pair admin protection', () => {
    it('rejects non-admin user on POST /api/trading/pairs with 403', async () => {
      jest.spyOn(AuthService, 'validateSession').mockResolvedValueOnce({
        user: { id: 'u1', email: 'user@example.com', is_active: true, is_admin: false },
        session: { id: 's1' }
      });

      const res = await request(app)
        .post('/api/trading/pairs')
        .set('Authorization', 'Bearer valid-token')
        .send({
          symbol: 'ETH-USDT',
          base_currency: 'ETH',
          quote_currency: 'USDT',
          min_order_size: 0.01,
          max_order_size: 100
        });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it('rejects non-admin user on PATCH /api/trading/pairs/:symbol/status with 403', async () => {
      jest.spyOn(AuthService, 'validateSession').mockResolvedValueOnce({
        user: { id: 'u1', email: 'user@example.com', is_active: true, is_admin: false },
        session: { id: 's1' }
      });

      const res = await request(app)
        .patch('/api/trading/pairs/BTC-USDT/status')
        .set('Authorization', 'Bearer valid-token')
        .send({ is_active: false });

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });
  });

  describe('authenticateAPIKey middleware', () => {
    it('returns 501 instead of passing through unauthenticated', async () => {
      const req = {
        headers: {
          'x-api-key': 'k',
          'x-api-secret': 's',
          'x-timestamp': '123',
          'x-signature': 'sig'
        }
      };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };
      const next = jest.fn();

      await authenticateAPIKey(req, res, next);

      expect(next).not.toHaveBeenCalled();
      expect(res.status).toHaveBeenCalledWith(501);
    });
  });

  describe('EthereumService.verifyPaymentTransaction', () => {
    it('does not burn txHash when markAsUsed is false, and normalizes hash', async () => {
      mockRedis.get.mockResolvedValue(null);
      EthereumService.PAYMENT_ADDRESS = '0x000000000000000000000000000000000000dEaD';
      EthereumService.provider = {
        getTransaction: jest.fn().mockResolvedValue({
          to: EthereumService.PAYMENT_ADDRESS,
          value: BigInt('1000000000000000') // 0.001 ETH
        }),
        getTransactionReceipt: jest.fn().mockResolvedValue({
          status: 1,
          blockNumber: 100
        }),
        getBlockNumber: jest.fn().mockResolvedValue(105),
        getBlock: jest.fn().mockResolvedValue({
          timestamp: Math.floor(Date.now() / 1000) - 60
        })
      };

      const mixedHash = '0x' + 'A'.repeat(64);
      const checkRes = await EthereumService.verifyPaymentTransaction(mixedHash, 'check-only', { markAsUsed: false });

      expect(checkRes.success).toBe(true);
      expect(mockRedis.get).toHaveBeenCalledWith(`eth_tx_used:${mixedHash.toLowerCase()}`);
      expect(mockRedis.setex).not.toHaveBeenCalled();

      const purchaseRes = await EthereumService.verifyPaymentTransaction(mixedHash, 'buyer@example.com');
      expect(purchaseRes.success).toBe(true);
      expect(mockRedis.setex).toHaveBeenCalledWith(
        `eth_tx_used:${mixedHash.toLowerCase()}`,
        expect.any(Number),
        expect.any(String)
      );
    });

    it('handles null tx.to (contract creation tx) gracefully', async () => {
      mockRedis.get.mockResolvedValue(null);
      EthereumService.provider = {
        getTransaction: jest.fn().mockResolvedValue({ to: null, value: 0n }),
        getTransactionReceipt: jest.fn().mockResolvedValue({ status: 1, blockNumber: 100 }),
        getBlockNumber: jest.fn().mockResolvedValue(105)
      };

      const res = await EthereumService.verifyPaymentTransaction('0x' + 'b'.repeat(64), 'a@b.com');
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/no recipient address/i);
    });
  });

  describe('AuthService.register invite code reservation', () => {
    it('does not reserve invite code if email already exists', async () => {
      jest.spyOn(User, 'findByEmail').mockResolvedValueOnce({ id: 'existing' });
      const reserveSpy = jest.spyOn(InviteCode, 'reserve').mockResolvedValue({ success: true });

      await expect(
        AuthService.register({
          email: 'exists@example.com',
          first_name: 'A',
          last_name: 'B',
          password: 'Password1!',
          invite_code: 'WIN-1234-5678'
        })
      ).rejects.toThrow(/already exists/i);

      expect(reserveSpy).not.toHaveBeenCalled();
    });
  });

  describe('TradingEngine fund locking & release', () => {
    it('locks buffer + fee for market buy orders and unlocks it on cancel', async () => {
      const tradingPair = new TradingPair({
        id: 'tp1',
        symbol: 'BTC-USDT',
        base_currency: 'BTC',
        quote_currency: 'USDT',
        min_order_size: 0.001,
        max_order_size: 10,
        price_precision: 2,
        quantity_precision: 8,
        is_active: true
      });

      const quoteWallet = {
        id: 'w1',
        balance: 50000,
        locked_balance: 0,
        canLock: jest.fn().mockReturnValue(true),
        lockBalance: jest.fn().mockImplementation(async (amt) => {
          quoteWallet.balance -= amt;
          quoteWallet.locked_balance += amt;
        }),
        unlockBalance: jest.fn().mockImplementation(async (amt) => {
          quoteWallet.balance += amt;
          quoteWallet.locked_balance -= amt;
        })
      };

      jest.spyOn(TradingPair, 'findBySymbol').mockResolvedValue(tradingPair);
      jest.spyOn(WalletService, 'getUserWallet').mockResolvedValue(quoteWallet);
      jest.spyOn(Order, 'getOrderBook').mockResolvedValue({
        bids: [],
        asks: [{ price: 10000, quantity: 0.5 }]
      });
      jest.spyOn(Order, 'create').mockResolvedValue(
        new Order({
          id: 'ord-mkt-1',
          user_id: 'u1',
          trading_pair_id: 'tp1',
          order_type: 'market',
          side: 'buy',
          price: null,
          quantity: 1,
          remaining_quantity: 1,
          status: 'open'
        })
      );
      jest.spyOn(Order, 'findOpenOrders').mockResolvedValue([]);
      // Simulate order cancellation
      jest.spyOn(Order.prototype, 'cancel').mockResolvedValue(undefined);

      await TradingEngine.placeOrder('u1', {
        trading_pair_symbol: 'BTC-USDT',
        order_type: 'market',
        side: 'buy',
        quantity: 1
      });

      // Locked: 1 * 10000 * 1.1 * 1.001 = 11011
      expect(quoteWallet.lockBalance).toHaveBeenCalledWith(expect.closeTo(11011, 5));
      // Unfilled market order is canceled and must unlock the full 11011 (not 0)
      expect(quoteWallet.unlockBalance).toHaveBeenCalledWith(expect.closeTo(11011, 5));
      expect(quoteWallet.locked_balance).toBeCloseTo(0, 5);
    });
  });
});
