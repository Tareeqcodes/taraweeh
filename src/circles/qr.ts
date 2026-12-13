// eslint-disable-next-line import/no-named-as-default -- its types only know the default
import qrcode from 'qrcode-generator';

/** A QR code as one SVG path of unit squares, and how many squares wide it is. */
export function qrPath(text: string): { d: string; size: number } {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  let d = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return { d, size };
}
