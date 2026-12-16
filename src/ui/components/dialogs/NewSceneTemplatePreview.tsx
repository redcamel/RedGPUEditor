import { SCENE_TEMPLATE_ID, type SceneTemplateId } from '../../../editor/core/SceneTemplateCatalog';

export interface NewSceneTemplatePreviewProps {
  templateId: SceneTemplateId;
  className?: string;
}

export function NewSceneTemplatePreview({ templateId, className }: NewSceneTemplatePreviewProps) {
  switch (templateId) {
    case SCENE_TEMPLATE_ID.EMPTY_3D:
      return (
        <svg viewBox="0 0 160 70" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="ns-empty-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#141923" />
              <stop offset="100%" stopColor="#0c0f16" />
            </linearGradient>
          </defs>
          <rect width="160" height="70" fill="url(#ns-empty-bg)" />
          {/* Perspective grid */}
          <g stroke="rgba(148,163,184,0.18)" strokeWidth="0.75">
            <line x1="12" y1="62" x2="148" y2="62" />
            <line x1="24" y1="52" x2="136" y2="52" />
            <line x1="36" y1="44" x2="124" y2="44" />
            <line x1="46" y1="38" x2="114" y2="38" />
            <line x1="80" y1="34" x2="80" y2="66" />
            <line x1="66" y1="36" x2="42" y2="66" />
            <line x1="94" y1="36" x2="118" y2="66" />
            <line x1="54" y1="38" x2="16" y2="64" />
            <line x1="106" y1="38" x2="144" y2="64" />
          </g>
          {/* Origin XYZ gizmo */}
          <line x1="80" y1="45" x2="96" y2="45" stroke="#ef4444" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="80" y1="45" x2="80" y2="27" stroke="#22c55e" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="80" y1="45" x2="70" y2="52" stroke="#3b82f6" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="80" cy="45" r="2.2" fill="#eef2f7" />
        </svg>
      );

    case SCENE_TEMPLATE_ID.PRODUCT_TURNTABLE:
      return (
        <svg viewBox="0 0 160 70" className={className} aria-hidden="true">
          <defs>
            <radialGradient id="ns-turn-glow" cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#354055" />
              <stop offset="65%" stopColor="#1c2331" />
              <stop offset="100%" stopColor="#111620" />
            </radialGradient>
            <linearGradient id="ns-turn-disc" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#2b3446" />
              <stop offset="50%" stopColor="#46536b" />
              <stop offset="100%" stopColor="#262e3e" />
            </linearGradient>
            <radialGradient id="ns-turn-sphere" cx="38%" cy="32%" r="65%">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="45%" stopColor="#94a3b8" />
              <stop offset="100%" stopColor="#334155" />
            </radialGradient>
          </defs>
          <rect width="160" height="70" fill="url(#ns-turn-glow)" />
          {/* Turntable stage */}
          <ellipse cx="80" cy="54" rx="46" ry="10" fill="url(#ns-turn-disc)" stroke="rgba(226,232,240,0.22)" strokeWidth="0.9" />
          <ellipse cx="80" cy="53" rx="22" ry="4.5" fill="rgba(0,0,0,0.35)" />
          {/* Hero product sphere with rim light */}
          <circle cx="80" cy="34" r="16" fill="url(#ns-turn-sphere)" />
          <path d="M 91 22 A 16 16 0 0 1 93 44" fill="none" stroke="rgba(158,197,255,0.75)" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );

    case SCENE_TEMPLATE_ID.OUTDOOR_DAYLIGHT:
      return (
        <svg viewBox="0 0 160 70" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="ns-day-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#265694" />
              <stop offset="58%" stopColor="#6ea6dc" />
              <stop offset="68%" stopColor="#dbeafe" />
              <stop offset="68.5%" stopColor="#3c4654" />
              <stop offset="100%" stopColor="#1e2530" />
            </linearGradient>
            <radialGradient id="ns-day-sun" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fffbeb" stopOpacity="1" />
              <stop offset="40%" stopColor="#fde68a" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="70" fill="url(#ns-day-sky)" />
          <circle cx="118" cy="22" r="18" fill="url(#ns-day-sun)" />
          <circle cx="118" cy="22" r="4.5" fill="#fffbeb" />
          {/* Distant horizon silhouettes */}
          <path d="M 0 48 L 28 40 L 58 46 L 86 38 L 122 45 L 160 41 L 160 48 Z" fill="rgba(30,41,59,0.55)" />
          {/* Ground shadow */}
          <ellipse cx="64" cy="56" rx="22" ry="4" fill="rgba(15,23,42,0.45)" />
        </svg>
      );

    case SCENE_TEMPLATE_ID.UI_2D_OVERLAY:
      return (
        <svg viewBox="0 0 160 70" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="ns-ui2d-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#181e2c" />
              <stop offset="100%" stopColor="#0f141e" />
            </linearGradient>
          </defs>
          <rect width="160" height="70" fill="url(#ns-ui2d-bg)" />
          {/* Subtle 3D cube behind */}
          <polygon points="108,24 126,33 126,53 108,44" fill="#283449" stroke="rgba(148,163,184,0.28)" strokeWidth="0.8" />
          <polygon points="108,24 90,33 90,53 108,44" fill="#1e2738" stroke="rgba(148,163,184,0.28)" strokeWidth="0.8" />
          <polygon points="108,16 126,24 108,33 90,24" fill="#3a4a66" stroke="rgba(148,163,184,0.35)" strokeWidth="0.8" />
          {/* 2D HUD card overlay */}
          <rect x="14" y="14" width="66" height="42" rx="4" fill="rgba(27,32,43,0.9)" stroke="#fb7185" strokeWidth="1.1" />
          <rect x="21" y="21" width="32" height="5" rx="2" fill="#eef2f7" />
          <rect x="21" y="30" width="48" height="3" rx="1.5" fill="rgba(180,191,209,0.55)" />
          <rect x="21" y="36" width="38" height="3" rx="1.5" fill="rgba(180,191,209,0.35)" />
          <rect x="21" y="44" width="22" height="6" rx="2" fill="#e03e52" />
        </svg>
      );

    case SCENE_TEMPLATE_ID.ANIMATION_STARTER:
      return (
        <svg viewBox="0 0 160 70" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="ns-anim-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1b2030" />
              <stop offset="100%" stopColor="#0f131d" />
            </linearGradient>
          </defs>
          <rect width="160" height="70" fill="url(#ns-anim-bg)" />
          {/* Subtle timeline grid */}
          <g stroke="rgba(148,163,184,0.12)" strokeWidth="0.75">
            <line x1="20" y1="54" x2="140" y2="54" />
            <line x1="40" y1="14" x2="40" y2="58" />
            <line x1="80" y1="14" x2="80" y2="58" />
            <line x1="120" y1="14" x2="120" y2="58" />
          </g>
          {/* Cubic Bezier motion curve */}
          <path
            d="M 24 48 C 46 48, 56 18, 80 18 C 104 18, 114 48, 136 48"
            fill="none"
            stroke="#5b8af0"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          {/* Tangent handle */}
          <line x1="58" y1="18" x2="102" y2="18" stroke="rgba(245,196,81,0.55)" strokeWidth="1" strokeDasharray="2 2" />
          <circle cx="58" cy="18" r="2" fill="#f5c451" />
          <circle cx="102" cy="18" r="2" fill="#f5c451" />
          {/* Gold keyframe diamonds */}
          <rect x="21" y="45" width="6" height="6" transform="rotate(45 24 48)" fill="#f5c451" />
          <rect x="77" y="15" width="6.5" height="6.5" transform="rotate(45 80 18)" fill="#f5c451" stroke="#0b0d12" strokeWidth="0.8" />
          <rect x="133" y="45" width="6" height="6" transform="rotate(45 136 48)" fill="#f5c451" />
        </svg>
      );

    case SCENE_TEMPLATE_ID.STUDIO_SHOWCASE:
    default:
      return (
        <svg viewBox="0 0 160 70" className={className} aria-hidden="true">
          <defs>
            <radialGradient id="ns-studio-bg" cx="50%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#2b3347" />
              <stop offset="65%" stopColor="#161b26" />
              <stop offset="100%" stopColor="#0d1017" />
            </radialGradient>
          </defs>
          <rect width="160" height="70" fill="url(#ns-studio-bg)" />
          {/* Ground reflection shadow */}
          <ellipse cx="80" cy="56" rx="30" ry="5.5" fill="rgba(0,0,0,0.45)" />
          {/* Isometric starter cube */}
          <polygon points="80,14 102,26 80,38 58,26" fill="#4b5a78" stroke="rgba(226,232,240,0.4)" strokeWidth="0.9" />
          <polygon points="58,26 80,38 80,55 58,43" fill="#273144" stroke="rgba(148,163,184,0.28)" strokeWidth="0.9" />
          <polygon points="102,26 80,38 80,55 102,43" fill="#36445e" stroke="rgba(148,163,184,0.3)" strokeWidth="0.9" />
          {/* Subtle crimson studio key rim */}
          <line x1="80" y1="14" x2="102" y2="26" stroke="rgba(224,62,82,0.75)" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
  }
}
