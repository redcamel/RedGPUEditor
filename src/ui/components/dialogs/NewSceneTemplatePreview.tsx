import { SCENE_TEMPLATE_ID, type SceneTemplateId } from '../../../editor/core/SceneTemplateCatalog';

export interface NewSceneTemplatePreviewProps {
  templateId: SceneTemplateId;
  className?: string;
}

export function NewSceneTemplatePreview({ templateId, className }: NewSceneTemplatePreviewProps) {
  switch (templateId) {
    case SCENE_TEMPLATE_ID.PRODUCT_STUDIO:
      return (
        <svg
          viewBox="0 0 160 70"
          preserveAspectRatio="xMidYMid slice"
          className={className}
          aria-hidden="true"
        >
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
          <ellipse
            cx="80"
            cy="54"
            rx="46"
            ry="10"
            fill="url(#ns-turn-disc)"
            stroke="rgba(226,232,240,0.22)"
            strokeWidth="0.9"
          />
          <ellipse cx="80" cy="53" rx="22" ry="4.5" fill="rgba(0,0,0,0.35)" />
          <circle cx="80" cy="34" r="16" fill="url(#ns-turn-sphere)" />
          <path
            d="M 67 24 A 16 16 0 0 0 67 44"
            fill="none"
            stroke="rgba(255,230,199,0.65)"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
          <path
            d="M 91 22 A 16 16 0 0 1 93 44"
            fill="none"
            stroke="rgba(158,197,255,0.8)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      );

    case SCENE_TEMPLATE_ID.OUTDOOR_DAYLIGHT:
      return (
        <svg
          viewBox="0 0 160 70"
          preserveAspectRatio="xMidYMid slice"
          className={className}
          aria-hidden="true"
        >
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
          <circle cx="112" cy="22" r="18" fill="url(#ns-day-sun)" />
          <circle cx="112" cy="22" r="4.5" fill="#fffbeb" />
          <path
            d="M 0 48 L 28 40 L 58 46 L 86 38 L 122 45 L 160 41 L 160 48 Z"
            fill="rgba(30,41,59,0.55)"
          />
          <ellipse cx="64" cy="56" rx="22" ry="4" fill="rgba(15,23,42,0.45)" />
        </svg>
      );

    case SCENE_TEMPLATE_ID.EMPTY_3D:
    default:
      return (
        <svg
          viewBox="0 0 160 70"
          preserveAspectRatio="xMidYMid slice"
          className={className}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ns-empty-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#141923" />
              <stop offset="100%" stopColor="#0c0f16" />
            </linearGradient>
          </defs>
          <rect width="160" height="70" fill="url(#ns-empty-bg)" />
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
          <line
            x1="80"
            y1="45"
            x2="96"
            y2="45"
            stroke="#ef4444"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line
            x1="80"
            y1="45"
            x2="80"
            y2="27"
            stroke="#22c55e"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <line
            x1="80"
            y1="45"
            x2="70"
            y2="52"
            stroke="#3b82f6"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="80" cy="45" r="2.2" fill="#eef2f7" />
        </svg>
      );
  }
}
