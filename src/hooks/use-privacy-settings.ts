import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import {
  AGE_GROUP_KEY,
  type AgeGroup,
  PERSONALIZATION_KEY,
  personalizationAllowed,
  type PersonalizationPref,
  toAudience,
} from '@/lib/privacy-settings';

/**
 * 年齢の区分と「関心の分析・関心に合わせた広告」の設定を、画面で使う。
 * loaded が false の間は読み込み中。
 */
export function usePrivacySettings() {
  const [ageGroup, setAgeGroup] = useState<AgeGroup>('minor');
  const [pref, setPref] = useState<PersonalizationPref>('on');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.multiGet([AGE_GROUP_KEY, PERSONALIZATION_KEY])
      .then(([[, age], [, p]]) => {
        setAgeGroup(toAudience(age));
        setPref(p === 'off' ? 'off' : 'on');
      })
      .catch((e) => console.warn('設定の読み込みに失敗しました', e))
      .finally(() => setLoaded(true));
  }, []);

  const setPersonalization = useCallback((on: boolean) => {
    const next: PersonalizationPref = on ? 'on' : 'off';
    setPref(next);
    AsyncStorage.setItem(PERSONALIZATION_KEY, next).catch((e) => console.warn('設定の保存に失敗しました', e));
  }, []);

  return {
    loaded,
    ageGroup,
    isMinor: ageGroup === 'minor',
    /** 設定のスイッチの状態（18歳未満はいつもオフ） */
    personalization: personalizationAllowed(ageGroup, pref),
    setPersonalization,
  };
}
