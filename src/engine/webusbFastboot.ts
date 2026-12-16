import {
  detectImageHeaderFormat,
  encodeSparseChunksSimd128,
  patchVbmetaFlags,
} from './androidSparse';

/** Minimal self-contained W3C WebUSB typings for zero-dependency TypeScript builds. */
interface WebUsbEndpoint {
  readonly endpointNumber: number;
  readonly direction: 'in' | 'out';
  readonly type: 'bulk' | 'interrupt' | 'isochronous';
  readonly packetSize: number;
}

interface WebUsbAlternateInterface {
  readonly alternateSetting: number;
  readonly interfaceClass: number;
  readonly interfaceSubclass: number;
  readonly interfaceProtocol: number;
  readonly endpoints: readonly WebUsbEndpoint[];
}

interface WebUsbInterface {
  readonly interfaceNumber: number;
  readonly alternates: readonly WebUsbAlternateInterface[];
}

interface WebUsbConfiguration {
  readonly configurationValue: number;
  readonly interfaces: readonly WebUsbInterface[];
}

interface WebUsbTransferInResult {
  readonly data?: DataView;
  readonly status: 'ok' | 'stall' | 'babble';
}

interface WebUsbTransferOutResult {
  readonly bytesWritten: number;
  readonly status: 'ok' | 'stall' | 'babble';
}

export interface WebUsbDeviceLike {
  readonly productName?: string;
  readonly manufacturerName?: string;
  readonly serialNumber?: string;
  readonly vendorId: number;
  readonly productId: number;
  readonly opened: boolean;
  readonly configuration: WebUsbConfiguration | null;
  readonly configurations: readonly WebUsbConfiguration[];
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  releaseInterface(interfaceNumber: number): Promise<void>;
  transferIn(endpointNumber: number, length: number): Promise<WebUsbTransferInResult>;
  transferOut(endpointNumber: number, data: BufferSource): Promise<WebUsbTransferOutResult>;
}

interface WebUsbNavigatorLike {
  readonly usb?: {
    requestDevice(options: {
      readonly filters: readonly {
        readonly classCode?: number;
        readonly subclassCode?: number;
        readonly protocolCode?: number;
        readonly vendorId?: number;
      }[];
    }): Promise<WebUsbDeviceLike>;
  };
}

export const FASTBOOT_USB_CLASS = 0xff;
export const FASTBOOT_USB_SUBCLASS = 0x42;
export const FASTBOOT_USB_PROTOCOL = 0x03;
export const FASTBOOT_DEFAULT_MAX_DOWNLOAD = 256 * 1024 * 1024; // 256 MiB
export const FASTBOOT_TRANSFER_CHUNK_BYTES = 1024 * 1024; // 1 MiB USB bulk burst

export type FastbootResponseKind = 'OKAY' | 'FAIL' | 'DATA' | 'INFO' | 'TEXT';

export interface FastbootPacket {
  readonly kind: FastbootResponseKind;
  readonly payload: string;
}

export interface FastbootDeviceInfo {
  readonly product: string;
  readonly serialno: string;
  readonly unlocked: boolean;
  readonly unlockedRaw: string;
  readonly currentSlot: string;
  readonly slotCount: number;
  readonly maxDownloadSize: number;
  readonly isUserspace: boolean;
  readonly bootloaderVersion: string;
  readonly secure: string;
  readonly simulated: boolean;
  readonly usbProductName: string;
}

export interface FastbootLogEntry {
  readonly timestamp: string;
  readonly level: 'tx' | 'rx' | 'info' | 'simd' | 'ok' | 'warn' | 'err';
  readonly message: string;
}

export interface FastbootProgressEvent {
  readonly partition: string;
  readonly phase: 'simd-sparse' | 'transfer' | 'flashing' | 'done';
  readonly bytesSent: number;
  readonly bytesTotal: number;
  readonly percent: number;
  readonly throughputMBs: number;
  readonly chunkIndex: number;
  readonly chunkTotal: number;
}

export interface FastbootFlashOptions {
  readonly autoSparseSimd128?: boolean;
  readonly disableVerity?: boolean;
  readonly disableVerification?: boolean;
  readonly expectedCodename?: string;
  readonly onProgress?: (ev: FastbootProgressEvent) => void;
}

