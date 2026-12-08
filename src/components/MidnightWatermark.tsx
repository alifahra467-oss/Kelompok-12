import React, { useEffect, useState } from 'react';

const STIU_LOGO_PATH = '/assets/aistudio/12783260_1091878314168988_608029739_a_cc0277f9.jpg';

let cachedTransparentLogoUrl: string | null = null;

function buildTransparentLogoDataUrl(img: HTMLImageElement): string | null {
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  if (!width || !height) return null;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, width, height);
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const minCh = Math.min(r, g, b);
    const blueDelta = b - r;

    // Bersihkan seluruh piksel putih / abu-abu terang latar JPEG menjadi transparan penuh (alpha = 0)
    const darkness = 230 - minCh;
    if (darkness <= 0) {
      data[i + 3] = 0;
      continue;
    }

    const alphaRatio = Math.min(1, darkness / 135);
    const alpha = Math.round(alphaRatio * 255);

    if (blueDelta > 28 && r > 20) {
      // Bagian kubah biru: gradien biru langit (#bae0ff -> #38a3f8)
      const t = Math.min(1, Math.max(0, (blueDelta - 28) / 170));
      data[i] = Math.round(186 - t * (186 - 56));
      data[i + 1] = Math.round(224 - t * (224 - 163));
      data[i + 2] = Math.round(255 - t * (255 - 248));
      data[i + 3] = alpha;
    } else if (blueDelta > 80 && r <= 20) {
      // Kubah biru pekat di sisi kanan
      data[i] = 56;
      data[i + 1] = 163;
      data[i + 2] = 248;
      data[i + 3] = alpha;
    } else {
      // Garis, kaligrafi Arab, buku, pena, dan tulisan STIU DARUL HIKMAH: putih bersih
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = alpha;
    }
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas.toDataURL('image/png');
}

export const MidnightWatermark: React.FC<{ opacityClass?: string }> = ({
  opacityClass = 'opacity-[0.12]',
}) => {
  const [logoSrc, setLogoSrc] = useState<string | null>(() => cachedTransparentLogoUrl);

  useEffect(() => {
    if (cachedTransparentLogoUrl) {
      setLogoSrc(cachedTransparentLogoUrl);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      try {
        const processed = buildTransparentLogoDataUrl(img);
        if (processed) {
          cachedTransparentLogoUrl = processed;
          setLogoSrc(processed);
        }
      } catch {
        // Ignore if canvas unavailable
      }
    };
    img.src = STIU_LOGO_PATH;

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-3 sm:inset-5 border border-[#e5b94c]/25 rounded-[20px] z-[2]"
      />
      {logoSrc && (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(72vw,540px)] h-[min(72vw,540px)] ${opacityClass} z-[1] flex items-center justify-center`}
        >
          <img
            src={logoSrc}
            alt=""
            className="w-full h-full object-contain select-none"
          />
        </div>
      )}
    </>
  );
};


