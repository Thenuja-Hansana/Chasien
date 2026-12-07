import { Image } from 'expo-image';
import type { ComponentProps } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import Icon from '@/components/Icon';
import { useTheme } from '@/hooks/use-theme';
import { cachedImageSource } from '@/lib/mediaUtils';

/**
 * A one-line preview — a chat row's last message, Home's latest post —
 * with an optional small grey icon in front of the text. It replaced
 * colour emoji used as icons ("📷 Photo", "🎤 Voice message"), which sat
 * oddly beside the app's own line icons (Thenuja, 2026-12-07).
 *
 * `prefix` stays in front of the icon ("Nadia: ", "Sub-group: "), and a
 * loaded photo thumbnail takes the icon's place, as in WhatsApp's list.
 */
export default function PreviewLine({
  prefix,
  icon,
  text,
  thumbUrl,
  textStyle,
  style,
}: {
  prefix?: string;
  icon?: ComponentProps<typeof Icon>['name'] | null;
  text: string;
  /** A signed URL for a small thumbnail, shown in place of the icon once known. */
  thumbUrl?: string;
  /** The caller's own preview text style (font, size, colour). */
  textStyle: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useTheme();

  return (
    <View style={[styles.line, style]}>
      {prefix ? (
        <Text style={[textStyle, styles.prefix]} numberOfLines={1}>
          {prefix}
        </Text>
      ) : null}
      {thumbUrl ? (
        <Image source={cachedImageSource(thumbUrl)} style={[styles.thumb, { backgroundColor: colors.divider }]} contentFit="cover" cachePolicy="memory-disk" />
      ) : icon ? (
        <Icon name={icon} size={14} color={colors.neutral[500]} strokeWidth={2.25} />
      ) : null}
      <Text style={[textStyle, styles.text]} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minWidth: 0,
  },
  // A long name gives way before the icon does.
  prefix: {
    flexShrink: 1,
    flexGrow: 0,
    maxWidth: '60%',
  },
  text: {
    flex: 1,
    flexShrink: 1,
  },
  thumb: {
    width: 16,
    height: 16,
    borderRadius: 4,
  },
});
