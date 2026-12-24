import { CharacterPresetId } from '../types/studio';

export interface CharacterPresetMeta {
  id: CharacterPresetId;
  label: string;
  shortDesc: string;
  skinHex: string;
  hairHex: string;
  primaryRobeHex: string;
  secondaryHex: string;
  accentHex: string;
  bootsHex: string;
  headwear: 'turban' | 'songkok' | 'hood' | 'none';
  hasStaff: boolean;
  anatomyPrompt: string;
}

export const CHARACTER_PRESETS: CharacterPresetMeta[] = [
  {
    id: 'pemuda-kahfi',
    label: 'Pemuda Ashabul Kahfi',
    shortDesc: 'Proporsi pemuda sejarah berjubah linen pasir, sorban sederhana, dan sabuk kulit.',
    skinHex: '#c99770',
    hairHex: '#2b1e16',
    primaryRobeHex: '#5c5342',
    secondaryHex: '#d9cbb3',
    accentHex: '#c58f3d',
    bootsHex: '#3d2a1d',
    headwear: 'turban',
    hasStaff: false,
    anatomyPrompt:
      'Consistent realistic human protagonist: young Middle Eastern man in his early 20s, natural lifelike facial anatomy, expressive dark eyes, slight stubble, textured linen desert tunic and draped wool mantle in sand-olive earth tones, leather waist sash, historically accurate ancient sandals, natural human posture and breathing',
  },
  {
    id: 'pahlawan-nusantara',
    label: 'Tokoh Sejarah Nusantara',
    shortDesc: 'Figur ksatria & bangsawan Nusantara klasik berbusana hijau zamrud dan aksen emas.',
    skinHex: '#b8835a',
    hairHex: '#1c1816',
    primaryRobeHex: '#1f4d3f',
    secondaryHex: '#f1e3c6',
    accentHex: '#d4a02e',
    bootsHex: '#2c1e16',
    headwear: 'songkok',
    hasStaff: false,
    anatomyPrompt:
      'Consistent realistic human protagonist: Southeast Asian Indonesian historical figure in his late 20s, accurate human facial proportions, warm tan skin, calm determined expression, traditional heritage tunic in deep emerald and woven gold-brown batik sash, dark heritage headdress, natural dignified posture',
  },
  {
    id: 'pengembara-gurun',
    label: 'Pengembara & Cendekiawan',
    shortDesc: 'Sosok pengelana bijak berjubah nila gelap dengan tongkat kayu penopang.',
    skinHex: '#bf8d67',
    hairHex: '#3a322d',
    primaryRobeHex: '#243554',
    secondaryHex: '#e5dccb',
    accentHex: '#b88644',
    bootsHex: '#35261b',
    headwear: 'hood',
    hasStaff: true,
    anatomyPrompt:
      'Consistent realistic human protagonist: mature wise traveler and scholar in his 40s, weathered authentic facial features, thoughtful eyes, layered deep indigo wool travel cloak over cream tunic, holding a carved wooden walking staff, lifelike hands and draped cloth folds',
  },
  {
    id: 'narator-modern',
    label: 'Narator Sinematik Modern',
    shortDesc: 'Karakter presenter modern berjas santai rapi untuk edukasi & dokumenter masa kini.',
    skinHex: '#cf9e78',
    hairHex: '#221c18',
    primaryRobeHex: '#2c3647',
    secondaryHex: '#e5e7eb',
    accentHex: '#6366f1',
    bootsHex: '#18181b',
    headwear: 'none',
    hasStaff: false,
    anatomyPrompt:
      'Consistent realistic human protagonist: articulate modern documentary host in his early 30s, natural balanced human anatomy, warm approachable facial expression, tailored slate charcoal jacket over clean light shirt, realistic skin pores and soft studio rim light',
  },
];

export function getCharacterPresetMeta(id?: CharacterPresetId): CharacterPresetMeta {
  return CHARACTER_PRESETS.find((c) => c.id === id) || CHARACTER_PRESETS[0];
}
