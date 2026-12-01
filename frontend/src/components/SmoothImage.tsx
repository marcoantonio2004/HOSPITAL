import React, { useState, useRef, useLayoutEffect } from 'react';

interface SmoothImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'fetchPriority'> {
  src: string;
  webpSrc?: string;
  webpSrcSet?: string;
  sizes?: string;
  fallbackSrc?: string;
  fetchPriority?: 'high' | 'low' | 'auto';
  wrapperClassName?: string;
  wrapperStyle?: React.CSSProperties;
}

export default function SmoothImage({
  src,
  webpSrc,
  webpSrcSet,
  sizes,
  fallbackSrc,
  fetchPriority,
  wrapperClassName = '',
  wrapperStyle,
  className = '',
  style,
  alt = '',
  onLoad,
  onError,
  ...rest
}: SmoothImageProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [currentSrc, setCurrentSrc] = useState(src);
  const [disableWebp, setDisableWebp] = useState(false);

  useLayoutEffect(() => {
    setCurrentSrc(src);
    setDisableWebp(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  const imgFetchPriority =
    fetchPriority && fetchPriority !== 'auto'
      ? ({ fetchpriority: fetchPriority } as Record<string, string>)
      : {};

  const handleLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    setLoaded(true);
    onLoad?.(e);
  };

  const handleError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (!disableWebp && (webpSrc || webpSrcSet)) {
      setDisableWebp(true);
      return;
    }
    if (fallbackSrc && currentSrc !== fallbackSrc) {
      setCurrentSrc(fallbackSrc);
      return;
    }
    setLoaded(true);
    onError?.(e);
  };

  return (
    <span
      className={`smooth-img-shell ${loaded ? 'is-loaded' : ''} ${wrapperClassName}`.trim()}
      style={wrapperStyle}
    >
      <picture className="smooth-img-picture">
        {!disableWebp && (webpSrcSet || webpSrc) && (
          <source
            type="image/webp"
            srcSet={webpSrcSet || webpSrc}
            sizes={sizes}
          />
        )}
        <img
          ref={imgRef}
          src={currentSrc}
          alt={alt}
          decoding={rest.decoding ?? 'async'}
          className={`smooth-img ${loaded ? 'is-loaded' : ''} ${className}`.trim()}
          style={style}
          onLoad={handleLoad}
          onError={handleError}
          {...imgFetchPriority}
          {...rest}
        />
      </picture>
    </span>
  );
}
