import type { GarmentColorVariant, GarmentItem } from '../types/tryon';

function shadeHex(hex: string, pct: number): string {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 0xff) + Math.round(2.55 * pct)));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + Math.round(2.55 * pct)));
  const b = Math.max(0, Math.min(255, (num & 0xff) + Math.round(2.55 * pct)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function aoDaiNuSvg(v: GarmentColorVariant): string {
  const dark = shadeHex(v.primary, -18);
  const light = shadeHex(v.primary, 12);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="560" viewBox="0 0 400 560">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${light}"/>
      <stop offset="55%" stop-color="${v.primary}"/>
      <stop offset="100%" stop-color="${dark}"/>
    </linearGradient>
    <linearGradient id="silk" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="45%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.18"/>
    </linearGradient>
  </defs>
  <!-- Sleeves & Body -->
  <path d="M168 38 C138 42 88 70 42 152 L82 182 L116 122 L112 238 L88 532 L192 540 L198 345 L202 345 L208 540 L312 532 L288 238 L284 122 L318 182 L358 152 C312 70 262 42 232 38 Z" fill="url(#g)"/>
  <path d="M168 38 C138 42 88 70 42 152 L82 182 L116 122 L112 238 L88 532 L192 540 L198 345 L202 345 L208 540 L312 532 L288 238 L284 122 L318 182 L358 152 C312 70 262 42 232 38 Z" fill="url(#silk)"/>
  <!-- Mandarin Collar -->
  <path d="M166 28 Q200 44 234 28 L236 52 Q200 68 164 52 Z" fill="${dark}" stroke="${v.accent}" stroke-width="2.5"/>
  <!-- Diagonal traditional button placket -->
  <path d="M200 56 Q244 82 276 146 L278 242" fill="none" stroke="${v.accent}" stroke-width="2.2" stroke-dasharray="4 3" opacity="0.9"/>
  <circle cx="212" cy="66" r="3.5" fill="${v.accent}"/>
  <circle cx="234" cy="86" r="3.5" fill="${v.accent}"/>
  <circle cx="256" cy="112" r="3.5" fill="${v.accent}"/>
  <circle cx="272" cy="142" r="3.5" fill="${v.accent}"/>
  <!-- Waist darts / subtle drape folds -->
  <path d="M138 175 Q150 230 144 280 M262 175 Q250 230 256 280" fill="none" stroke="#000" stroke-opacity="0.14" stroke-width="2"/>
  <path d="M126 350 L118 525 M274 350 L282 525" fill="none" stroke="#fff" stroke-opacity="0.14" stroke-width="2"/>
  <!-- Hoa Mai golden embroidery motifs -->
  <g transform="translate(152, 165)" fill="${v.accent}">
    <circle cx="0" cy="-9" r="5"/><circle cx="8" cy="-3" r="5"/><circle cx="5" cy="7" r="5"/><circle cx="-5" cy="7" r="5"/><circle cx="-8" cy="-3" r="5"/>
    <circle cx="0" cy="0" r="3.5" fill="#fff3c4"/>
  </g>
  <g transform="translate(174, 206) scale(0.8)" fill="${v.accent}">
    <circle cx="0" cy="-9" r="5"/><circle cx="8" cy="-3" r="5"/><circle cx="5" cy="7" r="5"/><circle cx="-5" cy="7" r="5"/><circle cx="-8" cy="-3" r="5"/>
    <circle cx="0" cy="0" r="3" fill="#fff3c4"/>
  </g>
  <g transform="translate(244, 428) scale(1.1)" fill="${v.accent}">
    <circle cx="0" cy="-9" r="5"/><circle cx="8" cy="-3" r="5"/><circle cx="5" cy="7" r="5"/><circle cx="-5" cy="7" r="5"/><circle cx="-8" cy="-3" r="5"/>
    <circle cx="0" cy="0" r="3.5" fill="#fff3c4"/>
  </g>
  <!-- Gold trim at cuffs & hem -->
  <path d="M44 150 L82 180 M356 150 L318 180 M90 526 L192 534 M208 534 L310 526" stroke="${v.accent}" stroke-width="3" fill="none" opacity="0.88"/>
</svg>`;
}

function aoDaiNamSvg(v: GarmentColorVariant): string {
  const dark = shadeHex(v.primary, -20);
  const light = shadeHex(v.primary, 10);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="520" viewBox="0 0 420 520">
  <defs>
    <linearGradient id="gn" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${light}"/>
      <stop offset="60%" stop-color="${v.primary}"/>
      <stop offset="100%" stop-color="${dark}"/>
    </linearGradient>
  </defs>
  <path d="M168 34 L86 58 L34 195 L86 218 L118 134 L112 496 L308 496 L302 134 L334 218 L386 195 L334 58 L252 34 Z" fill="url(#gn)"/>
  <!-- Structured collar -->
  <path d="M166 24 Q210 42 254 24 L256 50 Q210 66 164 50 Z" fill="${dark}" stroke="${v.accent}" stroke-width="3"/>
  <!-- Geometric brocade coin medallion -->
  <g transform="translate(210, 178)" stroke="${v.accent}" fill="none">
    <circle r="44" stroke-width="2.5" opacity="0.85"/>
    <circle r="34" stroke-width="1.5" stroke-dasharray="6 4" opacity="0.8"/>
    <rect x="-12" y="-12" width="24" height="24" stroke-width="2.2" transform="rotate(45)"/>
    <circle r="7" fill="${v.accent}" opacity="0.9"/>
  </g>
  <!-- Center placket & buttons -->
  <line x1="210" y1="54" x2="210" y2="495" stroke="${dark}" stroke-width="2"/>
  <path d="M210 56 L260 92 L292 140" fill="none" stroke="${v.accent}" stroke-width="2" opacity="0.85"/>
  <circle cx="232" cy="72" r="4" fill="${v.accent}"/>
  <circle cx="256" cy="90" r="4" fill="${v.accent}"/>
  <circle cx="276" cy="116" r="4" fill="${v.accent}"/>
  <!-- Hem & sleeve cuffs -->
  <path d="M36 192 L86 215 M384 192 L334 215 M112 486 L308 486" stroke="${v.accent}" stroke-width="3.5" fill="none"/>
</svg>`;
}

function blazerTetSvg(v: GarmentColorVariant): string {
  const dark = shadeHex(v.primary, -22);
  const light = shadeHex(v.primary, 12);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="440" viewBox="0 0 420 440">
  <defs>
    <linearGradient id="gb" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${light}"/>
      <stop offset="50%" stop-color="${v.primary}"/>
      <stop offset="100%" stop-color="${dark}"/>
    </linearGradient>
  </defs>
  <!-- Outer Jacket -->
  <path d="M158 30 L76 58 L32 238 L84 252 L114 134 L106 416 L204 420 L210 250 L216 420 L314 416 L306 134 L336 252 L388 238 L344 58 L262 30 L210 175 Z" fill="url(#gb)"/>
  <!-- Inner white dress shirt V-neck -->
  <polygon points="164,34 256,34 210,188" fill="#f8fafc"/>
  <!-- Lapels -->
  <path d="M158 30 L132 102 L162 114 L148 136 L210 218 L182 88 Z" fill="${dark}" stroke="${v.accent}" stroke-width="1.2" stroke-opacity="0.4"/>
  <path d="M262 30 L288 102 L258 114 L272 136 L210 218 L238 88 Z" fill="${dark}" stroke="${v.accent}" stroke-width="1.2" stroke-opacity="0.4"/>
  <!-- Pocket square & buttons -->
  <polygon points="244,142 278,136 268,154 244,154" fill="${v.accent}"/>
  <rect x="242" y="152" width="42" height="5" rx="2" fill="${dark}"/>
  <circle cx="204" cy="242" r="5.5" fill="${v.accent}"/>
  <circle cx="204" cy="296" r="5.5" fill="${v.accent}"/>
  <!-- Flap pockets -->
  <rect x="126" y="294" width="54" height="10" rx="3" fill="${dark}"/>
  <rect x="240" y="294" width="54" height="10" rx="3" fill="${dark}"/>
</svg>`;
}

function bomberTetSvg(v: GarmentColorVariant): string {
  const dark = shadeHex(v.primary, -20);
  const light = shadeHex(v.primary, 14);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="400" viewBox="0 0 420 400">
  <defs>
    <linearGradient id="gbm" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${light}"/>
      <stop offset="100%" stop-color="${v.primary}"/>
    </linearGradient>
  </defs>
  <!-- Raglan sleeves (cream/gold contrast) -->
  <path d="M158 34 L72 64 L28 228 L80 242 L116 132 L112 374 L308 374 L304 132 L340 242 L392 228 L348 64 L262 34 Z" fill="#f5ede0"/>
  <!-- Body panel -->
  <path d="M156 34 L118 124 L112 362 L308 362 L302 124 L264 34 Z" fill="url(#gbm)"/>
  <!-- Ribbed collar, cuffs, waistband -->
  <path d="M154 24 Q210 56 266 24 L260 44 Q210 72 160 44 Z" fill="${dark}" stroke="${v.accent}" stroke-width="2"/>
  <rect x="112" y="352" width="196" height="24" rx="4" fill="${dark}"/>
  <line x1="112" y1="364" x2="308" y2="364" stroke="${v.accent}" stroke-width="2"/>
  <!-- Zipper & festive chest emblem -->
  <line x1="210" y1="54" x2="210" y2="376" stroke="${v.accent}" stroke-width="3"/>
  <circle cx="256" cy="148" r="24" fill="${dark}" stroke="${v.accent}" stroke-width="2.5"/>
  <text x="256" y="156" text-anchor="middle" font-size="22" font-weight="bold" fill="${v.accent}" font-family="serif">福</text>
  <!-- Side pockets -->
  <line x1="138" y1="276" x2="158" y2="320" stroke="${v.accent}" stroke-width="3" stroke-linecap="round"/>
  <line x1="282" y1="276" x2="262" y2="320" stroke="${v.accent}" stroke-width="3" stroke-linecap="round"/>
</svg>`;
}

function sweaterTetSvg(v: GarmentColorVariant): string {
  const dark = shadeHex(v.primary, -16);
  const light = shadeHex(v.primary, 12);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="400" viewBox="0 0 420 400">
  <defs>
    <linearGradient id="gs" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${light}"/>
      <stop offset="100%" stop-color="${v.primary}"/>
    </linearGradient>
  </defs>
  <path d="M162 34 C132 42 82 64 34 196 L82 214 L118 128 L116 376 L304 376 L302 128 L338 214 L386 196 C338 64 288 42 258 34 Q210 62 162 34 Z" fill="url(#gs)"/>
  <!-- Crew neck -->
  <path d="M158 34 Q210 74 262 34" fill="none" stroke="${dark}" stroke-width="10" stroke-linecap="round"/>
  <path d="M162 34 Q210 70 258 34" fill="none" stroke="${v.accent}" stroke-width="2" stroke-dasharray="5 3"/>
  <!-- Festive Fair-Isle geometric band -->
  <rect x="117" y="132" width="186" height="44" fill="${dark}" opacity="0.55"/>
  <path d="M118 154 L138 138 L158 154 L178 138 L198 154 L218 138 L238 154 L258 138 L278 154 L298 138" fill="none" stroke="${v.accent}" stroke-width="3"/>
  <!-- Lucky envelope / coin print -->
  <rect x="182" y="206" width="56" height="76" rx="6" fill="${dark}" stroke="${v.accent}" stroke-width="2.5"/>
  <circle cx="210" cy="244" r="14" fill="${v.accent}"/>
  <rect x="204" y="238" width="12" height="12" fill="${dark}"/>
  <!-- Ribbed hem -->
  <rect x="116" y="354" width="188" height="22" rx="3" fill="${dark}"/>
</svg>`;
}

function soMiLuaSvg(v: GarmentColorVariant): string {
  const dark = shadeHex(v.primary, -15);
  const light = shadeHex(v.primary, 14);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="410" viewBox="0 0 400 410">
  <defs>
    <linearGradient id="gsm" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${light}"/>
      <stop offset="60%" stop-color="${v.primary}"/>
      <stop offset="100%" stop-color="${dark}"/>
    </linearGradient>
  </defs>
  <path d="M160 32 L78 58 L42 192 L90 206 L114 134 L112 384 Q200 398 288 384 L286 134 L310 206 L358 192 L322 58 L240 32 Z" fill="url(#gsm)"/>
  <!-- Collar -->
  <polygon points="158,30 200,56 176,72 150,48" fill="${light}" stroke="${v.accent}" stroke-width="1.5"/>
  <polygon points="242,30 200,56 224,72 250,48" fill="${light}" stroke="${v.accent}" stroke-width="1.5"/>
  <!-- Placket + pearl buttons -->
  <rect x="195" y="54" width="10" height="334" fill="${dark}" opacity="0.25"/>
  <circle cx="200" cy="88" r="3.5" fill="${v.accent}"/>
  <circle cx="200" cy="140" r="3.5" fill="${v.accent}"/>
  <circle cx="200" cy="192" r="3.5" fill="${v.accent}"/>
  <circle cx="200" cy="244" r="3.5" fill="${v.accent}"/>
  <circle cx="200" cy="296" r="3.5" fill="${v.accent}"/>
  <!-- Silk sheen highlights -->
  <path d="M140 85 Q160 190 135 320" fill="none" stroke="#fff" stroke-opacity="0.24" stroke-width="6" stroke-linecap="round"/>
</svg>`;
}

function kinhMatTetSvg(v: GarmentColorVariant): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="110" viewBox="0 0 320 110">
  <defs>
    <linearGradient id="lens" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${v.primary}" stop-opacity="0.88"/>
      <stop offset="100%" stop-color="#111827" stop-opacity="0.92"/>
    </linearGradient>
  </defs>
  <!-- Left lens -->
  <rect x="22" y="18" width="114" height="74" rx="26" fill="url(#lens)" stroke="${v.accent}" stroke-width="6"/>
  <!-- Right lens -->
  <rect x="184" y="18" width="114" height="74" rx="26" fill="url(#lens)" stroke="${v.accent}" stroke-width="6"/>
  <!-- Bridge & temples -->
  <path d="M136 42 Q160 28 184 42" fill="none" stroke="${v.accent}" stroke-width="6" stroke-linecap="round"/>
  <line x1="6" y1="36" x2="22" y2="42" stroke="${v.accent}" stroke-width="6" stroke-linecap="round"/>
  <line x1="298" y1="42" x2="314" y2="36" stroke="${v.accent}" stroke-width="6" stroke-linecap="round"/>
  <!-- Lens glare -->
  <path d="M40 30 L74 30 L48 76 L32 76 Z" fill="#ffffff" opacity="0.22"/>
  <path d="M202 30 L236 30 L210 76 L194 76 Z" fill="#ffffff" opacity="0.22"/>
</svg>`;
}

function nonLaTetSvg(v: GarmentColorVariant): string {
  const dark = shadeHex(v.primary, -22);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="200" viewBox="0 0 440 200">
  <defs>
    <linearGradient id="nl" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${v.primary}"/>
      <stop offset="100%" stop-color="${dark}"/>
    </linearGradient>
  </defs>
  <path d="M16 168 L220 18 L424 168 Q220 192 16 168 Z" fill="url(#nl)" stroke="${v.accent}" stroke-width="4"/>
  <!-- Bamboo ribs -->
  <path d="M68 156 Q220 174 372 156" fill="none" stroke="#92400e" stroke-opacity="0.35" stroke-width="2"/>
  <path d="M116 120 Q220 134 324 120" fill="none" stroke="#92400e" stroke-opacity="0.35" stroke-width="2"/>
  <path d="M162 84 Q220 94 278 84" fill="none" stroke="#92400e" stroke-opacity="0.35" stroke-width="2"/>
  <!-- Red silk chin ribbon accent -->
  <path d="M150 174 Q220 196 290 174" fill="none" stroke="#dc2626" stroke-width="4" opacity="0.85"/>
  <text x="220" y="142" text-anchor="middle" font-size="22" font-weight="bold" fill="#b91c1c" font-family="serif">Xuân 2027</text>
</svg>`;
}

function khanChoangTetSvg(v: GarmentColorVariant): string {
  const dark = shadeHex(v.primary, -20);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="280" viewBox="0 0 360 280">
  <defs>
    <linearGradient id="kc" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${v.primary}"/>
      <stop offset="100%" stop-color="${dark}"/>
    </linearGradient>
  </defs>
  <!-- Draping tails -->
  <path d="M108 58 L92 252 L148 248 L164 78 Z" fill="${dark}"/>
  <path d="M214 58 L228 228 L278 218 L254 58 Z" fill="url(#kc)"/>
  <!-- Neck wrap -->
  <path d="M84 36 Q180 98 276 36 Q268 92 180 112 Q92 92 84 36 Z" fill="url(#kc)" stroke="${v.accent}" stroke-width="2.5"/>
  <!-- Fringe tassels -->
  <path d="M96 252 L94 272 M112 251 L110 272 M128 250 L127 271 M144 249 L144 270" stroke="${v.accent}" stroke-width="3" stroke-linecap="round"/>
  <path d="M232 228 L234 248 M248 225 L251 245 M264 222 L268 242" stroke="${v.accent}" stroke-width="3" stroke-linecap="round"/>
</svg>`;
}

export const TET_CATALOG: GarmentItem[] = [
  {
    id: 'ao-dai-hoa-mai',
    name: 'Áo Dài Hoa Mai',
    subtitle: 'Lụa thêu mai vàng truyền thống',
    category: 'ao-dai',
    slot: 'outfit',
    badge: 'Hot Tết',
    occasion: 'Chúc Tết gia đình · Chụp ảnh du xuân',
    anchors: {
      leftShoulderU: 0.27,
      rightShoulderU: 0.73,
      shoulderV: 0.10,
      collarV: 0.08,
      hemV: 0.96,
      waistRatio: 0.84,
      hemRatio: 1.24,
    },
    defaultFit: {
      scaleX: 1.09,
      scaleY: 1.56,
      offsetX: 0,
      offsetY: -0.05,
      rotationDeg: 0,
      opacity: 0.96,
      curveDepth: 0.3,
    },
    variants: [
      { id: 'do-son', label: 'Đỏ Son', primary: '#c81e2b', accent: '#facc15' },
      { id: 'vang-mai', label: 'Vàng Mai', primary: '#d97706', accent: '#fef08a' },
      { id: 'ngoc-bich', label: 'Ngọc Bích', primary: '#0f766e', accent: '#fde047' },
    ],
    renderSvg: aoDaiNuSvg,
  },
  {
    id: 'ao-dai-nam-gam',
    name: 'Áo Dài Nam Gấm',
    subtitle: 'Gấm đứng phom · Huy hiệu đồng tiền',
    category: 'ao-dai',
    slot: 'outfit',
    badge: 'Bán chạy',
    occasion: 'Đi lễ chùa · Họp mặt đầu năm',
    anchors: {
      leftShoulderU: 0.24,
      rightShoulderU: 0.76,
      shoulderV: 0.11,
      collarV: 0.08,
      hemV: 0.95,
      waistRatio: 0.95,
      hemRatio: 1.08,
    },
    defaultFit: {
      scaleX: 1.06,
      scaleY: 1.48,
      offsetX: 0,
      offsetY: -0.02,
      rotationDeg: 0,
      opacity: 0.96,
      curveDepth: 0.25,
    },
    variants: [
      { id: 'do-do', label: 'Đỏ Đô', primary: '#991b1b', accent: '#fbbf24' },
      { id: 'xanh-than', label: 'Xanh Than', primary: '#1e3a5f', accent: '#facc15' },
      { id: 'vang-dong', label: 'Vàng Đồng', primary: '#b45309', accent: '#fef3c7' },
    ],
    renderSvg: aoDaiNamSvg,
  },
  {
    id: 'blazer-du-xuan',
    name: 'Blazer Du Xuân',
    subtitle: 'Form tailored lịch lãm · Khăn túi gold',
    category: 'outerwear',
    slot: 'outfit',
    badge: 'Smart Casual',
    occasion: 'Cafe đầu năm · Gặp gỡ đối tác',
    anchors: {
      leftShoulderU: 0.22,
      rightShoulderU: 0.78,
      shoulderV: 0.12,
      collarV: 0.10,
      hemV: 0.95,
      waistRatio: 0.93,
      hemRatio: 1.02,
    },
    defaultFit: {
      scaleX: 1.08,
      scaleY: 1.24,
      offsetX: 0,
      offsetY: -0.02,
      rotationDeg: 0,
      opacity: 0.96,
      curveDepth: 0.22,
    },
    variants: [
      { id: 'do-ruou', label: 'Đỏ Rượu', primary: '#7f1d1d', accent: '#fbbf24' },
      { id: 'kem-sang', label: 'Kem Sữa', primary: '#d6cfc2', accent: '#b45309' },
      { id: 'den-tuyen', label: 'Đen Tuyền', primary: '#1f2937', accent: '#facc15' },
    ],
    renderSvg: blazerTetSvg,
  },
  {
    id: 'bomber-tet-lan',
    name: 'Bomber Chữ Phúc',
    subtitle: 'Streetwear Raglan · Năng động đi phố',
    category: 'outerwear',
    slot: 'outfit',
    badge: 'Streetwear',
    occasion: 'Dạo đường hoa · Đi chơi bạn bè',
    anchors: {
      leftShoulderU: 0.22,
      rightShoulderU: 0.78,
      shoulderV: 0.13,
      collarV: 0.10,
      hemV: 0.93,
      waistRatio: 0.97,
      hemRatio: 0.98,
    },
    defaultFit: {
      scaleX: 1.1,
      scaleY: 1.16,
      offsetX: 0,
      offsetY: -0.01,
      rotationDeg: 0,
      opacity: 0.96,
      curveDepth: 0.25,
    },
    variants: [
      { id: 'do-tuoi', label: 'Đỏ Tươi', primary: '#dc2626', accent: '#fde047' },
      { id: 'xanh-reu', label: 'Xanh Rêu', primary: '#14532d', accent: '#fbbf24' },
    ],
    renderSvg: bomberTetSvg,
  },
  {
    id: 'sweater-tai-loc',
    name: 'Sweater Lì Xì',
    subtitle: 'Len dệt họa tiết bao lì xì may mắn',
    category: 'tops',
    slot: 'outfit',
    occasion: 'Đón giao thừa · Du xuân Đà Lạt',
    anchors: {
      leftShoulderU: 0.23,
      rightShoulderU: 0.77,
      shoulderV: 0.13,
      collarV: 0.11,
      hemV: 0.94,
      waistRatio: 0.97,
      hemRatio: 0.98,
    },
    defaultFit: {
      scaleX: 1.08,
      scaleY: 1.14,
      offsetX: 0,
      offsetY: -0.01,
      rotationDeg: 0,
      opacity: 0.95,
      curveDepth: 0.28,
    },
    variants: [
      { id: 'do-loc', label: 'Đỏ Lộc', primary: '#b91c1c', accent: '#facc15' },
      { id: 'kem-am', label: 'Kem Ấm', primary: '#cbbba0', accent: '#b91c1c' },
    ],
    renderSvg: sweaterTetSvg,
  },
  {
    id: 'somi-lua-tet',
    name: 'Sơ Mi Lụa Tơ',
    subtitle: 'Lụa rủ nhẹ · Thanh lịch đầu xuân',
    category: 'tops',
    slot: 'outfit',
    occasion: 'Chúc Tết họ hàng · Tiệc tân niên',
    anchors: {
      leftShoulderU: 0.23,
      rightShoulderU: 0.77,
      shoulderV: 0.12,
      collarV: 0.10,
      hemV: 0.94,
      waistRatio: 0.95,
      hemRatio: 1.01,
    },
    defaultFit: {
      scaleX: 1.05,
      scaleY: 1.18,
      offsetX: 0,
      offsetY: -0.02,
      rotationDeg: 0,
      opacity: 0.95,
      curveDepth: 0.24,
    },
    variants: [
      { id: 'vang-kim', label: 'Vàng Kim', primary: '#ca8a04', accent: '#fef9c3' },
      { id: 'trang-nga', label: 'Trắng Ngà', primary: '#e7e5e4', accent: '#d97706' },
      { id: 'do-ruby', label: 'Đỏ Ruby', primary: '#9f1239', accent: '#fde047' },
    ],
    renderSvg: soMiLuaSvg,
  },
  {
    id: 'kinh-mat-tet',
    name: 'Kính Mát Du Xuân',
    subtitle: 'Layer phụ kiện mắt — chuẩn web mắt kính',
    category: 'accessories',
    slot: 'accessory',
    badge: 'AR Face',
    occasion: 'Phối kèm Áo Dài / Blazer',
    anchors: {
      leftShoulderU: 0.2,
      rightShoulderU: 0.8,
      shoulderV: 0.2,
      collarV: 0.2,
      hemV: 0.8,
      waistRatio: 1,
      hemRatio: 1,
    },
    defaultFit: {
      scaleX: 1.0,
      scaleY: 1.0,
      offsetX: 0,
      offsetY: 0,
      rotationDeg: 0,
      opacity: 0.96,
      curveDepth: 0,
    },
    variants: [
      { id: 'amber-gold', label: 'Hổ Phách', primary: '#78350f', accent: '#f59e0b' },
      { id: 'obsidian', label: 'Đen Vàng', primary: '#18181b', accent: '#facc15' },
    ],
    renderSvg: kinhMatTetSvg,
  },
  {
    id: 'non-la-tet',
    name: 'Nón Lá Xuân 2027',
    subtitle: 'Nón lá thư pháp · Quai lụa đỏ',
    category: 'accessories',
    slot: 'accessory',
    badge: 'AR Head',
    occasion: 'Chụp ảnh Áo Dài ngoài trời',
    anchors: {
      leftShoulderU: 0.2,
      rightShoulderU: 0.8,
      shoulderV: 0.2,
      collarV: 0.2,
      hemV: 0.8,
      waistRatio: 1,
      hemRatio: 1,
    },
    defaultFit: {
      scaleX: 1.0,
      scaleY: 1.0,
      offsetX: 0,
      offsetY: 0,
      rotationDeg: 0,
      opacity: 0.97,
      curveDepth: 0,
    },
    variants: [
      { id: 'tre-vang', label: 'Lá Vàng', primary: '#fde68a', accent: '#d97706' },
    ],
    renderSvg: nonLaTetSvg,
  },
  {
    id: 'khan-choang-tet',
    name: 'Khăn Choàng Lụa',
    subtitle: 'Khăn quàng cổ tua rua may mắn',
    category: 'accessories',
    slot: 'accessory',
    occasion: 'Phối áo khoác / sweater',
    anchors: {
      leftShoulderU: 0.2,
      rightShoulderU: 0.8,
      shoulderV: 0.2,
      collarV: 0.2,
      hemV: 0.8,
      waistRatio: 1,
      hemRatio: 1,
    },
    defaultFit: {
      scaleX: 1.0,
      scaleY: 1.0,
      offsetX: 0,
      offsetY: 0,
      rotationDeg: 0,
      opacity: 0.95,
      curveDepth: 0,
    },
    variants: [
      { id: 'do-may-man', label: 'Đỏ May Mắn', primary: '#b91c1c', accent: '#facc15' },
      { id: 'vang-am', label: 'Vàng Nghệ', primary: '#d97706', accent: '#fef08a' },
    ],
    renderSvg: khanChoangTetSvg,
  },
];
