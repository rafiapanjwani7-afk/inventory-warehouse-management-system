const sdk = require('@imagekit/nodejs');
const ImageKit = sdk.default || sdk.ImageKit || sdk;

const client = new ImageKit({
  privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
  publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
  urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT
});

module.exports = {
  getAuthenticationParameters: (...args) => client.helper.getAuthenticationParameters(...args),
  getFile: fileId => client.files.get(fileId),
  deleteFile: fileId => client.files.delete(fileId)
};