export interface FastbootTransport {
  readonly label: string;
  readonly simulated: boolean;
  write(data: Uint8Array): Promise<void>;
  read(maxLength: number): Promise<Uint8Array>;
  close(): Promise<void>;
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

export type WebUsbEnvStatus =
  | 'ready'
  | 'iframe-blocked'
  | 'insecure-context'
  | 'unsupported-browser';

export interface WebUsbEnvSnapshot {
  readonly hasNavigatorUsb: boolean;
  readonly isSecureContext: boolean;
  readonly isEmbeddedIframe: boolean;
  readonly permissionsPolicyAllowsUsb: boolean | null;
  readonly userAgent: string;
}

export interface WebUsbDiagnostics {
  readonly status: WebUsbEnvStatus;
  readonly headline: string;
  readonly detail: string;
  readonly canAttemptUsb: boolean;
  readonly needsStandaloneTab: boolean;
}

export function isWebUsbSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return typeof (navigator as unknown as WebUsbNavigatorLike).usb?.requestDevice === 'function';
}

export function captureWebUsbEnvSnapshot(): WebUsbEnvSnapshot {
  const hasNavigatorUsb = isWebUsbSupported();
  const isSecureContext =
    typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false;

  let isEmbeddedIframe = false;
  if (typeof window !== 'undefined') {
    try {
      isEmbeddedIframe = window.self !== window.top;
    } catch {
      isEmbeddedIframe = true;
    }
  }

  let permissionsPolicyAllowsUsb: boolean | null = null;
  if (typeof document !== 'undefined') {
    const doc = document as unknown as {
      permissionsPolicy?: { allowsFeature?: (name: string) => boolean };
      featurePolicy?: { allowsFeature?: (name: string) => boolean };
    };
    try {
      if (typeof doc.permissionsPolicy?.allowsFeature === 'function') {
        permissionsPolicyAllowsUsb = doc.permissionsPolicy.allowsFeature('usb');
      } else if (typeof doc.featurePolicy?.allowsFeature === 'function') {
        permissionsPolicyAllowsUsb = doc.featurePolicy.allowsFeature('usb');
      }
    } catch {
      permissionsPolicyAllowsUsb = null;
    }
  }

  const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  return {
    hasNavigatorUsb,
    isSecureContext,
    isEmbeddedIframe,
    permissionsPolicyAllowsUsb,
    userAgent,
  };
}

export function diagnoseWebUsbEnvironment(
  snapshot: WebUsbEnvSnapshot = captureWebUsbEnvSnapshot(),
): WebUsbDiagnostics {
  if (!snapshot.isSecureContext) {
    return {
      status: 'insecure-context',
      headline: 'HTTPS or localhost required for WebUSB',
      detail:
        'Browsers disable navigator.usb on insecure HTTP origins. Open this flasher over HTTPS or http://localhost, or use the Dry-Run Simulator / CLI export below.',
      canAttemptUsb: false,
      needsStandaloneTab: false,
    };
  }

  const ua = snapshot.userAgent;
  const isFirefox = /Firefox\//i.test(ua);
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isSafari = /Safari\//i.test(ua) && !/Chrome|Chromium|Edg|OPR|Brave/i.test(ua);
  const isChromium = /Chrome|Chromium|Edg|OPR|Brave/i.test(ua) && !isIos;

  if (snapshot.isEmbeddedIframe && (snapshot.permissionsPolicyAllowsUsb === false || !snapshot.hasNavigatorUsb)) {
    return {
      status: 'iframe-blocked',
      headline: 'WebUSB blocked inside embedded preview frame',
      detail: isChromium
        ? 'Your browser supports WebUSB, but embedded iframes block USB hardware access via Permissions-Policy. Open the flasher in a standalone browser tab to connect your phone directly.'
        : 'Embedded preview frames block USB hardware access via Permissions-Policy. Open this page in a standalone Chrome, Edge, or Brave tab to connect your phone.',
      canAttemptUsb: false,
      needsStandaloneTab: true,
    };
  }

  if (snapshot.hasNavigatorUsb) {
    return {
      status: 'ready',
      headline: 'WebUSB hardware interface ready',
      detail:
        'Put your device in Fastboot mode (Volume Down + Power), connect via USB-C, and click Connect Fastboot Device.',
      canAttemptUsb: true,
      needsStandaloneTab: snapshot.isEmbeddedIframe,
    };
  }

  if (isIos) {
    return {
      status: 'unsupported-browser',
      headline: 'WebUSB unavailable on iOS/iPadOS',
      detail:
        'Apple WebKit does not expose WebUSB on iOS/iPadOS browsers. Use Chrome, Edge, or Brave on Windows, macOS, Linux, or Android OTG — or test safely with Dry-Run Simulator below.',
      canAttemptUsb: false,
      needsStandaloneTab: false,
    };
  }

  if (isFirefox || isSafari) {
    const name = isFirefox ? 'Firefox' : 'Safari';
    return {
      status: 'unsupported-browser',
      headline: `WebUSB is not implemented in ${name}`,
      detail: `${name} intentionally omits the W3C WebUSB API. Open this URL in Chrome, Edge, or Brave for direct USB flashing, or copy the generated fastboot CLI script below.`,
      canAttemptUsb: false,
      needsStandaloneTab: false,
    };
  }

  return {
    status: 'unsupported-browser',
    headline: 'WebUSB is disabled in this browser context',
    detail:
      'navigator.usb is unavailable here (often due to privacy shields, enterprise policy, or non-Chromium engine). Open in a standalone Chrome, Edge, or Brave tab, or use Dry-Run Simulator / CLI export.',
    canAttemptUsb: false,
    needsStandaloneTab: snapshot.isEmbeddedIframe,
  };
}

