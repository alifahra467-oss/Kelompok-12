import React from 'react';

export const MidnightWatermark: React.FC<{ opacityClass?: string }> = ({
  opacityClass = 'opacity-[0.12]',
}) => {
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-3 sm:inset-5 border border-[#e5b94c]/25 rounded-[20px] z-[2]"
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(72vw,540px)] h-[min(72vw,540px)] ${opacityClass} z-[1]`}
      >
        <svg viewBox="0 0 500 500" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
          <defs>
            <linearGradient id="domeMidnightWatermark" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#bae0ff" />
              <stop offset="100%" stopColor="#38a3f8" />
            </linearGradient>
            <path id="topArcMidnightWatermark" d="M 75,215 A 180,155 0 0,1 425,215" fill="none" />
            <path id="botArcMidnightWatermark" d="M 65,235 A 190,165 0 0,0 435,235" fill="none" />
          </defs>
          <text
            fill="#ffffff"
            fontFamily="'Amiri', serif"
            fontSize="29"
            fontWeight="700"
          >
            <textPath href="#topArcMidnightWatermark" startOffset="50%" textAnchor="middle">
              كلية دار الحكمة لعلم أصول الدين
            </textPath>
          </text>
          <g stroke="#ffffff" strokeWidth="4.5" fill="none">
            <ellipse cx="250" cy="225" rx="165" ry="125" />
            <path d="M 135,140 Q 250,175 365,140" />
            <path d="M 88,200 Q 250,210 412,200" />
            <path d="M 92,255 Q 250,245 408,255" />
            <path d="M 135,310 Q 250,275 365,310" />
            <path d="M 185,107 Q 140,225 185,343" />
            <path d="M 315,107 Q 360,225 315,343" />
          </g>
          <path
            d="M 150,200 C 150,150 220,130 250,100 C 280,130 350,150 350,200 Z"
            fill="url(#domeMidnightWatermark)"
            stroke="#ffffff"
            strokeWidth="4.5"
          />
          <g fill="#07223a" stroke="#ffffff" strokeWidth="4.5">
            <polygon points="250,102 238,295 262,295" />
            <path d="M 238,295 L 233,315 L 250,350 L 267,315 L 262,295 Z" />
            <line x1="250" y1="350" x2="250" y2="323" />
            <circle cx="250" cy="318" r="3.5" fill="#ffffff" />
          </g>
          <text
            fill="#ffffff"
            fontFamily="'Plus Jakarta Sans', sans-serif"
            fontSize="18.5"
            fontWeight="800"
          >
            <textPath href="#botArcMidnightWatermark" startOffset="50%" textAnchor="middle">
              SEKOLAH TINGGI ILMU USHULUDDIN DARUL HIKMAH
            </textPath>
          </text>
          <g transform="translate(0, 12)">
            <path
              d="M 140,395 Q 195,375 250,395 Q 305,375 360,395 L 350,418 Q 300,400 250,418 Q 200,400 150,418 Z"
              fill="#ffffff"
            />
            <path
              d="M 152,365 Q 202,350 250,372 Q 298,350 348,365 L 355,402 Q 302,383 250,405 Q 198,383 145,402 Z"
              fill="#07223a"
              stroke="#ffffff"
              strokeWidth="4"
            />
            <line x1="250" y1="372" x2="250" y2="405" stroke="#ffffff" strokeWidth="4" />
          </g>
          <text
            x="250"
            y="468"
            textAnchor="middle"
            fill="#ffffff"
            fontFamily="'Plus Jakarta Sans', sans-serif"
            fontSize="30"
            fontWeight="800"
          >
            STIU DARUL HIKMAH
          </text>
        </svg>
      </div>
    </>
  );
};
