export type DeviceDownloadTab = 'zip' | 'images';

export type ImagePresetId = 'all' | 'clean' | 'boot-init' | 'clear';

export interface DeviceZipArtifact {
  readonly filename: string;
  readonly sizeLabel: string;
  readonly sizeBytes: number;
  readonly sha256: string;
  readonly sideloadCmd: string;
  readonly downloadUrl: string;
}

export interface DevicePartitionImage {
  readonly id: string;
  readonly filename: string;
  readonly partition: string;
  readonly role: string;
  readonly sizeLabel: string;
  readonly sizeBytes: number;
  readonly fastbootCmd: string;
  readonly downloadUrl: string;
  readonly cleanFlashDefault: boolean;
}

export interface DeviceDownloadState {
  readonly open: boolean;
  readonly deviceIndex: number;
  readonly activeTab: DeviceDownloadTab;
  readonly selectedImageIds: readonly string[];
}

export interface SelectedImagesSummary {
  readonly count: number;
  readonly totalBytes: number;
  readonly totalLabel: string;
  readonly filenames: readonly string[];
  readonly fastbootScript: string;
  readonly primaryUrl: string | null;
}

export const IMAGE_PRESET_SPECS: readonly { readonly id: ImagePresetId; readonly label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'clean', label: 'Clean Flash' },
  { id: 'boot-init', label: 'Boot + Init' },
  { id: 'clear', label: 'Clear' },
] as const;

export function createDeviceDownloadState(): DeviceDownloadState {
  return {
    open: false,
    deviceIndex: 0,
    activeTab: 'zip',
    selectedImageIds: [],
  };
}

export function openDeviceDownload(
  state: DeviceDownloadState,
  deviceIndex: number,
  images: readonly DevicePartitionImage[],
): DeviceDownloadState {
  const defaultSelected =
    state.selectedImageIds.length > 0 && state.deviceIndex === deviceIndex
      ? state.selectedImageIds
      : images.filter((img) => img.cleanFlashDefault).map((img) => img.id);
  return {
    open: true,
    deviceIndex,
    activeTab: 'zip',
    selectedImageIds: defaultSelected,
  };
}

export function closeDeviceDownload(state: DeviceDownloadState): DeviceDownloadState {
  return {
    ...state,
    open: false,
  };
}

export function setDeviceDownloadTab(
  state: DeviceDownloadState,
  activeTab: DeviceDownloadTab,
): DeviceDownloadState {
  return {
    ...state,
    activeTab,
  };
}

export function togglePartitionImage(
  state: DeviceDownloadState,
  imageId: string,
): DeviceDownloadState {
  const exists = state.selectedImageIds.includes(imageId);
  const nextIds = exists
    ? state.selectedImageIds.filter((id) => id !== imageId)
    : [...state.selectedImageIds, imageId];
  return {
    ...state,
    selectedImageIds: nextIds,
  };
}

export function applyImagePreset(
  state: DeviceDownloadState,
  preset: ImagePresetId,
  images: readonly DevicePartitionImage[],
): DeviceDownloadState {
  let nextIds: string[];
  switch (preset) {
    case 'all':
      nextIds = images.map((img) => img.id);
      break;
    case 'clean':
      nextIds = images.filter((img) => img.cleanFlashDefault).map((img) => img.id);
      break;
    case 'boot-init':
      nextIds = images
        .filter((img) => img.id === 'boot' || img.id === 'init_boot')
        .map((img) => img.id);
      break;
    case 'clear':
      nextIds = [];
      break;
  }
  return {
    ...state,
    selectedImageIds: nextIds,
  };
}

export function formatBytesLabel(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;
  const kb = 1024;
  if (bytes >= gb) return `${(bytes / gb).toFixed(2)} GB`;
  if (bytes >= mb) return `${(bytes / mb).toFixed(1)} MB`;
  if (bytes >= kb) return `${Math.round(bytes / kb)} KB`;
  return `${bytes} B`;
}

export function computeSelectedImagesSummary(
  selectedIds: readonly string[],
  images: readonly DevicePartitionImage[],
): SelectedImagesSummary {
  const selectedSet = new Set(selectedIds);
  const chosen = images.filter((img) => selectedSet.has(img.id));
  const totalBytes = chosen.reduce((acc, img) => acc + img.sizeBytes, 0);
  const filenames = chosen.map((img) => img.filename);
  const fastbootScript = chosen.map((img) => img.fastbootCmd).join(' && ');
  return {
    count: chosen.length,
    totalBytes,
    totalLabel: formatBytesLabel(totalBytes),
    filenames,
    fastbootScript,
    primaryUrl: chosen[0]?.downloadUrl ?? null,
  };
}