export function classifyWebUsbError(
  err: unknown,
  isEmbeddedIframe: boolean,
): { readonly message: string; readonly needsStandaloneTab: boolean } {
  const raw = err instanceof Error ? err.message : String(err ?? 'WebUSB connection failed.');
  const lower = raw.toLowerCase();

  if (lower.includes('permissions policy') || lower.includes('disallowed by') || lower.includes('feature policy')) {
    return {
      message:
        'Browser Permissions-Policy blocked USB access inside this embedded iframe. Click "Open Standalone Tab (Enable WebUSB)" to flash directly from a top-level Chrome/Edge/Brave tab.',
      needsStandaloneTab: true,
    };
  }
  if (lower.includes('no device selected') || lower.includes('notfounderror')) {
    return {
      message:
        'No Fastboot device selected. Ensure the phone is in Fastboot mode, using a data-capable USB-C cable, and (on Windows) using the WinUSB / Google Fastboot driver.',
      needsStandaloneTab: false,
    };
  }
  if (lower.includes('unable to claim interface') || lower.includes('access denied') || lower.includes('securityerror')) {
    return {
      message: isEmbeddedIframe
        ? 'USB interface access was denied. Close any other adb/fastboot terminal, or open this flasher in a standalone browser tab.'
        : 'Unable to claim the Fastboot USB interface. Close any running adb/fastboot terminal or Android Studio process holding the device, and check udev/WinUSB driver permissions.',
      needsStandaloneTab: isEmbeddedIframe,
    };
  }
  return { message: raw, needsStandaloneTab: false };
}

export function buildCliFastbootScript(
  items: readonly { readonly partition: string; readonly filename: string }[],
  options?: { readonly patchVbmeta?: boolean; readonly wipeUserdata?: boolean },
): string {
  const lines: string[] = [
    '# Yasvara AOSP Fastboot CLI sequence (generated by WebUSB Flasher)',
    'fastboot getvar product',
  ];
  for (const item of items) {
    const isVbmeta =
      item.partition === 'vbmeta' ||
      item.partition === 'vbmeta_system' ||
      item.partition === 'vbmeta_vendor';
    const flags = isVbmeta && options?.patchVbmeta ? '--disable-verity --disable-verification ' : '';
    lines.push(`fastboot ${flags}flash ${item.partition} ${item.filename}`);
  }
  if (options?.wipeUserdata && items.length > 0) {
    lines.push('fastboot -w');
  }
  lines.push('fastboot reboot recovery');
  return lines.join('\n');
}

export function buildPosixFastbootShScript(
  items: readonly { readonly partition: string; readonly filename: string }[],
  options?: { readonly patchVbmeta?: boolean; readonly wipeUserdata?: boolean; readonly expectedCodename?: string },
): string {
  const lines: string[] = [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '# Yasvara AOSP Fastboot flash script (Linux / macOS)',
  ];
  if (options?.expectedCodename) {
    lines.push(
      `PRODUCT="$(fastboot getvar product 2>&1 | awk -F': ' '/product:/{print $2}' | tr -d '\\r\\n')"`,
      `if [ "$PRODUCT" != "${options.expectedCodename}" ]; then`,
      `  echo "ERROR: Connected device is '$PRODUCT', expected '${options.expectedCodename}'."`,
      '  exit 1',
      'fi',
    );
  }
  for (const item of items) {
    const isVbmeta =
      item.partition === 'vbmeta' ||
      item.partition === 'vbmeta_system' ||
      item.partition === 'vbmeta_vendor';
    const flags = isVbmeta && options?.patchVbmeta ? '--disable-verity --disable-verification ' : '';
    lines.push(`fastboot ${flags}flash "${item.partition}" "${item.filename}"`);
  }
  if (options?.wipeUserdata && items.length > 0) {
    lines.push('fastboot -w');
  }
  lines.push('fastboot reboot recovery', '');
  return lines.join('\n');
}

