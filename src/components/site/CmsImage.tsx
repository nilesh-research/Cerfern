import Image from 'next/image';
import type { ImageRef } from '@cerfern/shared';

interface Props {
  image: ImageRef;
  width: number;
  height: number;
  sizes?: string;
  priority?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

/** next/image wrapper: SVG placeholders are served as-is, raster media is optimised (AVIF/WebP, responsive). */
export function CmsImage({ image, width, height, sizes = '100vw', priority = false, className, style }: Props) {
  const svg = image.url.endsWith('.svg');
  return (
    <Image
      src={image.url}
      alt={image.decorative ? '' : image.alt}
      width={width}
      height={height}
      sizes={sizes}
      priority={priority}
      loading={priority ? undefined : 'lazy'}
      unoptimized={svg}
      className={className}
      style={style}
    />
  );
}
