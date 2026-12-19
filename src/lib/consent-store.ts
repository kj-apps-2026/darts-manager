import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { LEGAL_VERSION, needsConsent } from '@/lib/legal';
import { AGE_GROUP_KEY, type AgeGroup } from '@/lib/privacy-settings';

export { AGE_GROUP_KEY, type AgeGroup };

const STORAGE_KEY = 'aries.legal.acceptedVersion';
/** 同意した日時（ISO 形式）。どの版にいつ同意したかを記録しておく */
const ACCEPTED_AT_KEY = 'aries.legal.acceptedAt';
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

  const accept = useCallback((ageGroup: AgeGroup) => {
    setAccepted(LEGAL_VERSION);
    AsyncStorage.multiSet([
      [STORAGE_KEY, LEGAL_VERSION],
      [ACCEPTED_AT_KEY, new Date().toISOString()],
      [AGE_GROUP_KEY, ageGroup],
    ]).catch((e) =>
      console.warn('同意の保存に失敗しました', e),
    );
  }, []);

  return { loaded, needsConsent: needsConsent(accepted), accept };
}