export function buildWindowsFastbootBatScript(
  items: readonly { readonly partition: string; readonly filename: string }[],
  options?: { readonly patchVbmeta?: boolean; readonly wipeUserdata?: boolean },
): string {
  const lines: string[] = [
    '@echo off',
    'REM Yasvara AOSP Fastboot flash script (Windows)',
    'fastboot getvar product || goto :fail',
  ];
  for (const item of items) {
    const isVbmeta =
      item.partition === 'vbmeta' ||
      item.partition === 'vbmeta_system' ||
      item.partition === 'vbmeta_vendor';
    const flags = isVbmeta && options?.patchVbmeta ? '--disable-verity --disable-verification ' : '';
    lines.push(`fastboot ${flags}flash ${item.partition} "${item.filename}" || goto :fail`);
  }
  if (options?.wipeUserdata && items.length > 0) {
    lines.push('fastboot -w || goto :fail');
  }
  lines.push(
    'fastboot reboot recovery',
    'echo Done.',
    'pause',
    'exit /b 0',
    ':fail',
    'echo Fastboot command failed. Check USB cable, WinUSB driver, and unlocked bootloader.',
    'pause',
    'exit /b 1',
    '',
  );
  return lines.join('\r\n');
}

export function parseFastbootPacket(bytes: Uint8Array): FastbootPacket {
  const raw = textDecoder.decode(bytes);
  const prefix = raw.slice(0, 4);
  const payload = raw.slice(4);
  if (
    prefix === 'OKAY' ||
    prefix === 'FAIL' ||
    prefix === 'DATA' ||
    prefix === 'INFO' ||
    prefix === 'TEXT'
  ) {
    return { kind: prefix, payload };
  }
  return { kind: 'FAIL', payload: `Unexpected fastboot response: ${raw.slice(0, 48)}` };
}

export function parseFastbootHexSize(raw: string, fallback = FASTBOOT_DEFAULT_MAX_DOWNLOAD): number {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return fallback;
  const parsed = cleaned.startsWith('0x') ? Number.parseInt(cleaned.slice(2), 16) : Number.parseInt(cleaned, 10);
  if (!Number.isFinite(parsed) || parsed < 1024 * 1024) return fallback;
  return parsed;
}

