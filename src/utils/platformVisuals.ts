import type {
  PlatformMaterialId,
  PlatformShapeId,
  PlatformSizeId,
} from '../types/project';

/**
 * Renders distinct bespoke inline SVG illustrations for platform sizes, silhouettes,
 * and materials so children never see identical recolored squares.
 */
export function getPlatformMaterialSvgDataUrl(materialId: PlatformMaterialId): string {
  const svgs: Record<PlatformMaterialId, string> = {
    // Organic fluffy cloud with soft curved puffs & flat walkable top
    cloud: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 68" fill="none">
      <defs>
        <linearGradient id="cTop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#FFFFFF"/>
          <stop offset="70%" stop-color="#E6F4FE"/>
          <stop offset="100%" stop-color="#B9DEF9"/>
        </linearGradient>
      </defs>
      <path d="M22 22 C36 16, 84 16, 98 22 C109 22, 114 31, 108 39 C112 48, 102 56, 91 54 C84 61, 68 62, 60 56 C50 62, 34 61, 28 54 C16 56, 8 47, 13 38 C7 30, 12 22, 22 22 Z" fill="url(#cTop)" stroke="#7BB5E3" stroke-width="2.5"/>
      <path d="M23 22 C44 19, 76 19, 97 22" stroke="#FFFFFF" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="34" cy="36" r="10" fill="#FFFFFF" opacity="0.65"/>
      <circle cx="62" cy="34" r="12" fill="#FFFFFF" opacity="0.7"/>
      <circle cx="88" cy="37" r="9" fill="#FFFFFF" opacity="0.65"/>
      <path d="M28 48 Q44 54 58 49 Q74 55 92 48" stroke="#9ACAF0" stroke-width="2" stroke-linecap="round" fill="none"/>
    </svg>`,

    // Warm wooden bridge planks with vertical grain, beams & iron nails
    wood: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 68" fill="none">
      <rect x="8" y="14" width="104" height="16" rx="4" fill="#C97E3E" stroke="#6B3D16" stroke-width="2.4"/>
      <line x1="12" y1="18" x2="108" y2="18" stroke="#EAB67E" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="42" y1="14" x2="42" y2="30" stroke="#6B3D16" stroke-width="2"/>
      <line x1="78" y1="14" x2="78" y2="30" stroke="#6B3D16" stroke-width="2"/>
      <rect x="16" y="30" width="88" height="18" rx="3" fill="#9D5925" stroke="#5A3010" stroke-width="2.2"/>
      <path d="M26 39 H54 M66 36 H92" stroke="#7A4217" stroke-width="2" stroke-linecap="round"/>
      <rect x="24" y="48" width="14" height="13" rx="2" fill="#7D4318" stroke="#5A3010" stroke-width="2"/>
      <rect x="82" y="48" width="14" height="13" rx="2" fill="#7D4318" stroke="#5A3010" stroke-width="2"/>
      <circle cx="17" cy="22" r="2" fill="#475569"/>
      <circle cx="49" cy="22" r="2" fill="#475569"/>
      <circle cx="85" cy="22" r="2" fill="#475569"/>
      <circle cx="103" cy="22" r="2" fill="#475569"/>
    </svg>`,

    // Ancient mossy stone slab with cracks, layered rock & green moss accents
    stone: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 68" fill="none">
      <path d="M10 16 H110 L105 46 L86 58 L54 55 L28 59 L14 45 Z" fill="#7E8A97" stroke="#3E4752" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="10" y="14" width="100" height="11" rx="3" fill="#9AA6B2" stroke="#3E4752" stroke-width="2.2"/>
      <path d="M14 14 Q28 19 42 15 Q56 20 68 14 L42 14 Z" fill="#5CB85C" stroke="#2E6B30" stroke-width="1.5"/>
      <path d="M84 14 Q96 20 108 15 L108 14 Z" fill="#5CB85C" stroke="#2E6B30" stroke-width="1.5"/>
      <path d="M34 26 L40 38 L33 48" stroke="#47515C" stroke-width="2.2" stroke-linecap="round"/>
      <path d="M74 28 L82 36 L77 50" stroke="#47515C" stroke-width="2.2" stroke-linecap="round"/>
      <polygon points="48,32 62,32 60,42 46,41" fill="#64707D" opacity="0.65"/>
    </svg>`,

    // Glacial ice ledge with sparkling top crust and hanging icicles
    ice: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 68" fill="none">
      <path d="M10 15 H110 L106 38 L94 56 L80 41 L64 61 L50 42 L34 57 L22 40 L12 37 Z" fill="#7DD3FC" stroke="#0369A1" stroke-width="2.4" stroke-linejoin="round"/>
      <rect x="10" y="14" width="100" height="11" rx="4" fill="#E0F2FE" stroke="#0284C7" stroke-width="2.2"/>
      <path d="M22 18 L34 18 M54 18 L76 18 M88 18 L99 18" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round"/>
      <polygon points="32,26 42,26 35,44" fill="#BAE6FD" opacity="0.8"/>
      <polygon points="62,26 72,26 65,48" fill="#BAE6FD" opacity="0.8"/>
    </svg>`,

    // Glowing crystal platform with faceted mineral clusters underneath and sides
    crystal: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 68" fill="none">
      <polygon points="14,16 106,16 100,40 82,53 38,53 20,40" fill="#5B21B6" stroke="#2E1065" stroke-width="2.4" stroke-linejoin="round"/>
      <rect x="12" y="13" width="96" height="11" rx="3" fill="#A78BFA" stroke="#3B0764" stroke-width="2.2"/>
      <polygon points="18,41 26,28 34,43 25,58" fill="#22D3EE" stroke="#0E7490" stroke-width="1.8"/>
      <polygon points="52,44 60,30 68,44 60,62" fill="#38BDF8" stroke="#0369A1" stroke-width="1.8"/>
      <polygon points="86,42 94,29 102,43 93,57" fill="#E879F9" stroke="#86198F" stroke-width="1.8"/>
      <line x1="28" y1="17" x2="90" y2="17" stroke="#EDE9FE" stroke-width="2.4" stroke-linecap="round"/>
    </svg>`,

    // Sci-fi metal deck with glowing cyber trim, vents & rivets
    metal: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 68" fill="none">
      <polygon points="10,15 110,15 104,49 16,49" fill="#334155" stroke="#0F172A" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="10" y="14" width="100" height="10" rx="2" fill="#64748B" stroke="#0F172A" stroke-width="2.2"/>
      <rect x="18" y="28" width="84" height="5" rx="2.5" fill="#22D3EE"/>
      <rect x="26" y="38" width="20" height="6" rx="1.5" fill="#1E293B" stroke="#475569" stroke-width="1.4"/>
      <rect x="74" y="38" width="20" height="6" rx="1.5" fill="#1E293B" stroke="#475569" stroke-width="1.4"/>
      <circle cx="17" cy="19" r="2" fill="#E2E8F0"/>
      <circle cx="103" cy="19" r="2" fill="#E2E8F0"/>
    </svg>`,

    // Floating enchanted stone with glowing runes & orbiting sparkles
    magic: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 68" fill="none">
      <path d="M12 16 H108 L98 44 L60 58 L22 44 Z" fill="#4338CA" stroke="#1E1B4B" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="10" y="13" width="100" height="11" rx="4" fill="#818CF8" stroke="#1E1B4B" stroke-width="2.2"/>
      <path d="M36 33 L42 27 L48 33 L42 41 Z M72 33 L78 27 L84 33 L78 41 Z" fill="#FDE047"/>
      <path d="M55 30 H65 M60 26 V42" stroke="#38BDF8" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="16" cy="54" r="3" fill="#FDE047"/>
      <circle cx="103" cy="52" r="2.5" fill="#67E8F9"/>
    </svg>`,
  };

  return `data:image/svg+xml;utf8,${encodeURIComponent(svgs[materialId] || svgs.stone)}`;
}

/**
 * Visual proportional SVG icon for platform silhouettes (strictly 2D side view with flat walkable top).
 */
export function getPlatformShapeSvgDataUrl(shapeId: PlatformShapeId): string {
  const svgs: Record<PlatformShapeId, string> = {
    block: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 54" fill="none">
      <rect x="20" y="10" width="56" height="34" rx="4" fill="#A7F3D0" stroke="#0F766E" stroke-width="2.5"/>
      <rect x="20" y="10" width="56" height="9" rx="3" fill="#14B8A6" stroke="#0F766E" stroke-width="2.2"/>
      <line x1="25" y1="10" x2="71" y2="10" stroke="#042F2E" stroke-width="2.5" stroke-dasharray="4 3"/>
    </svg>`,
    island: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 54" fill="none">
      <path d="M12 12 H84 L74 34 L54 46 L34 39 L18 29 Z" fill="#99F6E4" stroke="#0F766E" stroke-width="2.4" stroke-linejoin="round"/>
      <rect x="10" y="10" width="76" height="8" rx="3" fill="#14B8A6" stroke="#0F766E" stroke-width="2.2"/>
    </svg>`,
    bridge: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 54" fill="none">
      <rect x="8" y="12" width="80" height="11" rx="3" fill="#14B8A6" stroke="#0F766E" stroke-width="2.4"/>
      <rect x="16" y="23" width="10" height="20" rx="2" fill="#99F6E4" stroke="#0F766E" stroke-width="2.2"/>
      <rect x="70" y="23" width="10" height="20" rx="2" fill="#99F6E4" stroke="#0F766E" stroke-width="2.2"/>
      <path d="M26 24 Q48 34 70 24" stroke="#0F766E" stroke-width="2.2" fill="none"/>
    </svg>`,
    'floating-slab': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 54" fill="none">
      <rect x="10" y="13" width="76" height="16" rx="6" fill="#14B8A6" stroke="#0F766E" stroke-width="2.4"/>
      <line x1="20" y1="36" x2="76" y2="36" stroke="#2DD4BF" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="28" cy="43" r="2.2" fill="#0F766E"/>
      <circle cx="48" cy="45" r="2.2" fill="#0F766E"/>
      <circle cx="68" cy="43" r="2.2" fill="#0F766E"/>
    </svg>`,
    stepped: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 54" fill="none">
      <rect x="10" y="22" width="38" height="20" rx="3" fill="#99F6E4" stroke="#0F766E" stroke-width="2.2"/>
      <rect x="44" y="12" width="42" height="30" rx="3" fill="#14B8A6" stroke="#0F766E" stroke-width="2.4"/>
      <line x1="12" y1="22" x2="44" y2="22" stroke="#042F2E" stroke-width="2.5"/>
      <line x1="46" y1="12" x2="84" y2="12" stroke="#042F2E" stroke-width="2.5"/>
    </svg>`,
    custom: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 54" fill="none">
      <rect x="14" y="12" width="68" height="24" rx="8" fill="#CCFBF1" stroke="#0F766E" stroke-width="2.3" stroke-dasharray="5 3"/>
      <path d="M48 18 L51 24 L57 25 L52 29 L54 35 L48 32 L42 35 L44 29 L39 25 L45 24 Z" fill="#14B8A6"/>
    </svg>`,
  };
  return `data:image/svg+xml;utf8,${encodeURIComponent(svgs[shapeId] || svgs.block)}`;
}

/**
 * Proportional visual preview for 1x1, 2x1, and 3x1 platform sizes.
 */
export function getPlatformSizeSvgDataUrl(sizeId: PlatformSizeId): string {
  const cols = sizeId === '3x1' ? 3 : sizeId === '2x1' ? 2 : 1;
  const cellW = 28;
  const totalW = cols * cellW;
  const startX = (104 - totalW) / 2;
  const dividers =
    cols === 1
      ? ''
      : cols === 2
        ? `<line x1="${startX + cellW}" y1="14" x2="${startX + cellW}" y2="42" stroke="#0F766E" stroke-width="1.6" stroke-dasharray="3 3" opacity="0.55"/>`
        : `<line x1="${startX + cellW}" y1="14" x2="${startX + cellW}" y2="42" stroke="#0F766E" stroke-width="1.6" stroke-dasharray="3 3" opacity="0.55"/>
           <line x1="${startX + cellW * 2}" y1="14" x2="${startX + cellW * 2}" y2="42" stroke="#0F766E" stroke-width="1.6" stroke-dasharray="3 3" opacity="0.55"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 104 56" fill="none">
    <rect x="${startX}" y="14" width="${totalW}" height="28" rx="6" fill="#20B5A7" stroke="#0F524C" stroke-width="2.4"/>
    <rect x="${startX + 2}" y="14" width="${totalW - 4}" height="8" rx="4" fill="#5EEAD4"/>
    ${dividers}
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
