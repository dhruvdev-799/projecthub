import dns from 'dns';
import https from 'https';

import mongoose from 'mongoose';

import env from 'config/env';

/*
`mongodb+srv://` connection strings need DNS SRV and TXT lookups. Some
networks (university Wi-Fi, phone hotspots, captive portals) have DNS servers
that answer normal lookups but return malformed SRV responses, which makes
Node fail with errors such as `querySrv EBADRESP` / `ECONNREFUSED` even though
MongoDB Atlas itself is reachable.

When that happens we retry, in order:
  1. Node's DNS resolver pointed at public DNS servers (MONGO_DNS_SERVERS,
     default Google and Cloudflare).
  2. DNS-over-HTTPS (port 443, works when outbound DNS port 53 is blocked):
     resolve the SRV/TXT records and connect with the equivalent standard
     `mongodb://host1,host2,host3/...` connection string.
*/

const SRV_DNS_ERRORS = new Set([
  'EBADRESP',
  'ECONNREFUSED',
  'ETIMEOUT',
  'ESERVFAIL',
  'ENOTFOUND',
  'ENODATA',
  'EREFUSED',
  'ECONNRESET',
]);

const PUBLIC_DNS_SERVERS = (process.env.MONGO_DNS_SERVERS || '8.8.8.8,1.1.1.1')
  .split(',')
  .map((server) => server.trim())
  .filter(Boolean);

const CONNECT_OPTIONS = { serverSelectionTimeoutMS: 15000 };

type ErrorWithCode = Error & { code?: string; syscall?: string };

const isSrvDnsError = (err: unknown) => {
  const { code, syscall, message } = (err ?? {}) as ErrorWithCode;
  return (
    (syscall === 'querySrv' ||
      syscall === 'queryTxt' ||
      /querySrv|queryTxt/.test(message ?? '')) &&
    (!code || SRV_DNS_ERRORS.has(code))
  );
};

// Hides the credentials in a connection string for logging
const redact = (uri: string) => uri.replace(/\/\/[^@/]+@/, '//<credentials>@');

type DohAnswer = { type: number; data: string };

const dohQuery = (name: string, type: 'SRV' | 'TXT') =>
  new Promise<DohAnswer[]>((resolve, reject) => {
    const url = `https://dns.google/resolve?name=${encodeURIComponent(
      name
    )}&type=${type}`;
    const req = https.get(
      url,
      { headers: { accept: 'application/dns-json' }, timeout: 8000 },
      (res) => {
        let body = '';
        res.on('data', (chunk: Buffer) => {
          body += chunk.toString();
        });
        res.on('end', () => {
          try {
            const json = JSON.parse(body) as {
              Status: number;
              Answer?: DohAnswer[];
            };
            if (json.Status !== 0) {
              reject(new Error(`DNS-over-HTTPS ${type} lookup failed`));
              return;
            }
            resolve(json.Answer ?? []);
          } catch (parseErr) {
            reject(parseErr);
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('DNS-over-HTTPS timeout')));
    req.on('error', reject);
  });

/**
 * Converts a `mongodb+srv://` URI into the equivalent standard `mongodb://`
 * URI by resolving its SRV and TXT records over HTTPS.
 */
const toStandardUri = async (srvUri: string) => {
  const match = srvUri.match(
    /^mongodb\+srv:\/\/([^/?]*@)?([^/?]+)(\/[^?]*)?(\?.*)?$/
  );
  if (!match) throw new Error('Unrecognised mongodb+srv connection string');
  const [, credentials = '', host, path = '/', query = ''] = match;

  const srvAnswers = await dohQuery(`_mongodb._tcp.${host}`, 'SRV');
  const hosts = srvAnswers
    .filter((answer) => answer.type === 33)
    .map((answer) => {
      // SRV data: "<priority> <weight> <port> <target>."
      const [, , port, target] = answer.data.split(' ');
      return `${target.replace(/\.$/, '')}:${port}`;
    });
  if (hosts.length === 0) throw new Error('No SRV records found');

  const txtAnswers = await dohQuery(host, 'TXT').catch(() => []);
  const params = new URLSearchParams(query.replace(/^\?/, ''));
  txtAnswers
    .filter((answer) => answer.type === 16)
    .map((answer) => answer.data.replace(/^"|"$/g, ''))
    .join('&')
    .split('&')
    .filter(Boolean)
    .forEach((pair) => {
      const [key, value] = pair.split('=');
      // Options in the URI itself take precedence over TXT defaults
      if (key && value && !params.has(key)) params.set(key, value);
    });
  // mongodb+srv implies TLS; the standard format needs it explicitly
  if (!params.has('tls') && !params.has('ssl')) params.set('tls', 'true');

  return `mongodb://${credentials}${hosts.join(
    ','
  )}${path}?${params.toString()}`;
};

const connectDB = async () => {
  const { uri } = env.mongo;

  try {
    await mongoose.connect(uri, CONNECT_OPTIONS);
    console.log('Connected to MongoDB');
    return;
  } catch (err) {
    if (!uri?.startsWith('mongodb+srv://') || !isSrvDnsError(err)) {
      console.log(err);
      return;
    }
    console.warn(
      `MongoDB SRV DNS lookup failed (${
        (err as ErrorWithCode).code ?? 'unknown'
      }). This network's DNS server cannot resolve SRV records; retrying with public DNS (${PUBLIC_DNS_SERVERS.join(
        ', '
      )})...`
    );
  }

  // 1. Retry with public DNS servers for Node's resolver
  try {
    dns.setServers(PUBLIC_DNS_SERVERS);
    await mongoose.connect(uri, CONNECT_OPTIONS);
    console.log('Connected to MongoDB (using public DNS servers)');
    return;
  } catch (err) {
    if (!isSrvDnsError(err)) {
      console.log(err);
      return;
    }
    console.warn(
      'Public DNS is also unreachable on this network; resolving MongoDB records over HTTPS...'
    );
  }

  // 2. Resolve over HTTPS and use the standard connection string
  try {
    const standardUri = await toStandardUri(uri);
    console.log(`Using standard connection string: ${redact(standardUri)}`);
    await mongoose.connect(standardUri, CONNECT_OPTIONS);
    console.log('Connected to MongoDB (via DNS-over-HTTPS fallback)');
  } catch (err) {
    console.log(err);
    console.error(
      'Could not connect to MongoDB. If this network blocks port 27017, use a different network or a phone hotspot.'
    );
  }
};

export default connectDB;
