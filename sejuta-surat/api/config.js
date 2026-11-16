const { E } = require('./_lib');
module.exports = (req, res) => res.json({
  clientKey: E.MIDTRANS_CLIENT_KEY,
  snapUrl: E.MIDTRANS_PRODUCTION === 'true' ? 'https://app.midtrans.com/snap/snap.js' : 'https://app.sandbox.midtrans.com/snap/snap.js',
});
