const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../proto-contracts')
  );
}

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ success: false, message: 'Authorization token required' });
  }

  const authGrpcAddr = process.env.AUTH_GRPC_ADDR || '';
  if (authGrpcAddr) {
    try {
      const result = await resolveProtoContracts().verifyAuthTokenWithAddr(authGrpcAddr, token);
      if (result) {
        if (result.valid && result.user) {
          req.user = result.user;
          return next();
        }
        return res.status(401).json({ success: false, message: 'Invalid or expired token' });
      }
    } catch {
      // gRPC transport error — fall back to local JWT verification
    }
  }

  const secret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    req.user = jwt.decode(token) || {};
    return next();
  }
  try {
    req.user = jwt.verify(token, secret);
    return next();
  } catch (_err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token' });
  }
}

module.exports = { requireAuth };
