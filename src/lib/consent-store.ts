import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { LEGAL_VERSION, needsConsent } from '@/lib/legal';

const STORAGE_KEY = 'aries.legal.acceptedVersion';

/**
 * 利用規約・プライバシーポリシーへの同意を端末に覚えておく。
 * loaded が false の間は、まだ読み込み中（同意画面は出さない）。
 */
export function useLegalConsent() {
  const [accepted, setAccepted] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((v) => setAccepted(v))
      .catch((e) => console.warn('同意の読み込みに失敗しました', e))
      .finally(() => setLoaded(true));
  }, []);

  const accept = useCallback(() => {
    setAccepted(LEGAL_VERSION);
    AsyncStorage.setItem(STORAGE_KEY, LEGAL_VERSION).catch((e) =>
      console.warn('同意の保存に失敗しました', e),
    );
  }, []);

  return { loaded, needsConsent: needsConsent(accepted), accept };
}
