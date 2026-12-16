import * as RedGPU from 'redgpu';
import {
  DEFAULT_TEXTURE_SAMPLER_CONFIG,
  PBR_SAMPLER_CHANNEL,
  SAMPLER_ADDRESS_MODE,
  SAMPLER_FILTER_MODE,
  type PBRMaterialSnapshot,
  type PbrSamplerChannel,
  type PbrSamplerOverrides,
  type SamplerAddressMode,
  type SamplerFilterMode,
  type TextureSamplerConfig,
} from '../../core/LookDevTypes';

import { asRecordHost } from '../redgpuInternalTypes';

const SAMPLER_ADDRESS_MODE_SET = new Set<string>(Object.values(SAMPLER_ADDRESS_MODE));
const SAMPLER_FILTER_MODE_SET = new Set<string>(Object.values(SAMPLER_FILTER_MODE));
const PBR_SAMPLER_CHANNEL_ENTRIES: [PbrSamplerChannel, string][] = [
  [PBR_SAMPLER_CHANNEL.BASE_COLOR, 'baseColorTextureSampler'],
  [PBR_SAMPLER_CHANNEL.NORMAL, 'normalTextureSampler'],
  [PBR_SAMPLER_CHANNEL.EMISSIVE, 'emissiveTextureSampler'],
  [PBR_SAMPLER_CHANNEL.SPECULAR, 'KHR_specularTextureSampler'],
  [PBR_SAMPLER_CHANNEL.SPECULAR_COLOR, 'KHR_specularColorTextureSampler'],
];

interface RedGPUSamplerLike {
  addressModeU?: string;
  addressModeV?: string;
  magFilter?: string;
  minFilter?: string;
  mipmapFilter?: string;
  maxAnisotropy?: number;
}

function readSamplerConfig(sampler: RedGPUSamplerLike | undefined): TextureSamplerConfig {
  return {
    addressModeU:
      typeof sampler?.addressModeU === 'string' &&
      SAMPLER_ADDRESS_MODE_SET.has(sampler.addressModeU)
        ? (sampler.addressModeU as SamplerAddressMode)
        : DEFAULT_TEXTURE_SAMPLER_CONFIG.addressModeU,
    addressModeV:
      typeof sampler?.addressModeV === 'string' &&
      SAMPLER_ADDRESS_MODE_SET.has(sampler.addressModeV)
        ? (sampler.addressModeV as SamplerAddressMode)
        : DEFAULT_TEXTURE_SAMPLER_CONFIG.addressModeV,
    filter:
      typeof sampler?.magFilter === 'string' && SAMPLER_FILTER_MODE_SET.has(sampler.magFilter)
        ? (sampler.magFilter as SamplerFilterMode)
        : DEFAULT_TEXTURE_SAMPLER_CONFIG.filter,
    mipmapFilter:
      typeof sampler?.mipmapFilter === 'string' &&
      SAMPLER_FILTER_MODE_SET.has(sampler.mipmapFilter)
        ? (sampler.mipmapFilter as SamplerFilterMode)
        : DEFAULT_TEXTURE_SAMPLER_CONFIG.mipmapFilter,
    maxAnisotropy:
      typeof sampler?.maxAnisotropy === 'number' && Number.isFinite(sampler.maxAnisotropy)
        ? Math.max(1, Math.min(16, Math.round(sampler.maxAnisotropy)))
        : DEFAULT_TEXTURE_SAMPLER_CONFIG.maxAnisotropy,
  };
}

function isSameSamplerConfig(a: TextureSamplerConfig, b: TextureSamplerConfig): boolean {
  return (
    a.addressModeU === b.addressModeU &&
    a.addressModeV === b.addressModeV &&
    a.filter === b.filter &&
    a.mipmapFilter === b.mipmapFilter &&
    a.maxAnisotropy === b.maxAnisotropy
  );
}

