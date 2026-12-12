/**
 * "Getting ready": shown only when Begin is pressed before everything for
 * tonight's surah is on the phone. Downloads, then starts prayer by itself,
 * so prayer never needs the internet.
 */
import { useEffect } from 'react';
import { View } from 'react-native';
import { reciterById } from '../data/reciters';
import { usePrepareSurah } from '../data/usePrepareSurah';
import { useSettings } from '../store/settings';
import { ArrowButton, Sheet, Txt } from './components';
import { F } from './tokens';
import { usePalette } from './useTheme';

export function PrepareSheet({ surah, ayahs, onClose, onReady }: { surah: number; ayahs: number; onClose: () => void; onReady: () => void }) {
  return (
    <Sheet visible onClose={onClose} title="Getting ready">
      <PrepareBody surah={surah} ayahs={ayahs} onReady={onReady} />
    </Sheet>
  );
}

function PrepareBody({ surah, ayahs, onReady }: { surah: number; ayahs: number; onReady: () => void }) {
  const c = usePalette();
  const reciter = useSettings((x) => x.reciter);
  const { state, downloadModel, retry } = usePrepareSurah(reciter, surah, ayahs);

  useEffect(() => {
    if (state.kind === 'ready') onReady();
  }, [state.kind, onReady]);

  if (state.kind === 'needsModel') {
    return (
      <View>
        <Txt v="body" color={c.text2} style={{ fontFamily: F.regular }}>
          A one-time download of about 110 MB: the speech model that follows your recitation. After this, prayer works with no internet. Wi-Fi is best.
        </Txt>
        <ArrowButton label="Download and begin" icon="arrowRight" onPress={downloadModel} style={{ marginTop: 20 }} />
      </View>
    );
  }
  if (state.kind === 'error') {
    return (
      <View accessibilityLiveRegion="polite">
        <Txt v="body" color={c.text2} style={{ fontFamily: F.regular }}>
          Couldn’t get everything ready. Check your connection and try again.
        </Txt>
        <Txt v="small" color={c.muted} style={{ marginTop: 6 }} numberOfLines={2}>
          {state.message}
        </Txt>
        <ArrowButton label="Try again" icon="revise" onPress={retry} style={{ marginTop: 20 }} />
      </View>
    );
  }
  const pct = state.kind === 'working' ? Math.round(state.progress * 100) : 100;
  return (
    <View accessibilityLiveRegion="polite">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Txt v="body" style={{ fontFamily: F.medium }}>
          {state.kind === 'working' ? state.label : 'Ready'}
        </Txt>
        {pct > 0 && (
          <Txt v="body" color={c.muted}>
            {pct}%
          </Txt>
        )}
      </View>
      <View style={{ marginTop: 12, height: 6, borderRadius: 3, backgroundColor: c.track, overflow: 'hidden' }}>
        <View style={{ width: `${pct}%`, height: 6, borderRadius: 3, backgroundColor: c.amber }} />
      </View>
      <Txt v="small" color={c.muted} style={{ marginTop: 10 }}>
        Hint audio in {reciterById(reciter).short}’s voice, kept on your phone.
      </Txt>
    </View>
  );
}
