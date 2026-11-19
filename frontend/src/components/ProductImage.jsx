import { useState } from 'react';
import { Package } from 'lucide-react';

function normalizeImageSource(source) {
  if (typeof source === 'string') return source.trim();
  if (Array.isArray(source)) return source.map(normalizeImageSource).find(Boolean) || '';
  if (!source || typeof source !== 'object') return '';

  return normalizeImageSource(source.imageUrl)
    || normalizeImageSource(source.imageURL)
    || normalizeImageSource(source.image)
    || normalizeImageSource(source.url)
    || normalizeImageSource(source.src);
}

export default function ProductImage({ src, alt, className = '' }) {
  const imageSrc = normalizeImageSource(src);
  const [imageState, setImageState] = useState({ src: imageSrc, failed: false, loaded: false });
  const current = imageState.src === imageSrc
    ? imageState
    : { src: imageSrc, failed: false, loaded: false };
  const containerClass = `product-image relative aspect-square overflow-hidden rounded-lg border border-slate-200 ${className}`;

  if (!imageSrc || current.failed) {
    return (
      <div
        className={`${containerClass} product-image-placeholder grid place-items-center`}
        role="img"
        aria-label={alt || 'Product image unavailable'}
      >
        <Package size={24} aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className={containerClass}>
      {!current.loaded && (
        <div className="product-image-placeholder absolute inset-0 grid animate-pulse place-items-center">
          <Package size={24} aria-hidden="true" />
        </div>
      )}
      <img
        key={imageSrc}
        src={imageSrc}
        alt={alt || 'Product'}
        className={`absolute inset-0 h-full w-full object-contain object-center p-2 transition-opacity ${current.loaded ? 'opacity-100' : 'opacity-0'}`}
        loading="lazy"
        decoding="async"
        draggable="false"
        onLoad={() => setImageState({ src: imageSrc, failed: false, loaded: true })}
        onError={() => setImageState({ src: imageSrc, failed: true, loaded: false })}
      />
    </div>
  );
}