function writeSamplerConfig(sampler: RedGPUSamplerLike, cfg: TextureSamplerConfig): void {
  const addrU = SAMPLER_ADDRESS_MODE_SET.has(cfg.addressModeU)
    ? cfg.addressModeU
    : SAMPLER_ADDRESS_MODE.CLAMP_TO_EDGE;
  const addrV = SAMPLER_ADDRESS_MODE_SET.has(cfg.addressModeV)
    ? cfg.addressModeV
    : SAMPLER_ADDRESS_MODE.CLAMP_TO_EDGE;
  const filter = SAMPLER_FILTER_MODE_SET.has(cfg.filter)
    ? cfg.filter
    : SAMPLER_FILTER_MODE.LINEAR;
  const mipmap = SAMPLER_FILTER_MODE_SET.has(cfg.mipmapFilter)
    ? cfg.mipmapFilter
    : SAMPLER_FILTER_MODE.LINEAR;
  const isLinearAll =
    filter === SAMPLER_FILTER_MODE.LINEAR && mipmap === SAMPLER_FILTER_MODE.LINEAR;
  const effectiveAniso = isLinearAll
    ? Math.max(1, Math.min(16, Math.round(cfg.maxAnisotropy)))
    : 1;

  // WebGPU requires maxAnisotropy === 1 whenever any filter mode is 'nearest'.
  if (effectiveAniso === 1 && sampler.maxAnisotropy !== 1) {
    sampler.maxAnisotropy = 1;
  }
  if (sampler.addressModeU !== addrU) sampler.addressModeU = addrU;
  if (sampler.addressModeV !== addrV) sampler.addressModeV = addrV;
  if (sampler.magFilter !== filter) sampler.magFilter = filter;
  if (sampler.minFilter !== filter) sampler.minFilter = filter;
  if (sampler.mipmapFilter !== mipmap) sampler.mipmapFilter = mipmap;
  if (effectiveAniso > 1 && sampler.maxAnisotropy !== effectiveAniso) {
    sampler.maxAnisotropy = effectiveAniso;
  }
}

export function readPbrSamplerState(
  material: RedGPU.Material.PBRMaterial
): PbrSamplerOverrides | undefined {
  const rawSamplerMap = asRecordHost<Record<string, RedGPUSamplerLike | undefined>>(material);
  let samplerOverrides: PbrSamplerOverrides | undefined;
  for (let i = 0; i < PBR_SAMPLER_CHANNEL_ENTRIES.length; i += 1) {
    const [channel, key] = PBR_SAMPLER_CHANNEL_ENTRIES[i];
    const chSampler = rawSamplerMap[key];
    if (!chSampler) continue;
    const chCfg = readSamplerConfig(chSampler);
    if (!isSameSamplerConfig(chCfg, DEFAULT_TEXTURE_SAMPLER_CONFIG)) {
      if (!samplerOverrides) samplerOverrides = {};
      samplerOverrides[channel] = chCfg;
    }
  }
  return samplerOverrides;
}

export function applyPbrSamplerProps(
  material: RedGPU.Material.PBRMaterial,
  state: PBRMaterialSnapshot,
  prev: PBRMaterialSnapshot | null
): void {
  if (prev && state.samplerOverrides === prev.samplerOverrides) {
    return;
  }

  const rawMat = asRecordHost<
    Record<string, RedGPUSamplerLike | undefined> & {
      redGPUContext?: RedGPU.Context.RedGPUContext;
    }
  >(material);
  const ctx = rawMat.redGPUContext;

  for (let i = 0; i < PBR_SAMPLER_CHANNEL_ENTRIES.length; i += 1) {
    const [channel, key] = PBR_SAMPLER_CHANNEL_ENTRIES[i];
    const overrideCfg = state.samplerOverrides?.[channel];
    if (overrideCfg) {
      let channelSampler = rawMat[key];
      if (!channelSampler) {
        if (!ctx) continue;
        channelSampler = asRecordHost<RedGPUSamplerLike>(new RedGPU.Resource.Sampler(ctx));
        rawMat[key] = channelSampler;
      }
      writeSamplerConfig(channelSampler, overrideCfg);
    } else if (rawMat[key]) {
      writeSamplerConfig(rawMat[key], DEFAULT_TEXTURE_SAMPLER_CONFIG);
    }
  }
}
