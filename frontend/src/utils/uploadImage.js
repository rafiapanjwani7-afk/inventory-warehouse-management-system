import api from '../services/api';

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

export default async function uploadImage(file, { folder, onProgress } = {}) {
  if (!file) return null;
  if (!allowedTypes.has(file.type)) throw new Error('Only JPG, PNG, or WEBP images are allowed');
  if (file.size === 0) throw new Error('The selected image is empty');
  if (file.size > 5 * 1024 * 1024) throw new Error('Maximum image size is 5 MB');

  const { data: auth } = await api.get('/upload/auth');
  const publicKey = import.meta.env.VITE_IMAGEKIT_PUBLIC_KEY;
  const urlEndpoint = import.meta.env.VITE_IMAGEKIT_URL_ENDPOINT;
  if (!publicKey || !urlEndpoint) {
    throw new Error('Set VITE_IMAGEKIT_PUBLIC_KEY and VITE_IMAGEKIT_URL_ENDPOINT to enable image uploads.');
  }
  if (!auth?.token || !auth?.signature || !auth?.expire) {
    throw new Error('The server did not return valid ImageKit upload authentication.');
  }

  const { default: ImageKit } = await import('imagekit-javascript');
  const imageKit = new ImageKit({ publicKey, urlEndpoint });
  const xhr = new XMLHttpRequest();
  xhr.upload.addEventListener('progress', event => {
    if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
  });

  const result = await imageKit.upload({
    file,
    fileName: file.name,
    token: auth.token,
    signature: auth.signature,
    expire: auth.expire,
    ...(folder ? { folder } : {}),
    xhr
  });
  if (!result?.url || !result?.fileId) {
    throw new Error('ImageKit upload did not return an image URL and file ID.');
  }
  return { imageUrl: result.url, imageFileId: result.fileId };
}
