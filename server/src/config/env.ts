import dotenv from 'dotenv';

dotenv.config();

// TRUST_PROXY may be a hop count ("1") or an Express keyword ("loopback")
const parseTrustProxy = (value: string | undefined) => {
  if (!value) return undefined;
  const asNumber = Number(value);
  return Number.isNaN(asNumber) ? value : asNumber;
};

const env = {
  port: process.env.PORT || 3000,
  mongo: {
    uri: process.env.MONGO_URI as string,
  },
  cors: {
    origin: process.env.ORIGIN as string,
  },
  token: {
    accessSecret: process.env.ACCESS_TOKEN_SECRET as string,
    expireTime: process.env.TOKEN_EXPIRE_TIME as string,
  },
  demoData: {
    password: process.env.DEMO_PASSWORD as string,
  },
  // Express "trust proxy" setting, e.g. 1 when behind one reverse proxy
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
  // Public URL of the client, used in password reset links
  clientUrl: process.env.CLIENT_URL || process.env.ORIGIN || '',
  isProduction: process.env.NODE_ENV === 'production',
};

export default env;
