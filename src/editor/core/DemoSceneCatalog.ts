export interface OfficialDemoScene {
  id: string;
  label: string;
  description: string;
  url: string;
}

export const OFFICIAL_DEMO_SCENES: OfficialDemoScene[] = [
  {
    id: 'demo-studio-lookdev',
    label: '01 · Studio PBR Look-Dev',
    description: 'Metallic & matte PBR showcase with key/rim lighting and Khronos PBR Neutral.',
    url: '/demos/01_studio_lookdev.redgpu.json',
  },
  {
    id: 'demo-motion-timeline',
    label: '02 · Motion Timeline & Curves',
    description: '3-second loop Cubic Bezier keyframe animation ready to play with Space.',
    url: '/demos/02_motion_timeline.redgpu.json',
  },
  {
    id: 'demo-outdoor-hud',
    label: '03 · Outdoor Daylight & 2D HUD',
    description: 'SkyAtmosphere daylight stage with 3D typography and 2D HUD overlay.',
    url: '/demos/03_outdoor_fx_hud.redgpu.json',
  },
];
