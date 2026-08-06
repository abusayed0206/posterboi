export interface SizePreset {
  id: string;
  label: string;
  group: string;
  width: number;
  height: number;
}

export const sizePresets: SizePreset[] = [
  // Facebook
  { id: 'fb-square', label: 'Square', group: 'Facebook', width: 1080, height: 1080 },
  { id: 'fb-portrait', label: 'Portrait', group: 'Facebook', width: 1080, height: 1350 },
  { id: 'fb-landscape', label: 'Landscape / Link', group: 'Facebook', width: 1200, height: 630 },
  { id: 'fb-story', label: 'Story', group: 'Facebook', width: 1080, height: 1920 },
  { id: 'fb-cover', label: 'Cover', group: 'Facebook', width: 851, height: 315 },

  // Instagram
  { id: 'ig-square', label: 'Square', group: 'Instagram', width: 1080, height: 1080 },
  { id: 'ig-portrait', label: 'Portrait', group: 'Instagram', width: 1080, height: 1350 },
  { id: 'ig-landscape', label: 'Landscape', group: 'Instagram', width: 1080, height: 566 },
  { id: 'ig-story', label: 'Story / Reels', group: 'Instagram', width: 1080, height: 1920 },

  // X
  { id: 'x-square', label: 'Square', group: 'X', width: 1080, height: 1080 },
  { id: 'x-landscape', label: 'Landscape', group: 'X', width: 1600, height: 900 },
  { id: 'x-header', label: 'Header', group: 'X', width: 1500, height: 500 },

  // Bluesky
  { id: 'bsky-square', label: 'Square', group: 'Bluesky', width: 1080, height: 1080 },
  { id: 'bsky-portrait', label: 'Portrait', group: 'Bluesky', width: 1080, height: 1350 },
  { id: 'bsky-landscape', label: 'Landscape', group: 'Bluesky', width: 1200, height: 627 },
  { id: 'bsky-banner', label: 'Banner', group: 'Bluesky', width: 1500, height: 500 },

  // Mastodon
  { id: 'mastodon-landscape', label: 'Landscape', group: 'Mastodon', width: 1920, height: 1080 },
  { id: 'mastodon-square', label: 'Square', group: 'Mastodon', width: 1080, height: 1080 },
  { id: 'mastodon-portrait', label: 'Portrait', group: 'Mastodon', width: 1080, height: 1350 },
  { id: 'mastodon-header', label: 'Header', group: 'Mastodon', width: 1500, height: 500 },

  // LinkedIn
  { id: 'li-square', label: 'Square', group: 'LinkedIn', width: 1200, height: 1200 },
  { id: 'li-landscape', label: 'Landscape', group: 'LinkedIn', width: 1200, height: 627 },
  { id: 'li-banner', label: 'Profile Banner', group: 'LinkedIn', width: 1584, height: 396 },

  // Pinterest
  { id: 'pinterest-pin', label: 'Pin', group: 'Pinterest', width: 1000, height: 1500 },

  // YouTube
  { id: 'yt-thumbnail', label: 'Thumbnail', group: 'YouTube', width: 1280, height: 720 },
  { id: 'yt-banner', label: 'Banner', group: 'YouTube', width: 2560, height: 1440 },

  // Discord
  { id: 'discord-banner', label: 'Server Banner', group: 'Discord', width: 960, height: 540 },
  { id: 'discord-avatar', label: 'Avatar', group: 'Discord', width: 512, height: 512 },
];

export const CUSTOM_ID = '__custom__';

export const DEFAULT_WIDTH = 1920;
export const DEFAULT_HEIGHT = 1080;
export const DEFAULT_POSTERS = 24;

export function getPresetGroups(): { group: string; presets: SizePreset[] }[] {
  const map = new Map<string, SizePreset[]>();
  for (const p of sizePresets) {
    if (!map.has(p.group)) map.set(p.group, []);
    map.get(p.group)!.push(p);
  }
  return Array.from(map.entries()).map(([group, presets]) => ({ group, presets }));
}

export function findPreset(id: string): SizePreset | undefined {
  return sizePresets.find((p) => p.id === id);
}
