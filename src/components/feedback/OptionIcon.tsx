import { useMemo } from 'react';
import {
  ClipboardList, Star, Link2, Image as ImageIcon, QrCode, MessageSquare, Heart,
  ThumbsUp, Smile, FileText, Globe, Phone,
} from 'lucide-react';
import { readIdentitySettings } from '../../services/identitySettings';

export const PRESET_ICONS: Record<string, { Icon: typeof Star; label: string }> = {
  clipboard: { Icon: ClipboardList, label: 'Survey' },
  star: { Icon: Star, label: 'Star' },
  link: { Icon: Link2, label: 'Link' },
  image: { Icon: ImageIcon, label: 'Image' },
  qr: { Icon: QrCode, label: 'QR code' },
  message: { Icon: MessageSquare, label: 'Message' },
  heart: { Icon: Heart, label: 'Heart' },
  thumbs: { Icon: ThumbsUp, label: 'Thumbs up' },
  smile: { Icon: Smile, label: 'Smile' },
  file: { Icon: FileText, label: 'Document' },
  globe: { Icon: Globe, label: 'Website' },
  phone: { Icon: Phone, label: 'Phone' },
};

/** Hospital brand colors from Identity Settings (read when the page opens). */
export function useBrandColors() {
  return useMemo(() => {
    const s = readIdentitySettings();
    return { primary: s.primaryColor, secondary: s.secondaryColor };
  }, []);
}

/** Round tile icon: preset glyph in the brand primary color on a soft tint, or an uploaded image. */
export default function OptionIcon({ icon, size = 40 }: { icon: string; size?: number }) {
  const { primary } = useBrandColors();
  const preset = icon.startsWith('preset:') ? PRESET_ICONS[icon.slice(7)] : undefined;
  const box = { width: size, height: size };

  if (preset) {
    const { Icon } = preset;
    return (
      <span
        className="rounded-full flex items-center justify-center shrink-0"
        style={{ ...box, background: `color-mix(in srgb, ${primary} 14%, white)` }}
      >
        <Icon size={size * 0.48} color={primary} strokeWidth={2} />
      </span>
    );
  }
  if (icon) {
    return <img src={icon} alt="" style={box} className="rounded-full object-cover shrink-0 border border-gray-100" />;
  }
  return <span className="rounded-full bg-gray-100 shrink-0" style={box} />;
}