export function formatTimeHms(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * Real W3C WebUSB Bulk Transport bound to Android Fastboot Interface (0xFF / 0x42 / 0x03).
 */
export class WebUsbFastbootTransport implements FastbootTransport {
  readonly label: string;
  readonly simulated = false;

  private constructor(
    private readonly device: WebUsbDeviceLike,
    private readonly interfaceNumber: number,
    private readonly epIn: number,
    private readonly epOut: number,
  ) {
    this.label = device.productName || `USB ${device.vendorId.toString(16)}:${device.productId.toString(16)}`;
  }

  static async requestAndConnect(): Promise<WebUsbFastbootTransport> {
    const nav = navigator as unknown as WebUsbNavigatorLike;
    if (!nav.usb?.requestDevice) {
      throw new Error('WebUSB is not available in this browser. Use Chromium, Chrome, Edge, or Brave over HTTPS/localhost.');
    }

    const device = await nav.usb.requestDevice({
      filters: [
        {
          classCode: FASTBOOT_USB_CLASS,
          subclassCode: FASTBOOT_USB_SUBCLASS,
          protocolCode: FASTBOOT_USB_PROTOCOL,
        },
      ],
    });

    await device.open();
    if (!device.configuration) {
      await device.selectConfiguration(1);
    }

    const config = device.configuration ?? device.configurations[0];
    if (!config) {
      await device.close();
      throw new Error('USB device exposed no active configuration.');
    }

    let matchedIface: number | null = null;
    let epIn: number | null = null;
    let epOut: number | null = null;

    for (const iface of config.interfaces) {
      for (const alt of iface.alternates) {
        if (
          alt.interfaceClass === FASTBOOT_USB_CLASS &&
          alt.interfaceSubclass === FASTBOOT_USB_SUBCLASS &&
          alt.interfaceProtocol === FASTBOOT_USB_PROTOCOL
        ) {
          const inEp = alt.endpoints.find((e) => e.direction === 'in' && e.type === 'bulk');
          const outEp = alt.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk');
          if (inEp && outEp) {
            matchedIface = iface.interfaceNumber;
            epIn = inEp.endpointNumber;
            epOut = outEp.endpointNumber;
            break;
          }
        }
      }
      if (matchedIface !== null) break;
    }

    if (matchedIface === null || epIn === null || epOut === null) {
      await device.close();
      throw new Error('Connected USB device does not expose an Android Fastboot bulk interface (ff/42/03).');
    }

    await device.claimInterface(matchedIface);
    return new WebUsbFastbootTransport(device, matchedIface, epIn, epOut);
  }

  async write(data: Uint8Array): Promise<void> {
    // Ensure a standalone ArrayBuffer slice for WebUSB BufferSource compatibility
    const copy = data.byteOffset === 0 && data.byteLength === data.buffer.byteLength
      ? (data as Uint8Array<ArrayBuffer>)
      : new Uint8Array(data);
    const res = await this.device.transferOut(this.epOut, copy);
    if (res.status !== 'ok') {
      throw new Error(`USB bulk OUT transfer failed (${res.status}).`);
    }
  }

  async read(maxLength: number): Promise<Uint8Array> {
    const res = await this.device.transferIn(this.epIn, maxLength);
    if (res.status !== 'ok' || !res.data) {
      throw new Error(`USB bulk IN transfer failed (${res.status}).`);
    }
    return new Uint8Array(res.data.buffer, res.data.byteOffset, res.data.byteLength);
  }

  async close(): Promise<void> {
    try {
      await this.device.releaseInterface(this.interfaceNumber);
    } catch {
      // Ignore if device already disconnected/rebooted
    }
    try {
      if (this.device.opened) {
        await this.device.close();
      }
    } catch {
      // Ignore close errors after reboot
    }
  }
}

/**
 * Hardware-accurate POCO F7 (onyx) Fastboot Protocol Simulator for safe dry-run testing
 * and verification without requiring a physical USB-C phone attached.
 */
export class SimulatedFastbootTransport implements FastbootTransport {
  readonly label = 'POCO F7 (onyx · Dry-Run Simulator)';
  readonly simulated = true;

  private currentSlot: 'a' | 'b' = 'a';
  private unlocked: boolean;
  private product: string;
  private isUserspace = false;
  private pendingDownloadBytes = 0;
  private receivedDownloadBytes = 0;
  private responseQueue: Uint8Array[] = [];

  constructor(opts?: { readonly unlocked?: boolean; readonly product?: string }) {
    this.unlocked = opts?.unlocked ?? true;
    this.product = opts?.product ?? 'onyx';
  }

  private enqueue(msg: string): void {
    this.responseQueue.push(textEncoder.encode(msg));
  }

  async write(data: Uint8Array): Promise<void> {
    if (this.pendingDownloadBytes > 0) {
      this.receivedDownloadBytes += data.byteLength;
      if (this.receivedDownloadBytes >= this.pendingDownloadBytes) {
        this.pendingDownloadBytes = 0;
        this.receivedDownloadBytes = 0;
        this.enqueue('OKAY');
      }
      return;
    }

    const cmd = textDecoder.decode(data).trim();
    if (cmd.startsWith('getvar:')) {
      const key = cmd.slice(7);
      const vars: Record<string, string> = {
        product: this.product,
        serialno: 'ONYX-YV17-SIM01',
        unlocked: this.unlocked ? 'yes' : 'no',
        'current-slot': this.currentSlot,
        'slot-count': '2',
        'max-download-size': '0x10000000', // 256 MiB
        'is-userspace': this.isUserspace ? 'yes' : 'no',
        'version-bootloader': 'SM8735-YASVARA-20261213',
        secure: 'yes',
      };
      if (key in vars) {
        this.enqueue(`OKAY${vars[key]}`);
      } else {
        this.enqueue(`FAILVariable not found: ${key}`);
      }
      return;
    }

    if (cmd.startsWith('download:')) {
      const len = Number.parseInt(cmd.slice(9), 16);
      if (!Number.isFinite(len) || len <= 0) {
        this.enqueue('FAILInvalid download size');
        return;
      }
      this.pendingDownloadBytes = len;
      this.receivedDownloadBytes = 0;
      this.enqueue(`DATA${len.toString(16).padStart(8, '0')}`);
      return;
    }

    if (cmd.startsWith('flash:')) {
      const part = cmd.slice(6);
      if (!this.unlocked) {
        this.enqueue('FAILFlashing is not allowed in Lock State');
        return;
      }
      this.enqueue(`INFOWriting '${part}_${this.currentSlot}' (simulated)`);
      this.enqueue('OKAY');
      return;
    }

    if (cmd.startsWith('erase:')) {
      const part = cmd.slice(6);
      if (!this.unlocked) {
        this.enqueue('FAILErase is not allowed in Lock State');
        return;
      }
      this.enqueue(`INFOErasing '${part}' (simulated)`);
      this.enqueue('OKAY');
      return;
    }

    if (cmd.startsWith('set_active:')) {
      const slot = cmd.slice(11);
      if (slot === 'a' || slot === 'b') {
        this.currentSlot = slot;
        this.enqueue(`INFOSetting current slot to '${slot}'`);
        this.enqueue('OKAY');
      } else {
        this.enqueue('FAILInvalid slot');
      }
      return;
    }

    if (cmd === 'boot') {
      this.enqueue('INFOBooting temporary image into RAM');
      this.enqueue('OKAY');
      return;
    }

    if (cmd === 'reboot-fastboot') {
      this.isUserspace = true;
      this.enqueue('INFORebooting into fastbootd userspace');
      this.enqueue('OKAY');
      return;
    }

    if (cmd === 'reboot' || cmd === 'reboot-bootloader' || cmd === 'reboot-recovery') {
      if (cmd === 'reboot-bootloader') this.isUserspace = false;
      this.enqueue(`INFOExecuting ${cmd}`);
      this.enqueue('OKAY');
      return;
    }

    this.enqueue(`FAILUnknown command: ${cmd}`);
  }

  async read(_maxLength: number): Promise<Uint8Array> {
    const next = this.responseQueue.shift();
    if (!next) {
      return textEncoder.encode('OKAY');
    }
    return next;
  }

  async close(): Promise<void> {
    this.responseQueue = [];
  }
}

export class FastbootSession {
  private deviceInfo: FastbootDeviceInfo | null = null;
  private closed = false;

  constructor(
    private readonly transport: FastbootTransport,
    private readonly onLog?: (entry: FastbootLogEntry) => void,
  ) {}

  private log(level: FastbootLogEntry['level'], message: string): void {
    this.onLog?.({ timestamp: formatTimeHms(), level, message });
  }

  get info(): FastbootDeviceInfo | null {
    return this.deviceInfo;
  }

  get isSimulated(): boolean {
    return this.transport.simulated;
  }

  async sendCommand(cmd: string): Promise<FastbootPacket> {
    if (this.closed) throw new Error('Fastboot session is closed.');
    this.log('tx', `> ${cmd}`);
    await this.transport.write(textEncoder.encode(cmd));

    for (let guard = 0; guard < 256; guard++) {
      const raw = await this.transport.read(256);
      const pkt = parseFastbootPacket(raw);
      if (pkt.kind === 'INFO' || pkt.kind === 'TEXT') {
        this.log('info', pkt.payload);
        continue;
      }
      if (pkt.kind === 'FAIL') {
        this.log('err', `FAIL ${pkt.payload}`);
        throw new Error(`Fastboot command "${cmd}" failed: ${pkt.payload}`);
      }
      this.log('rx', `< ${pkt.kind}${pkt.payload ? ` ${pkt.payload}` : ''}`);
      return pkt;
    }
    throw new Error(`Fastboot command "${cmd}" exceeded maximum INFO responses.`);
  }

  async getVar(name: string, fallback = ''): Promise<string> {
    try {
      const res = await this.sendCommand(`getvar:${name}`);
      return res.payload.trim() || fallback;
    } catch {
      return fallback;
    }
  }

  async probeDeviceInfo(): Promise<FastbootDeviceInfo> {
    const product = await this.getVar('product', 'unknown');
    const serialno = await this.getVar('serialno', 'unknown');
    const unlockedRaw = (await this.getVar('unlocked', 'no')).toLowerCase();
    const currentSlot = await this.getVar('current-slot', 'a');
    const slotCountRaw = await this.getVar('slot-count', '2');
    const maxDlRaw = await this.getVar('max-download-size', '');
    const isUserspaceRaw = (await this.getVar('is-userspace', 'no')).toLowerCase();
    const bootloaderVersion = await this.getVar('version-bootloader', '—');
    const secure = await this.getVar('secure', 'yes');

    const info: FastbootDeviceInfo = {
      product,
      serialno,
      unlocked: unlockedRaw === 'yes' || unlockedRaw === 'true' || unlockedRaw === '1',
      unlockedRaw,
      currentSlot,
      slotCount: Math.max(1, Number.parseInt(slotCountRaw, 10) || 2),
      maxDownloadSize: parseFastbootHexSize(maxDlRaw, FASTBOOT_DEFAULT_MAX_DOWNLOAD),
      isUserspace: isUserspaceRaw === 'yes' || isUserspaceRaw === 'true',
      bootloaderVersion,
      secure,
      simulated: this.transport.simulated,
      usbProductName: this.transport.label,
    };

    this.deviceInfo = info;
    this.log(
      'ok',
      `Device ready: ${info.product} (${info.serialno}) · slot ${info.currentSlot} · unlocked=${info.unlocked ? 'yes' : 'no'} · max-download=${Math.round(info.maxDownloadSize / (1024 * 1024))} MiB`,
    );
    return info;
  }

  private assertFlashSafety(expectedCodename?: string): FastbootDeviceInfo {
    const info = this.deviceInfo;
    if (!info) {
      throw new Error('Probe device info before flashing.');
    }
    if (!info.unlocked) {
      throw new Error('Bootloader is LOCKED. Unlock the bootloader first before flashing partitions.');
    }
    if (
      expectedCodename &&
      expectedCodename.trim() &&
      info.product.toLowerCase() !== expectedCodename.trim().toLowerCase()
    ) {
      throw new Error(
        `Codename mismatch: connected device reports "${info.product}", expected "${expectedCodename}". Disable the codename guard only if flashing another Yasvara device intentionally.`,
      );
    }
    return info;
  }

  private async transferDownloadPayload(
    partition: string,
    payload: Uint8Array,
    chunkIndex: number,
    chunkTotal: number,
    onProgress?: (ev: FastbootProgressEvent) => void,
  ): Promise<void> {
    const hexLen = payload.byteLength.toString(16).padStart(8, '0');
    const pkt = await this.sendCommand(`download:${hexLen}`);
    if (pkt.kind !== 'DATA') {
      throw new Error(`Device did not accept download:${hexLen} (got ${pkt.kind}).`);
    }

    const t0 = performance.now();
    let sent = 0;
    while (sent < payload.byteLength) {
      const end = Math.min(payload.byteLength, sent + FASTBOOT_TRANSFER_CHUNK_BYTES);
      const slice = payload.subarray(sent, end);
      await this.transport.write(slice);
      sent = end;

      const elapsedSec = Math.max(0.001, (performance.now() - t0) / 1000);
      const throughputMBs = Number(((sent / (1024 * 1024)) / elapsedSec).toFixed(1));
      onProgress?.({
        partition,
        phase: 'transfer',
        bytesSent: sent,
        bytesTotal: payload.byteLength,
        percent: Math.round((sent / payload.byteLength) * 100),
        throughputMBs,
        chunkIndex,
        chunkTotal,
      });
    }

    // Read trailing OKAY after bulk data completes
    for (let guard = 0; guard < 64; guard++) {
      const raw = await this.transport.read(256);
      const donePkt = parseFastbootPacket(raw);
      if (donePkt.kind === 'INFO' || donePkt.kind === 'TEXT') {
        this.log('info', donePkt.payload);
        continue;
      }
      if (donePkt.kind === 'FAIL') {
        this.log('err', `FAIL ${donePkt.payload}`);
        throw new Error(`Download failed for ${partition}: ${donePkt.payload}`);
      }
      this.log('rx', `< ${donePkt.kind}`);
      return;
    }
    throw new Error(`Timed out waiting for download OKAY on ${partition}.`);
  }

  async downloadAndFlash(
    partition: string,
    rawBytes: Uint8Array,
    options?: FastbootFlashOptions,
  ): Promise<{ readonly chunksSent: number; readonly bytesTransferred: number; readonly usedSparseSimd: boolean }> {
    const info = this.assertFlashSafety(options?.expectedCodename);
    let workingBytes = rawBytes;

    // Apply AVB0 vbmeta flags in memory when requested
    if (
      (partition === 'vbmeta' || partition === 'vbmeta_system' || partition === 'vbmeta_vendor') &&
      (options?.disableVerity || options?.disableVerification)
    ) {
      const patched = patchVbmetaFlags(workingBytes, {
        disableVerity: Boolean(options.disableVerity),
        disableVerification: Boolean(options.disableVerification),
      });
      if (patched.patched) {
        workingBytes = patched.bytes;
        this.log('info', `Patched AVB0 ${partition} flags -> 0x${patched.flags.toString(16)}`);
      }
    }

    const header = detectImageHeaderFormat(workingBytes);
    const shouldSparse =
      Boolean(options?.autoSparseSimd128) &&
      header.format !== 'android-sparse' &&
      (workingBytes.byteLength > info.maxDownloadSize || workingBytes.byteLength >= 1024 * 1024);

    let payloads: readonly Uint8Array[] = [workingBytes];
    let usedSparseSimd = false;

    if (shouldSparse) {
      options?.onProgress?.({
        partition,
        phase: 'simd-sparse',
        bytesSent: 0,
        bytesTotal: workingBytes.byteLength,
        percent: 5,
        throughputMBs: 0,
        chunkIndex: 1,
        chunkTotal: 1,
      });

      const encoded = await encodeSparseChunksSimd128(workingBytes, info.maxDownloadSize);
      // Use sparse output whenever it saves transfer bandwidth OR when raw exceeds maxDownloadSize
      if (encoded.sparseTotalBytes < workingBytes.byteLength || workingBytes.byteLength > info.maxDownloadSize) {
        payloads = encoded.chunks;
        usedSparseSimd = encoded.usedSimd128;
        const pctSaved = Math.max(0, Math.round((1 - encoded.sparseTotalBytes / workingBytes.byteLength) * 100));
        this.log(
          'simd',
          `${encoded.usedSimd128 ? 'Wasm SIMD128' : 'Scalar'} sparse encoder: ${(workingBytes.byteLength / (1024 * 1024)).toFixed(2)} MiB -> ${(encoded.sparseTotalBytes / (1024 * 1024)).toFixed(2)} MiB (${pctSaved}% saved, ${encoded.skippedZeroBlocks} DONT_CARE zero blocks skipped in ${encoded.encodeMs} ms)`,
        );
      }
    }

    let totalTransferred = 0;
    for (let idx = 0; idx < payloads.length; idx++) {
      const chunk = payloads[idx];
      await this.transferDownloadPayload(partition, chunk, idx + 1, payloads.length, options?.onProgress);
      totalTransferred += chunk.byteLength;

      options?.onProgress?.({
        partition,
        phase: 'flashing',
        bytesSent: chunk.byteLength,
        bytesTotal: chunk.byteLength,
        percent: 98,
        throughputMBs: 0,
        chunkIndex: idx + 1,
        chunkTotal: payloads.length,
      });

      await this.sendCommand(`flash:${partition}`);
    }

    options?.onProgress?.({
      partition,
      phase: 'done',
      bytesSent: totalTransferred,
      bytesTotal: totalTransferred,
      percent: 100,
      throughputMBs: 0,
      chunkIndex: payloads.length,
      chunkTotal: payloads.length,
    });

    this.log('ok', `Flashed ${partition} successfully (${payloads.length} chunk${payloads.length > 1 ? 's' : ''}).`);
    return {
      chunksSent: payloads.length,
      bytesTransferred: totalTransferred,
      usedSparseSimd,
    };
  }

  async bootImage(rawBytes: Uint8Array, onProgress?: (ev: FastbootProgressEvent) => void): Promise<void> {
    this.assertFlashSafety();
    await this.transferDownloadPayload('boot(RAM)', rawBytes, 1, 1, onProgress);
    await this.sendCommand('boot');
    this.log('ok', 'Temporary image booted into RAM.');
  }

  async setActiveSlot(slot: 'a' | 'b'): Promise<void> {
    await this.sendCommand(`set_active:${slot}`);
    if (this.deviceInfo) {
      this.deviceInfo = { ...this.deviceInfo, currentSlot: slot };
    }
    this.log('ok', `Active slot switched to ${slot.toUpperCase()}.`);
  }

  async erasePartition(partition: string): Promise<void> {
    this.assertFlashSafety();
    await this.sendCommand(`erase:${partition}`);
    this.log('ok', `Erased partition '${partition}'.`);
  }

  async reboot(target: 'system' | 'bootloader' | 'recovery' | 'fastboot'): Promise<void> {
    const cmd =
      target === 'system'
        ? 'reboot'
        : target === 'bootloader'
          ? 'reboot-bootloader'
          : target === 'recovery'
            ? 'reboot-recovery'
            : 'reboot-fastboot';
    await this.sendCommand(cmd);
    this.log('ok', `Sent ${cmd}.`);
  }

  async close(): Promise<void> {
    this.closed = true;
    await this.transport.close();
    this.log('info', 'Disconnected USB Fastboot session.');
  }
}
