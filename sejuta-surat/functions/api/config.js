import { json, isProd } from '../_lib.js';
export const onRequest = ({ env }) => json({
  clientKey: env.MIDTRANS_CLIENT_KEY,
  snapUrl: isProd(env) ? 'https://app.midtrans.com/snap/snap.js' : 'https://app.sandbox.midtrans.com/snap/snap.js',
});
